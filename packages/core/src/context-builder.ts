import { ContextBridgeError } from './errors.js';
import { getMemoryMessage, listMemory, listWorkspaces, type MemoryMessage } from './memory.js';
import { memoryTypeOf, type MemoryProvider, type MemorySearchHit } from './memory-provider.js';
import { type ContextStore } from './store.js';

export interface ContextBudget {
  l0Bytes: number;
  l1Bytes: number;
  l2Bytes: number;
  l3Bytes: number;
}

export interface ContextBuildInput {
  projectId: string;
  query?: string;
  evidenceIds?: string[];
  allowedIds?: string[];
  budget?: Partial<ContextBudget>;
  provider?: MemoryProvider;
}

export interface ContextLayer {
  level: 'L0' | 'L1' | 'L2' | 'L3';
  title: string;
  body: string;
  sourceIds: string[];
}

export interface BuiltContext {
  projectId: string;
  layers: ContextLayer[];
  text: string;
  byteLength: number;
  omittedIds: string[];
}

const DEFAULT_BUDGET: ContextBudget = {
  l0Bytes: 800,
  l1Bytes: 1600,
  l2Bytes: 2400,
  l3Bytes: 4000,
};

export function buildProjectContext(store: ContextStore, input: ContextBuildInput): BuiltContext {
  if (input.budget) requirePositiveBudget(input.budget);
  const project = store.getProject(input.projectId);
  const budget = { ...DEFAULT_BUDGET, ...input.budget };
  const allowed = input.allowedIds ? new Set(input.allowedIds) : undefined;
  const approved = listMemory(store, { projectId: project.id, status: 'approved', limit: 100 }).filter(
    (message) => allowed === undefined || allowed.has(message.id),
  );
  const seen = new Set<string>();
  const omitted: string[] = [];
  const evidenceIds = input.evidenceIds ?? [];

  const l0 = clipLayer(
    'L0',
    'Project identity',
    [
      `Project: ${project.name}`,
      project.rootPath ? `Workspace: ${project.rootPath}` : 'Workspace: none',
      `Approved records: ${approved.length}`,
      workspaceLine(store, project.id),
    ].join('\n'),
    [],
    budget.l0Bytes,
  );

  const l1Messages = approved
    .slice()
    .sort(compareRecent)
    .filter((message) => !evidenceIds.includes(message.id))
    .filter((message) => message.pinned || message.role === 'assistant' || message.role === 'user')
    .slice(0, 4);
  const l1 = takeMessages('L1', 'Current working context', l1Messages, seen, omitted, budget.l1Bytes);

  const l2Hits =
    input.query && input.provider
      ? input.provider.search({ projectId: project.id, query: input.query, limit: 8, status: 'approved' })
      : [];
  const l2Messages = uniqueMessages(
    l2Hits
      .filter((hit) => allowed === undefined || allowed.has(hit.id))
      .map((hit) => approved.find((message) => message.id === hit.id))
      .filter((message): message is MemoryMessage => message !== undefined),
  );
  const l2 = takeMessages(
    'L2',
    input.query ? `Relevant historical memory for: ${input.query}` : 'Relevant historical memory',
    l2Messages,
    seen,
    omitted,
    budget.l2Bytes,
  );
  if (input.query && l2.body.length === 0) {
    l2.body = 'No additional historical matches within this budget.';
  }

  const evidence = evidenceIds
    .map((id) => approved.find((message) => message.id === id) ?? safeEvidence(store, id, project.id, allowed))
    .filter((message): message is MemoryMessage => message !== undefined);
  const l3 = takeMessages('L3', 'Original evidence', evidence, new Set<string>(), omitted, budget.l3Bytes);
  if (evidenceIds.length > 0 && l3.body.length === 0) {
    l3.body = 'No authorized original evidence was available.';
  }

  const layers = [l0, l1];
  if (input.query) layers.push(l2);
  if (evidenceIds.length > 0) layers.push(l3);
  const text = layers.map((layer) => `## ${layer.level} ${layer.title}\n${layer.body}`).join('\n\n');
  return {
    projectId: project.id,
    layers,
    text,
    byteLength: Buffer.byteLength(text, 'utf8'),
    omittedIds: omitted,
  };
}

export function previewHits(hits: MemorySearchHit[]): string {
  return hits
    .map((hit) => `${hit.id} [${hit.sourceClient}/${hit.memoryType}] ${hit.text.slice(0, 160)}`)
    .join('\n');
}

function safeEvidence(
  store: ContextStore,
  id: string,
  projectId: string,
  allowed: Set<string> | undefined,
): MemoryMessage | undefined {
  if (allowed && !allowed.has(id)) return undefined;
  try {
    const message = getMemoryMessage(store, id);
    if (message.projectId !== projectId || message.authorizationStatus !== 'approved') return undefined;
    return message;
  } catch {
    return undefined;
  }
}

function uniqueMessages(messages: MemoryMessage[]): MemoryMessage[] {
  const seen = new Set<string>();
  const unique: MemoryMessage[] = [];
  for (const message of messages) {
    if (seen.has(message.id)) continue;
    seen.add(message.id);
    unique.push(message);
  }
  return unique;
}

function workspaceLine(store: ContextStore, projectId: string): string {
  const workspaces = listWorkspaces(store, projectId);
  if (workspaces.length === 0) return 'Associations: none';
  return `Associations: ${workspaces.map((item) => `${item.clientId}:${item.title}`).join(', ')}`;
}

function takeMessages(
  level: ContextLayer['level'],
  title: string,
  messages: MemoryMessage[],
  seen: Set<string>,
  omitted: string[],
  budget: number,
): ContextLayer {
  const lines: string[] = [];
  const sourceIds: string[] = [];
  let used = 0;
  for (const message of messages) {
    if (seen.has(message.id)) continue;
    const line = `[${message.sourceClient}/${memoryTypeOf(message)} ${message.capturedAt} ${message.id}] ${message.text}`;
    const size = Buffer.byteLength(line, 'utf8') + 1;
    if (used + size > budget) {
      omitted.push(message.id);
      continue;
    }
    seen.add(message.id);
    sourceIds.push(message.id);
    lines.push(line);
    used += size;
  }
  return { level, title, body: lines.join('\n'), sourceIds };
}

function clipLayer(
  level: ContextLayer['level'],
  title: string,
  body: string,
  sourceIds: string[],
  budget: number,
): ContextLayer {
  if (Buffer.byteLength(body, 'utf8') <= budget) return { level, title, body, sourceIds };
  const clipped = body.slice(0, Math.max(0, budget - 1));
  return { level, title, body: clipped, sourceIds };
}

function compareRecent(left: MemoryMessage, right: MemoryMessage): number {
  if (left.pinned !== right.pinned) return left.pinned ? -1 : 1;
  if (left.capturedAt === right.capturedAt) return left.id < right.id ? 1 : -1;
  return left.capturedAt < right.capturedAt ? 1 : -1;
}

export function requirePositiveBudget(budget: Partial<ContextBudget>): void {
  for (const value of Object.values(budget)) {
    if (value !== undefined && (!Number.isInteger(value) || value < 1)) {
      throw new ContextBridgeError('SCHEMA_INVALID', 'Context budgets must be positive integers.');
    }
  }
}
