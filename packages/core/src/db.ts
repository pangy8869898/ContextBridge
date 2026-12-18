import { chmodSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { ContextBridgeError } from './errors.js';

export type SqlValue = string | number | bigint | Uint8Array | null;
export type SqlRow = Record<string, SqlValue>;

export function openDatabase(file: string): DatabaseSync {
  const db = new DatabaseSync(file);
  db.exec('PRAGMA foreign_keys = ON');
  db.exec('PRAGMA busy_timeout = 5000');
  db.exec('PRAGMA journal_mode = WAL');
  return db;
}

export function withTransaction<T>(db: DatabaseSync, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const value = fn();
    db.exec('COMMIT');
    return value;
  } catch (error) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // The transaction is already closed.
    }
    throw error;
  }
}

export function one(value: unknown): SqlRow | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new ContextBridgeError('DB_ROW', 'Unexpected SQLite row.');
  }
  return value as SqlRow;
}

export function many(value: unknown): SqlRow[] {
  if (!Array.isArray(value)) throw new ContextBridgeError('DB_ROW', 'Unexpected SQLite row list.');
  return value.map((row) => {
    const parsed = one(row);
    if (!parsed) throw new ContextBridgeError('DB_ROW', 'Unexpected SQLite row.');
    return parsed;
  });
}

export function text(row: SqlRow, key: string): string {
  const value = row[key];
  if (typeof value !== 'string') throw new ContextBridgeError('DB_ROW', `Expected text in ${key}.`);
  return value;
}

export function textOrNull(row: SqlRow, key: string): string | null {
  const value = row[key];
  if (value === null) return null;
  if (typeof value !== 'string') throw new ContextBridgeError('DB_ROW', `Expected text in ${key}.`);
  return value;
}

export function integer(row: SqlRow, key: string): number {
  const value = row[key];
  if (typeof value === 'bigint') return Number(value);
  if (typeof value !== 'number')
    throw new ContextBridgeError('DB_ROW', `Expected a number in ${key}.`);
  return value;
}

const MIGRATION_1 = `
CREATE TABLE schema_migrations (
  version INTEGER PRIMARY KEY,
  applied_at TEXT NOT NULL
);

CREATE TABLE projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL,
  root_path TEXT
);

CREATE TABLE clients (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  capture_page INTEGER NOT NULL,
  insert_composer INTEGER NOT NULL,
  read_packet_file INTEGER NOT NULL,
  write_reply_file INTEGER NOT NULL,
  adapter_shipped INTEGER NOT NULL
);

CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id),
  client_id TEXT NOT NULL REFERENCES clients(id),
  external_ref TEXT NOT NULL,
  title TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE messages (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions(id),
  role TEXT NOT NULL,
  text TEXT NOT NULL,
  ordinal INTEGER NOT NULL,
  source_message_id TEXT NOT NULL,
  captured_at TEXT NOT NULL,
  CHECK (role IN ('user', 'assistant', 'unknown'))
);

CREATE TABLE packets (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id),
  parent_packet_id TEXT REFERENCES packets(id),
  created_at TEXT NOT NULL,
  media_type TEXT NOT NULL,
  canonical_sha256 TEXT NOT NULL UNIQUE,
  body TEXT NOT NULL
);

CREATE TRIGGER packets_no_update
BEFORE UPDATE ON packets
BEGIN
  SELECT RAISE(ABORT, 'packets are immutable');
END;

CREATE TRIGGER packets_no_delete
BEFORE DELETE ON packets
BEGIN
  SELECT RAISE(ABORT, 'packets are immutable');
END;

CREATE TABLE revisions (
  id TEXT PRIMARY KEY,
  from_packet_id TEXT REFERENCES packets(id),
  to_packet_id TEXT NOT NULL UNIQUE REFERENCES packets(id),
  branch_label TEXT NOT NULL,
  via_transfer_id TEXT
);

CREATE TABLE transfers (
  id TEXT PRIMARY KEY,
  packet_id TEXT NOT NULL REFERENCES packets(id),
  destination_client_id TEXT NOT NULL REFERENCES clients(id),
  destination_session_id TEXT REFERENCES sessions(id),
  destination_root TEXT,
  state TEXT NOT NULL,
  kind TEXT NOT NULL,
  exchange_path TEXT,
  created_at TEXT NOT NULL,
  confirmed_at TEXT,
  CHECK (state IN ('prepared', 'confirmed', 'file_written', 'failed', 'cancelled')),
  CHECK (kind IN ('export', 'import'))
);

CREATE TABLE receipts (
  id TEXT PRIMARY KEY,
  transfer_id TEXT NOT NULL REFERENCES transfers(id),
  check_name TEXT NOT NULL,
  result TEXT NOT NULL,
  detail TEXT NOT NULL,
  created_at TEXT NOT NULL,
  CHECK (result IN ('pass', 'fail'))
);

CREATE TABLE artifacts (
  id TEXT PRIMARY KEY,
  packet_id TEXT NOT NULL REFERENCES packets(id),
  relative_path TEXT NOT NULL,
  sha256 TEXT NOT NULL,
  media_type TEXT NOT NULL,
  byte_length INTEGER NOT NULL,
  CHECK (byte_length >= 0)
);

CREATE INDEX idx_packets_project ON packets(project_id, created_at);
CREATE INDEX idx_packets_parent ON packets(parent_packet_id);
CREATE INDEX idx_revisions_from ON revisions(from_packet_id);
CREATE INDEX idx_transfers_packet ON transfers(packet_id);
CREATE INDEX idx_receipts_transfer ON receipts(transfer_id, created_at);
CREATE INDEX idx_messages_session ON messages(session_id, ordinal);
CREATE INDEX idx_sessions_lookup ON sessions(project_id, client_id, external_ref);
`;

/**
 * Durable export attempts. A row is committed before the exchange files are
 * linked, so a crash between the file and the receipt can be reconciled
 * without a second service.
 */
const MIGRATION_2 = `
CREATE TABLE operations (
  id TEXT PRIMARY KEY,
  transfer_id TEXT NOT NULL REFERENCES transfers(id),
  kind TEXT NOT NULL,
  state TEXT NOT NULL,
  destination_root TEXT NOT NULL,
  json_relative TEXT NOT NULL,
  markdown_relative TEXT NOT NULL,
  expected_sha256 TEXT NOT NULL,
  detail TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (kind IN ('export')),
  CHECK (state IN (
    'writing',
    'files_present',
    'receipts_recorded',
    'manifest_recorded',
    'mismatch',
    'interrupted'
  ))
);

CREATE UNIQUE INDEX idx_operations_transfer_kind ON operations(transfer_id, kind);
CREATE INDEX idx_operations_state ON operations(state, updated_at);
`;

/**
 * MCP credentials are not the dashboard token. A credential names one client
 * and the projects that client may see. Reply drafts stay unapproved until
 * the person reviews them.
 */
const MIGRATION_3 = `
CREATE TABLE mcp_credentials (
  id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL REFERENCES clients(id),
  label TEXT NOT NULL,
  token_sha256 TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  revoked_at TEXT
);

CREATE TABLE mcp_credential_projects (
  credential_id TEXT NOT NULL REFERENCES mcp_credentials(id),
  project_id TEXT NOT NULL REFERENCES projects(id),
  PRIMARY KEY (credential_id, project_id)
);

CREATE TABLE reply_drafts (
  id TEXT PRIMARY KEY,
  parent_packet_id TEXT NOT NULL REFERENCES packets(id),
  project_id TEXT NOT NULL REFERENCES projects(id),
  source_client_id TEXT NOT NULL REFERENCES clients(id),
  credential_id TEXT NOT NULL REFERENCES mcp_credentials(id),
  body TEXT NOT NULL,
  status TEXT NOT NULL,
  packet_id TEXT REFERENCES packets(id),
  created_at TEXT NOT NULL,
  reviewed_at TEXT,
  CHECK (status IN ('draft', 'approved', 'rejected'))
);

CREATE INDEX idx_reply_drafts_project ON reply_drafts(project_id, created_at);
CREATE INDEX idx_mcp_credentials_client ON mcp_credentials(client_id, created_at);
`;

export function migrate(db: DatabaseSync): void {
  const tables = many(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all());
  const names = new Set(tables.map((row) => text(row, 'name')));
  if (!names.has('schema_migrations')) {
    withTransaction(db, () => {
      db.exec(MIGRATION_1);
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(
        1,
        new Date().toISOString(),
      );
    });
  } else {
    const version = one(
      db.prepare('SELECT version FROM schema_migrations WHERE version = 1').get(),
    );
    if (!version) {
      throw new ContextBridgeError(
        'MIGRATION',
        'The database has schema_migrations without version 1.',
      );
    }
  }
  if (migrationVersion(db) < 2) {
    withTransaction(db, () => {
      db.exec(MIGRATION_2);
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(
        2,
        new Date().toISOString(),
      );
    });
  }
  if (migrationVersion(db) < 3) {
    withTransaction(db, () => {
      db.exec(MIGRATION_3);
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(
        3,
        new Date().toISOString(),
      );
    });
  }
}

export function migrationVersion(db: DatabaseSync): number {
  const row = one(db.prepare('SELECT MAX(version) AS version FROM schema_migrations').get());
  if (!row) return 0;
  return integer(row, 'version');
}

export function protectStorageFile(file: string): void {
  chmodSync(file, 0o600);
}

export function ensureStorageLayout(storageRoot: string): string {
  const root = path.resolve(storageRoot);
  mkdirSync(root, { recursive: true, mode: 0o700 });
  chmodSync(root, 0o700);
  mkdirSync(path.join(root, 'attachments'), { recursive: true, mode: 0o700 });
  mkdirSync(path.join(root, 'config'), { recursive: true, mode: 0o700 });
  chmodSync(path.join(root, 'attachments'), 0o700);
  chmodSync(path.join(root, 'config'), 0o700);
  return root;
}
