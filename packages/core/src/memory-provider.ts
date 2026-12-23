import { many, text, type SqlRow } from './db.js';
import { ContextBridgeError } from './errors.js';
import {
  getMemoryMessage,
  listMemory,
  type AuthorizationStatus,
  type MemoryMessage,
} from './memory.js';
import { type ContextStore } from './store.js';

export type MemoryProviderId = 'sqlite-fts' | 'mempalace-experimental';

export interface MemoryIndexRecord {
  id: string;
  projectId: string;
  sourceClient: string;
  memoryType: string;
  text: string;
  capturedAt: string;
  authorizationStatus: AuthorizationStatus;
}

export interface MemorySearchQuery {
  projectId: string;
  query: string;
  sourceClient?: string;
  memoryType?: string;
  since?: string;
  before?: string;
  limit?: number;
  status?: 'approved' | 'draft';
}

export interface MemorySearchHit {
  id: string;
  projectId: string;
  score: number;
  text: string;
  sourceClient: string;
  memoryType: string;
  capturedAt: string;
}

export interface MemoryProviderHealth {
  provider: MemoryProviderId;
  ok: boolean;
  detail: string;
}

export interface MemoryProvider {
  readonly id: MemoryProviderId;
  index(record: MemoryIndexRecord): void;
  update(record: MemoryIndexRecord): void;
  remove(id: string): void;
  search(query: MemorySearchQuery): MemorySearchHit[];
  get(id: string): MemoryIndexRecord | undefined;
  rebuild(): void;
  health(): MemoryProviderHealth;
}

export function memoryTypeOf(message: MemoryMessage): string {
  if (message.pinned) return 'pinned';
  if (message.role === 'user') return 'requirement';
  if (message.role === 'assistant') return 'report';
  return 'note';
}

export function toIndexRecord(message: MemoryMessage): MemoryIndexRecord {
  return {
    id: message.id,
    projectId: message.projectId,
    sourceClient: message.sourceClient,
    memoryType: memoryTypeOf(message),
    text: message.text,
    capturedAt: message.capturedAt,
    authorizationStatus: message.authorizationStatus,
  };
}

/**
 * Derived FTS index over the authoritative SQLite store.
 * Search never returns a record that fails project, approval, source, or time filters.
 */
export class SqliteFtsProvider implements MemoryProvider {
  readonly id = 'sqlite-fts' as const;

  constructor(private readonly store: ContextStore) {}

  index(_record: MemoryIndexRecord): void {
    // The messages insert trigger already files the FTS row.
  }

  update(record: MemoryIndexRecord): void {
    this.store.database.prepare('DELETE FROM memory_fts WHERE message_id = ?').run(record.id);
    this.store.database
      .prepare('INSERT INTO memory_fts(message_id, body) VALUES (?, ?)')
      .run(record.id, record.text);
  }

  remove(id: string): void {
    this.store.database.prepare('DELETE FROM memory_fts WHERE message_id = ?').run(id);
  }

  search(query: MemorySearchQuery): MemorySearchHit[] {
    const status = query.status ?? 'approved';
    const limit = clamp(query.limit, 10);
    const messages = listMemory(this.store, {
      projectId: query.projectId,
      query: query.query,
      limit: Math.max(limit * 3, limit),
      status,
      ...(query.sourceClient ? { clientId: query.sourceClient } : {}),
    });
    return messages
      .filter((message) => matchesFilters(message, query))
      .slice(0, limit)
      .map((message, index) => ({
        id: message.id,
        projectId: message.projectId,
        score: 1 / (index + 1),
        text: message.text,
        sourceClient: message.sourceClient,
        memoryType: memoryTypeOf(message),
        capturedAt: message.capturedAt,
      }));
  }

  get(id: string): MemoryIndexRecord | undefined {
    const row = this.store.database
      .prepare(
        `SELECT m.id, m.text, m.captured_at, m.authorization_status, m.role, m.pinned,
                s.project_id, s.client_id
         FROM messages m JOIN sessions s ON s.id = m.session_id
         WHERE m.id = ?`,
      )
      .get(id) as SqlRow | undefined;
    if (!row) return undefined;
    const status = text(row, 'authorization_status') as AuthorizationStatus;
    return {
      id: text(row, 'id'),
      projectId: text(row, 'project_id'),
      sourceClient: text(row, 'client_id'),
      memoryType: Number(row.pinned) === 1 ? 'pinned' : text(row, 'role') === 'user' ? 'requirement' : 'report',
      text: text(row, 'text'),
      capturedAt: text(row, 'captured_at'),
      authorizationStatus: status,
    };
  }

  rebuild(): void {
    this.store.database.exec('DELETE FROM memory_fts');
    const rows = many(this.store.database.prepare('SELECT id, text FROM messages').all());
    const insert = this.store.database.prepare('INSERT INTO memory_fts(message_id, body) VALUES (?, ?)');
    for (const row of rows) insert.run(text(row, 'id'), text(row, 'text'));
  }

  health(): MemoryProviderHealth {
    try {
      const row = this.store.database
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'memory_fts'")
        .get() as SqlRow | undefined;
      if (!row) return { provider: this.id, ok: false, detail: 'memory_fts is missing.' };
      return { provider: this.id, ok: true, detail: 'SQLite FTS5 is available.' };
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'FTS health check failed.';
      return { provider: this.id, ok: false, detail };
    }
  }
}

export function authorizedHit(
  store: ContextStore,
  hit: MemorySearchHit,
  projectId: string,
  status: 'approved' | 'draft' = 'approved',
): MemoryMessage | undefined {
  const record = new SqliteFtsProvider(store).get(hit.id);
  if (!record) return undefined;
  if (record.projectId !== projectId) return undefined;
  if (record.authorizationStatus !== status) return undefined;
  try {
    const message = getMemoryMessage(store, hit.id);
    if (message.projectId !== projectId || message.authorizationStatus !== status) return undefined;
    return message;
  } catch {
    return undefined;
  }
}

function matchesFilters(message: MemoryMessage, query: MemorySearchQuery): boolean {
  if (query.memoryType && memoryTypeOf(message) !== query.memoryType) return false;
  if (query.since && message.capturedAt < query.since) return false;
  if (query.before && message.capturedAt >= query.before) return false;
  return message.projectId === query.projectId;
}

function clamp(limit: number | undefined, fallback: number): number {
  if (limit === undefined) return fallback;
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new ContextBridgeError('SCHEMA_INVALID', 'limit must be an integer from 1 to 100.');
  }
  return limit;
}
