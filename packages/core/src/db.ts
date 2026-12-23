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
  if (migrationVersion(db) < 4) {
    withTransaction(db, () => {
      applyMigration4(db);
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(
        4,
        new Date().toISOString(),
      );
    });
  }
  if (migrationVersion(db) < 5) {
    withTransaction(db, () => {
      applyMigration5(db);
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(
        5,
        new Date().toISOString(),
      );
    });
  }
  if (migrationVersion(db) < 6) {
    withTransaction(db, () => {
      applyMigration6(db);
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(
        6,
        new Date().toISOString(),
      );
    });
  }
  if (migrationVersion(db) < 7) {
    withTransaction(db, () => {
      applyMigration7(db);
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(
        7,
        new Date().toISOString(),
      );
    });
  }
  if (migrationVersion(db) < 8) {
    withTransaction(db, () => {
      applyMigration8(db);
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(
        8,
        new Date().toISOString(),
      );
    });
  }
  if (migrationVersion(db) < 9) {
    withTransaction(db, () => {
      applyMigration9(db);
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(
        9,
        new Date().toISOString(),
      );
    });
  }
  if (migrationVersion(db) < 10) {
    withTransaction(db, () => {
      applyMigration10(db);
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(
        10,
        new Date().toISOString(),
      );
    });
  }
  if (migrationVersion(db) < 11) {
    withTransaction(db, () => {
      db.exec('CREATE TABLE IF NOT EXISTS shared_memory_projects (project_id TEXT PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE)');
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(11, new Date().toISOString());
    });
  }
  if (migrationVersion(db) < 12) {
    withTransaction(db, () => {
      db.exec(`CREATE TABLE IF NOT EXISTS project_mcp_activity (
        project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        client_id TEXT NOT NULL CHECK(client_id IN ('cursor', 'chatgpt')),
        last_read_at TEXT, last_write_at TEXT,
        PRIMARY KEY(project_id, client_id)
      )`);
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(12, new Date().toISOString());
    });
  }
}

/**
 * Project memory and context sessions. Packet rows stay immutable.
 * `sessions` remains the conversation record created with a packet.
 * `context_sessions` is the authorization to retrieve project memory.
 */
function applyMigration4(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS workspaces (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id),
      client_id TEXT NOT NULL REFERENCES clients(id),
      external_ref TEXT NOT NULL,
      title TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE (project_id, client_id, external_ref)
    );

    CREATE TABLE IF NOT EXISTS project_files (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id),
      conversation_id TEXT REFERENCES sessions(id),
      name TEXT NOT NULL,
      media_type TEXT NOT NULL,
      sha256 TEXT NOT NULL,
      byte_length INTEGER NOT NULL,
      capture_method TEXT NOT NULL,
      authorization_status TEXT NOT NULL,
      created_at TEXT NOT NULL,
      CHECK (authorization_status IN ('draft', 'approved')),
      CHECK (byte_length >= 0)
    );

    CREATE TABLE IF NOT EXISTS context_sessions (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id),
      target_client_id TEXT REFERENCES clients(id),
      target_model TEXT,
      conversation_id TEXT REFERENCES sessions(id),
      workspace_id TEXT REFERENCES workspaces(id),
      retrieval_mode TEXT,
      capture_clipboard INTEGER NOT NULL DEFAULT 1,
      byte_limit INTEGER NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      activated_at TEXT,
      closed_at TEXT,
      revoked_at TEXT,
      CHECK (status IN (
        'project_selected', 'client_selected', 'context_reviewed',
        'active', 'closed', 'expired', 'revoked'
      )),
      CHECK (retrieval_mode IS NULL OR retrieval_mode IN ('manual', 'recent', 'on_demand')),
      CHECK (byte_limit > 0)
    );

    CREATE TABLE IF NOT EXISTS context_session_messages (
      context_session_id TEXT NOT NULL REFERENCES context_sessions(id),
      message_id TEXT NOT NULL REFERENCES messages(id),
      PRIMARY KEY (context_session_id, message_id)
    );

    CREATE TABLE IF NOT EXISTS context_session_files (
      context_session_id TEXT NOT NULL REFERENCES context_sessions(id),
      project_file_id TEXT NOT NULL REFERENCES project_files(id),
      PRIMARY KEY (context_session_id, project_file_id)
    );

    CREATE TABLE IF NOT EXISTS session_events (
      id TEXT PRIMARY KEY,
      context_session_id TEXT NOT NULL REFERENCES context_sessions(id),
      check_name TEXT NOT NULL,
      result TEXT NOT NULL,
      detail TEXT NOT NULL,
      created_at TEXT NOT NULL,
      CHECK (result IN ('pass', 'fail'))
    );
  `);
  addColumn(db, 'projects', 'archived_at', 'ALTER TABLE projects ADD COLUMN archived_at TEXT');
  addColumn(db, 'messages', 'source_model', 'ALTER TABLE messages ADD COLUMN source_model TEXT');
  addColumn(
    db,
    'messages',
    'capture_method',
    "ALTER TABLE messages ADD COLUMN capture_method TEXT NOT NULL DEFAULT 'packet'",
  );
  addColumn(
    db,
    'messages',
    'authorization_status',
    "ALTER TABLE messages ADD COLUMN authorization_status TEXT NOT NULL DEFAULT 'packet'",
  );
  addColumn(
    db,
    'messages',
    'content_sha256',
    'ALTER TABLE messages ADD COLUMN content_sha256 TEXT',
  );
  addColumn(
    db,
    'messages',
    'pinned',
    'ALTER TABLE messages ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0',
  );
  addColumn(
    db,
    'sessions',
    'workspace_id',
    'ALTER TABLE sessions ADD COLUMN workspace_id TEXT REFERENCES workspaces(id)',
  );
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_workspaces_project ON workspaces(project_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_project_files_project ON project_files(project_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_context_sessions_project ON context_sessions(project_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_session_events_session ON session_events(context_session_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_messages_project_auth ON messages(authorization_status, captured_at);
  `);
  const fts = one(
    db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'memory_fts'")
      .get(),
  );
  if (!fts) {
    db.exec(`
      CREATE VIRTUAL TABLE memory_fts USING fts5(message_id UNINDEXED, body, tokenize = 'unicode61');
      CREATE TRIGGER memory_fts_insert AFTER INSERT ON messages BEGIN
        INSERT INTO memory_fts(message_id, body) VALUES (new.id, new.text);
      END;
    `);
  }
  db.exec(`
    CREATE TRIGGER IF NOT EXISTS memory_fts_delete AFTER DELETE ON messages BEGIN
      DELETE FROM memory_fts WHERE message_id = old.id;
    END;
    CREATE TRIGGER IF NOT EXISTS memory_fts_update AFTER UPDATE OF text ON messages BEGIN
      DELETE FROM memory_fts WHERE message_id = old.id;
      INSERT INTO memory_fts(message_id, body) VALUES (new.id, new.text);
    END;
    INSERT INTO memory_fts(message_id, body)
    SELECT id, text FROM messages
    WHERE id NOT IN (SELECT message_id FROM memory_fts WHERE message_id IS NOT NULL);
  `);
}

/**
 * User-declared links between a project and an external conversation.
 * A window title is not accepted as an identifier.
 */
function applyMigration5(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS conversation_bindings (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id),
      client_id TEXT NOT NULL REFERENCES clients(id),
      external_ref TEXT,
      workspace_ref TEXT,
      label TEXT NOT NULL,
      binding_method TEXT NOT NULL,
      verification_status TEXT NOT NULL,
      conversation_id TEXT REFERENCES sessions(id),
      created_at TEXT NOT NULL,
      removed_at TEXT,
      CHECK (binding_method IN ('user_declared')),
      CHECK (verification_status IN ('unverified', 'user_confirmed'))
    );
    CREATE INDEX IF NOT EXISTS idx_bindings_project ON conversation_bindings(project_id, created_at);
  `);
  addColumn(
    db,
    'context_sessions',
    'binding_id',
    'ALTER TABLE context_sessions ADD COLUMN binding_id TEXT REFERENCES conversation_bindings(id)',
  );
  addColumn(
    db,
    'context_sessions',
    'capture_enabled',
    'ALTER TABLE context_sessions ADD COLUMN capture_enabled INTEGER NOT NULL DEFAULT 0',
  );
}

/**
 * Records that an authenticated MCP client completed a handshake or a tool call.
 * Tokens, arguments, and message text are not stored.
 */
function applyMigration6(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS mcp_client_activity (
      client_id TEXT PRIMARY KEY REFERENCES clients(id),
      last_handshake_at TEXT,
      last_method TEXT,
      last_tool_at TEXT,
      last_tool_name TEXT
    );
  `);
}

/** A stored conversation link can be marked stale without deleting the binding. */
function applyMigration7(db: DatabaseSync): void {
  addColumn(db, 'conversation_bindings', 'stale_at', 'ALTER TABLE conversation_bindings ADD COLUMN stale_at TEXT');
}

/**
 * Project-scoped native handoffs. Copied, inserted, retrieved, and submitted stay separate.
 * Creating a handoff does not start an application or submit a message.
 */
function applyMigration8(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS handoffs (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id),
      source_client TEXT NOT NULL REFERENCES clients(id),
      destination_client TEXT NOT NULL REFERENCES clients(id),
      conversation_id TEXT,
      text TEXT NOT NULL,
      content_sha256 TEXT NOT NULL,
      status TEXT NOT NULL,
      delivery_mechanism TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      CHECK (status IN ('saved', 'copied', 'inserted', 'retrieved', 'submitted')),
      CHECK (source_client != destination_client)
    );
    CREATE INDEX IF NOT EXISTS idx_handoffs_project ON handoffs(project_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_handoffs_destination ON handoffs(destination_client, status, created_at);

    CREATE TABLE IF NOT EXISTS handoff_receipts (
      id TEXT PRIMARY KEY,
      handoff_id TEXT NOT NULL REFERENCES handoffs(id),
      client_id TEXT NOT NULL REFERENCES clients(id),
      check_name TEXT NOT NULL,
      detail TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_handoff_receipts_handoff ON handoff_receipts(handoff_id, created_at);
  `);
}

function applyMigration9(db: DatabaseSync): void {
  addColumn(db, 'handoffs', 'task_id', 'ALTER TABLE handoffs ADD COLUMN task_id TEXT');
  addColumn(db, 'handoffs', 'binding_id', 'ALTER TABLE handoffs ADD COLUMN binding_id TEXT');
  addColumn(db, 'handoffs', 'result_text', 'ALTER TABLE handoffs ADD COLUMN result_text TEXT');
  addColumn(db, 'handoffs', 'result_sha256', 'ALTER TABLE handoffs ADD COLUMN result_sha256 TEXT');
  addColumn(db, 'handoffs', 'result_status', "ALTER TABLE handoffs ADD COLUMN result_status TEXT NOT NULL DEFAULT 'none'");
  addColumn(db, 'handoffs', 'result_message_id', 'ALTER TABLE handoffs ADD COLUMN result_message_id TEXT');
  addColumn(db, 'handoffs', 'result_source_client', 'ALTER TABLE handoffs ADD COLUMN result_source_client TEXT');
  db.exec(`UPDATE handoffs SET task_id = id WHERE task_id IS NULL OR task_id = ''`);
}

function applyMigration10(db: DatabaseSync): void {
  addColumn(db, 'handoffs', 'lifecycle', "ALTER TABLE handoffs ADD COLUMN lifecycle TEXT NOT NULL DEFAULT 'created'");
  addColumn(db, 'handoffs', 'conversation_check', 'ALTER TABLE handoffs ADD COLUMN conversation_check TEXT');
  addColumn(db, 'handoffs', 'failure_detail', 'ALTER TABLE handoffs ADD COLUMN failure_detail TEXT');
  addColumn(db, 'handoffs', 'result_delivery_status', 'ALTER TABLE handoffs ADD COLUMN result_delivery_status TEXT');
  addColumn(db, 'handoffs', 'result_delivery_mechanism', 'ALTER TABLE handoffs ADD COLUMN result_delivery_mechanism TEXT');
  db.exec(`
    UPDATE handoffs SET lifecycle = CASE
      WHEN result_status IN ('draft', 'approved') AND status = 'inserted' THEN 'result_captured'
      WHEN status = 'inserted' THEN 'awaiting_execution'
      WHEN status IN ('copied', 'retrieved') THEN 'created'
      ELSE 'created'
    END
    WHERE lifecycle IS NULL OR lifecycle = 'created'
  `);
}

function addColumn(db: DatabaseSync, table: string, column: string, sql: string): void {
  const rows = many(db.prepare(`PRAGMA table_info(${table})`).all());
  if (rows.some((row) => text(row, 'name') === column)) return;
  db.exec(sql);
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
