import { randomBytes, randomUUID } from 'node:crypto';
import { lstatSync, unlinkSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import {
  applyRedactions,
  scanForSecrets,
  SCANNER_LIMITATION,
  type RedactionFinding,
} from '@contextbridge/privacy';
import {
  CLIENTS,
  MAX_ATTACHMENT_BYTES,
  MAX_PACKET_BYTES,
  PACKET_MEDIA_TYPE,
  RECEIPT_MEANINGS,
  canonicalize,
  clientById,
  emptyManifest,
  manifestSchema,
  packetBodySchema,
  renderPacketMarkdown,
  ProtocolError,
  sealPacket,
  supportsFileExport,
  verifyEnvelopeBytes,
  assessInsertion,
  type ClientId,
  type PacketArtifact,
  type PacketBody,
  type PacketMessage,
  type ReceiptCheck,
  type ReceiptResult,
  assessComposerTarget,
} from '@contextbridge/protocol';

import {
  ensureStorageLayout,
  integer,
  many,
  migrate,
  migrationVersion,
  one,
  openDatabase,
  protectStorageFile,
  text,
  textOrNull,
  withTransaction,
  type SqlRow,
} from './db.js';
import { digest, fileDigest } from './digest.js';
import { ContextBridgeError } from './errors.js';
import { pasteSentence } from './paste.js';
import {
  PathGuardError,
  atomicCreateExclusive,
  atomicReplace,
  confine,
  ensureDirInside,
  gitignoreStatus,
  readNamedFile,
  resolveProjectRoot,
} from './paths.js';

export function defaultStorageRoot(): string {
  return path.join(homedir(), '.contextbridge');
}

export interface Project {
  id: string;
  name: string;
  createdAt: string;
  rootPath: string | null;
  archivedAt: string | null;
}

export interface StoredPacket {
  id: string;
  projectId: string;
  parentPacketId: string | null;
  createdAt: string;
  mediaType: string;
  sha256: string;
  canonical: string;
  body: PacketBody;
}

export interface NewMessageInput {
  role: 'user' | 'assistant' | 'unknown';
  text: string;
  sourceMessageId?: string;
  capturedAt?: string;
}

export interface CreatePacketInput {
  projectId: string;
  parentPacketId?: string;
  branchLabel?: string;
  sourceClient: ClientId;
  sourceRef: string;
  title: string;
  messages: NewMessageInput[];
  artifacts?: { relativePath: string }[];
}

export interface ImportResult {
  packet: StoredPacket;
  duplicate: boolean;
  revisionId: string | null;
  transferId: string | null;
}

export interface LocatedFinding extends RedactionFinding {
  messageId: string | null;
  artifactId: string | null;
}

export interface PacketScan {
  packetId: string;
  findings: LocatedFinding[];
  limitation: string;
}

export interface TransferRecord {
  id: string;
  packetId: string;
  destinationClientId: string;
  destinationSessionId: string | null;
  destinationRoot: string | null;
  state: string;
  kind: string;
  exchangePath: string | null;
  createdAt: string;
  confirmedAt: string | null;
}

/** An MCP client identity. The bearer token is not stored on this object. */
export interface McpPrincipal {
  id: string;
  clientId: ClientId;
  label: string;
  projectIds: string[];
  createdAt: string;
  revokedAt: string | null;
}

export interface ReplyDraft {
  id: string;
  parentPacketId: string;
  projectId: string;
  sourceClientId: ClientId;
  credentialId: string;
  text: string;
  status: 'draft' | 'approved' | 'rejected';
  packetId: string | null;
  createdAt: string;
  reviewedAt: string | null;
}

export type OperationState =
  | 'writing'
  | 'files_present'
  | 'receipts_recorded'
  | 'manifest_recorded'
  | 'mismatch'
  | 'interrupted';

export interface OperationRecord {
  id: string;
  transferId: string;
  kind: 'export';
  state: OperationState;
  destinationRoot: string;
  jsonRelative: string;
  markdownRelative: string;
  expectedSha256: string;
  detail: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExportHooks {
  /** Throws after the operation row is committed and before any file is linked. */
  beforeWrite?: () => void;
  /** Runs after the files exist and before the hash is checked. Tests use this to tamper. */
  afterWrite?: (jsonPath: string) => void;
  /** Throws after `files_present` is committed and before receipts are written. */
  afterFilesRecorded?: () => void;
  /** Throws after receipts are committed and before the manifest is replaced. */
  beforeManifest?: () => void;
}

export interface RecoveryItem {
  operationId: string;
  transferId: string;
  previousState: OperationState;
  state: OperationState;
  action:
    | 'completed_receipts'
    | 'repaired_manifest'
    | 'already_settled'
    | 'interrupted'
    | 'hash_mismatch'
    | 'already_failed'
    | 'manifest_inconsistent';
  detail: string;
}

export interface ReceiptRecord {
  id: string;
  transferId: string;
  check: string;
  result: string;
  detail: string;
  createdAt: string;
}

export interface RevisionRecord {
  id: string;
  fromPacketId: string | null;
  toPacketId: string;
  branchLabel: string;
  viaTransferId: string | null;
}

export interface History {
  packets: StoredPacket[];
  revisions: RevisionRecord[];
  transfers: TransferRecord[];
  receipts: ReceiptRecord[];
}

export interface ExportResult {
  transferId: string;
  packetId: string;
  sha256: string;
  jsonPath: string;
  markdownPath: string;
  state: 'file_written' | 'failed';
  paste: string;
}

const TEXT_MEDIA = new Set(['text/plain', 'text/markdown', 'text/html', 'application/json']);

function nowIso(): string {
  return new Date().toISOString();
}

function mediaTypeFor(relativePath: string): string {
  const ext = path.posix.extname(relativePath).toLowerCase();
  const table: Record<string, string> = {
    '.md': 'text/markdown',
    '.txt': 'text/plain',
    '.json': 'application/json',
    '.ts': 'text/plain',
    '.tsx': 'text/plain',
    '.js': 'text/plain',
    '.jsx': 'text/plain',
    '.py': 'text/plain',
    '.html': 'text/html',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
    '.pdf': 'application/pdf',
  };
  return table[ext] ?? 'application/octet-stream';
}

function openEnvelope(bytes: Uint8Array): ReturnType<typeof verifyEnvelopeBytes> {
  try {
    return verifyEnvelopeBytes(bytes);
  } catch (error) {
    if (error instanceof ProtocolError) throw new ContextBridgeError(error.code, error.message);
    throw error;
  }
}

function sealOrThrow(body: PacketBody): ReturnType<typeof sealPacket> {
  try {
    return sealPacket(body);
  } catch (error) {
    unwrapSchema(error);
  }
}

function unwrapSchema(error: unknown): never {
  if (isSchemaError(error)) {
    throw new ContextBridgeError('SCHEMA_INVALID', error.issues[0]?.message ?? 'Invalid packet.');
  }
  throw error;
}

function isSchemaError(error: unknown): error is { issues: { message?: string }[] } {
  return (
    typeof error === 'object' &&
    error !== null &&
    'issues' in error &&
    Array.isArray((error as { issues?: unknown }).issues)
  );
}

export class ContextStore {
  readonly database: DatabaseSync;

  private constructor(
    database: DatabaseSync,
    readonly storageRoot: string,
  ) {
    this.database = database;
  }

  static open(storageRoot: string): ContextStore {
    const root = ensureStorageLayout(storageRoot);
    const dbPath = path.join(root, 'context.db');
    const database = openDatabase(dbPath);
    protectStorageFile(dbPath);
    migrate(database);
    seedClients(database);
    ensureSettings(root);
    return new ContextStore(database, root);
  }

  close(): void {
    this.database.close();
  }

  migrationVersion(): number {
    return migrationVersion(this.database);
  }

  createProject(input: { name: string; rootPath?: string }): Project {
    const name = input.name.trim();
    if (name.length === 0 || name.length > 200) {
      throw new ContextBridgeError('PROJECT_NAME', 'Project name must be 1 to 200 characters.');
    }
    const rootPath = input.rootPath === undefined ? null : resolveProjectRoot(input.rootPath);
    const project: Project = {
      id: randomUUID(),
      name,
      createdAt: nowIso(),
      rootPath,
      archivedAt: null,
    };
    withTransaction(this.database, () => {
      this.database
        .prepare('INSERT INTO projects (id, name, created_at, root_path) VALUES (?, ?, ?, ?)')
        .run(project.id, project.name, project.createdAt, project.rootPath);
    });
    return project;
  }

  getProject(id: string): Project {
    const row = one(this.database.prepare('SELECT * FROM projects WHERE id = ?').get(id));
    if (!row) throw new ContextBridgeError('PROJECT_MISSING', 'Project was not found.');
    return projectFrom(row);
  }

  listProjects(): Project[] {
    return many(this.database.prepare('SELECT * FROM projects ORDER BY created_at, id').all()).map(
      projectFrom,
    );
  }

  createPacket(input: CreatePacketInput): StoredPacket {
    if (!clientById(input.sourceClient)) {
      throw new ContextBridgeError('CLIENT_UNKNOWN', 'Unknown source client.');
    }
    if (input.messages.length === 0) {
      throw new ContextBridgeError('PACKET_EMPTY', 'A packet needs at least one message.');
    }
    const project = this.getProject(input.projectId);
    if (input.parentPacketId) {
      const parent = this.getPacket(input.parentPacketId);
      if (parent.projectId !== project.id) {
        throw new ContextBridgeError(
          'PROJECT_MISMATCH',
          'The parent packet is in a different project.',
        );
      }
    }
    const createdAt = nowIso();
    const packetId = randomUUID();
    const messages: PacketMessage[] = input.messages.map((message, ordinal) => ({
      id: randomUUID(),
      role: message.role,
      text: message.text,
      ordinal,
      source_message_id: message.sourceMessageId ?? '',
      captured_at: message.capturedAt ?? createdAt,
    }));
    const artifacts = this.collectArtifacts(project, input.artifacts ?? []);
    const sealed = sealOrThrow({
      schema: 'contextbridge.packet/1',
      id: packetId,
      parent_id: input.parentPacketId ?? null,
      created_at: createdAt,
      source_client: input.sourceClient,
      source_ref: input.sourceRef,
      messages,
      artifacts,
      selection: {
        message_ids: messages.map((message) => message.id),
        artifact_ids: artifacts.map((artifact) => artifact.id),
      },
    });
    withTransaction(this.database, () => {
      const sessionId = this.sessionId(
        project.id,
        input.sourceClient,
        input.sourceRef,
        input.title,
        createdAt,
      );
      this.insertPacket(project.id, sealed, sessionId, input.branchLabel ?? '');
    });
    return this.getPacket(packetId);
  }

  getPacket(id: string): StoredPacket {
    const row = one(this.database.prepare('SELECT * FROM packets WHERE id = ?').get(id));
    if (!row) throw new ContextBridgeError('PACKET_MISSING', 'Packet was not found.');
    return packetFrom(row);
  }

  listPackets(projectId: string): StoredPacket[] {
    this.getProject(projectId);
    return many(
      this.database
        .prepare('SELECT * FROM packets WHERE project_id = ? ORDER BY created_at, id')
        .all(projectId),
    ).map(packetFrom);
  }

  importPacket(
    bytes: Uint8Array,
    options: { projectId?: string; requireParent?: boolean; sourcePath?: string },
  ): ImportResult {
    const sealed = openEnvelope(bytes);
    return withTransaction(this.database, () => {
      const existing = one(
        this.database.prepare('SELECT * FROM packets WHERE id = ?').get(sealed.body.id),
      );
      if (existing) {
        if (
          text(existing, 'body') !== sealed.canonical ||
          text(existing, 'canonical_sha256') !== sealed.sha256
        ) {
          throw new ContextBridgeError(
            'IMMUTABLE_CONFLICT',
            'This packet id is already stored with different bytes.',
          );
        }
        return {
          packet: packetFrom(existing),
          duplicate: true,
          revisionId: null,
          transferId: null,
        };
      }
      let projectId = options.projectId;
      if (sealed.body.parent_id) {
        const parent = one(
          this.database.prepare('SELECT * FROM packets WHERE id = ?').get(sealed.body.parent_id),
        );
        if (!parent)
          throw new ContextBridgeError('PARENT_MISSING', 'The parent packet is not in the store.');
        if (projectId && projectId !== text(parent, 'project_id')) {
          throw new ContextBridgeError(
            'PROJECT_MISMATCH',
            'The parent packet is in a different project.',
          );
        }
        projectId = text(parent, 'project_id');
      } else if (options.requireParent) {
        throw new ContextBridgeError('PARENT_REQUIRED', 'A reply packet must name a parent_id.');
      }
      if (!projectId)
        throw new ContextBridgeError(
          'PROJECT_REQUIRED',
          'Import of a root packet needs a project id.',
        );
      const project = one(
        this.database.prepare('SELECT id FROM projects WHERE id = ?').get(projectId),
      );
      if (!project) throw new ContextBridgeError('PROJECT_MISSING', 'Project was not found.');
      const sessionId = this.sessionId(
        projectId,
        sealed.body.source_client,
        sealed.body.source_ref,
        sealed.body.source_ref.slice(0, 200),
        sealed.body.created_at,
      );
      const revisionId = this.insertPacket(projectId, sealed, sessionId, '', null);
      let transferId: string | null = null;
      if (sealed.body.parent_id) {
        transferId = randomUUID();
        const createdAt = nowIso();
        this.database
          .prepare(
            `INSERT INTO transfers (
              id, packet_id, destination_client_id, destination_session_id, destination_root,
              state, kind, exchange_path, created_at, confirmed_at
            ) VALUES (?, ?, ?, NULL, NULL, 'file_written', 'import', ?, ?, ?)`,
          )
          .run(
            transferId,
            sealed.body.id,
            sealed.body.source_client,
            options.sourcePath ?? null,
            createdAt,
            createdAt,
          );
        this.database
          .prepare('UPDATE revisions SET via_transfer_id = ? WHERE id = ?')
          .run(transferId, revisionId);
        this.addReceipt(
          transferId,
          'file_integrity_verified',
          'pass',
          `${RECEIPT_MEANINGS.file_integrity_verified.pass} ${RECEIPT_MEANINGS.file_integrity_verified.not}`,
        );
        this.addReceipt(
          transferId,
          'reply_parent_linked',
          'pass',
          `parent_id=${sealed.body.parent_id}. ${RECEIPT_MEANINGS.reply_parent_linked.not}`,
        );
      }
      return { packet: this.getPacket(sealed.body.id), duplicate: false, revisionId, transferId };
    });
  }

  scanPacket(packetId: string): PacketScan {
    const packet = this.getPacket(packetId);
    return {
      packetId,
      findings: this.findingsFor(packet),
      limitation: SCANNER_LIMITATION,
    };
  }

  redactToChild(packetId: string, findingIds: readonly string[]): StoredPacket {
    if (findingIds.length === 0) {
      throw new ContextBridgeError('FINDING_REQUIRED', 'Name at least one finding to redact.');
    }
    const packet = this.getPacket(packetId);
    const before = packet.canonical;
    const findings = this.findingsFor(packet);
    const known = new Set(findings.map((finding) => finding.id));
    for (const id of findingIds) {
      if (!known.has(id)) throw new ContextBridgeError('UNKNOWN_FINDING', `Unknown finding ${id}.`);
    }
    if (findings.some((finding) => finding.artifactId && findingIds.includes(finding.id))) {
      throw new ContextBridgeError(
        'ATTACHMENT_REDACTION_UNSUPPORTED',
        'Redacting attachment bytes is not implemented. Acknowledge the finding or omit the attachment.',
      );
    }
    const messages: NewMessageInput[] = packet.body.messages.map((message) => {
      const local = scanForSecrets(message.text);
      const selected = new Set(
        findingIds
          .filter((id) => id.startsWith(`${message.id}:`))
          .map((id) => id.slice(message.id.length + 1)),
      );
      return {
        role: message.role,
        text: applyRedactions(message.text, local, selected),
        sourceMessageId: message.source_message_id,
        capturedAt: message.captured_at,
      };
    });
    const child = this.createPacket({
      projectId: packet.projectId,
      parentPacketId: packet.id,
      branchLabel: 'redaction',
      sourceClient: packet.body.source_client,
      sourceRef: packet.body.source_ref,
      title: packet.body.source_ref.slice(0, 200),
      messages,
    });
    const after = this.getPacket(packet.id).canonical;
    if (after !== before) {
      throw new ContextBridgeError('STORE_INTEGRITY', 'Redaction changed the parent packet.');
    }
    return child;
  }

  prepareTransfer(input: {
    packetId: string;
    destinationClientId: string;
    destinationRoot: string;
    destinationSessionId?: string;
  }): TransferRecord {
    if (!supportsFileExport(input.destinationClientId)) {
      throw new ContextBridgeError(
        'CLIENT_UNAVAILABLE',
        `${input.destinationClientId} is listed and has no file handoff in this release.`,
      );
    }
    const packet = this.getPacket(input.packetId);
    const project = this.getProject(packet.projectId);
    const root = resolveProjectRoot(input.destinationRoot);
    if (project.rootPath && project.rootPath !== root) {
      throw new ContextBridgeError(
        'ROOT_MISMATCH',
        'The destination root does not match the project root.',
      );
    }
    if (input.destinationSessionId) {
      const session = one(
        this.database
          .prepare('SELECT project_id FROM sessions WHERE id = ?')
          .get(input.destinationSessionId),
      );
      if (!session || text(session, 'project_id') !== packet.projectId) {
        throw new ContextBridgeError(
          'SESSION_MISSING',
          'The destination session is not in this project.',
        );
      }
    }
    const id = randomUUID();
    const createdAt = nowIso();
    withTransaction(this.database, () => {
      this.database
        .prepare(
          `INSERT INTO transfers (
            id, packet_id, destination_client_id, destination_session_id, destination_root,
            state, kind, exchange_path, created_at, confirmed_at
          ) VALUES (?, ?, ?, ?, ?, 'prepared', 'export', NULL, ?, NULL)`,
        )
        .run(
          id,
          packet.id,
          input.destinationClientId,
          input.destinationSessionId ?? null,
          root,
          createdAt,
        );
      this.addReceipt(
        id,
        'transfer_prepared',
        'pass',
        `destination=${input.destinationClientId} root=${root}. ${RECEIPT_MEANINGS.transfer_prepared.not}`,
      );
    });
    return this.getTransfer(id);
  }

  confirmTransfer(
    transferId: string,
    options: {
      confirm: boolean;
      acknowledgeFindings?: boolean;
      acknowledgeChild?: boolean;
      acceptGitRisk?: boolean;
    },
  ): TransferRecord {
    if (options.confirm !== true) {
      throw new ContextBridgeError(
        'CONFIRMATION_REQUIRED',
        'Pass confirm: true to confirm this destination.',
      );
    }
    const transfer = this.getTransfer(transferId);
    if (transfer.state !== 'prepared') {
      throw new ContextBridgeError('INVALID_STATE', 'Only a prepared transfer can be confirmed.');
    }
    const packet = this.getPacket(transfer.packetId);
    const findings = this.findingsFor(packet);
    if (findings.length > 0 && options.acknowledgeFindings !== true) {
      const counts = countCategories(findings);
      throw new ContextBridgeError(
        'PRIVACY_REVIEW_REQUIRED',
        `Scanner findings require explicit acknowledgement (${counts}). Review them, redact to a child packet, or pass acknowledgeFindings. ${SCANNER_LIMITATION}`,
      );
    }
    const children = this.childCount(packet.id);
    if (children > 0 && options.acknowledgeChild !== true) {
      throw new ContextBridgeError(
        'STALE_PACKET',
        `This packet already has ${children} child packet(s). Pass acknowledgeChild to export this packet anyway.`,
      );
    }
    if (!transfer.destinationRoot)
      throw new ContextBridgeError('ROOT_REQUIRED', 'The transfer has no project root.');
    const git = gitignoreStatus(transfer.destinationRoot);
    if (git.git && !git.ignored && options.acceptGitRisk !== true) {
      throw new ContextBridgeError(
        'GITIGNORE_REQUIRED',
        'Refusing to confirm a write into a Git checkout until .gitignore contains .contextbridge/ or the person accepts the risk.',
      );
    }
    withTransaction(this.database, () => {
      this.addReceipt(
        transferId,
        'privacy_reviewed',
        'pass',
        `findings=${findings.length}. ${RECEIPT_MEANINGS.privacy_reviewed.not}`,
      );
      if (findings.length > 0) {
        this.addReceipt(
          transferId,
          'user_kept_secret',
          'pass',
          `categories=${countCategories(findings)}. ${RECEIPT_MEANINGS.user_kept_secret.not}`,
        );
      }
      if (children > 0) {
        this.addReceipt(
          transferId,
          'stale_warning_shown',
          'pass',
          `children=${children}. ${RECEIPT_MEANINGS.stale_warning_shown.not}`,
        );
      }
      if (!git.git) {
        this.addReceipt(
          transferId,
          'gitignore_present',
          'pass',
          'Not a Git checkout. A later git init is not covered by this check.',
        );
      } else if (git.ignored) {
        this.addReceipt(
          transferId,
          'gitignore_present',
          'pass',
          RECEIPT_MEANINGS.gitignore_present.pass,
        );
      } else {
        this.addReceipt(transferId, 'gitignore_present', 'fail', 'No .contextbridge ignore entry.');
        this.addReceipt(
          transferId,
          'user_accepted_git_risk',
          'pass',
          RECEIPT_MEANINGS.user_accepted_git_risk.pass,
        );
      }
      this.addReceipt(
        transferId,
        'transfer_confirmed',
        'pass',
        `destination=${transfer.destinationClientId} root=${transfer.destinationRoot}. ${RECEIPT_MEANINGS.transfer_confirmed.not}`,
      );
      this.database
        .prepare(
          `UPDATE transfers SET state = 'confirmed', confirmed_at = ? WHERE id = ? AND state = 'prepared'`,
        )
        .run(nowIso(), transferId);
    });
    return this.getTransfer(transferId);
  }

  exportTransfer(transferId: string, options?: ExportHooks): ExportResult {
    const transfer = this.getTransfer(transferId);
    if (transfer.state !== 'confirmed') {
      throw new ContextBridgeError('INVALID_STATE', 'Export requires a confirmed transfer.');
    }
    if (!transfer.destinationRoot)
      throw new ContextBridgeError('ROOT_REQUIRED', 'The transfer has no project root.');
    const git = gitignoreStatus(transfer.destinationRoot);
    if (git.git && !git.ignored && !this.hasReceipt(transferId, 'user_accepted_git_risk', 'pass')) {
      throw new ContextBridgeError(
        'GITIGNORE_REQUIRED',
        'The Git ignore entry is missing and the risk was not accepted.',
      );
    }
    const packet = this.getPacket(transfer.packetId);
    const sealed = sealOrThrow(packet.body);
    if (sealed.canonical !== packet.canonical || sealed.sha256 !== packet.sha256) {
      throw new ContextBridgeError('STORE_INTEGRITY', 'Stored packet bytes changed.');
    }
    const directory = `.contextbridge/outbox/${transfer.destinationClientId}`;
    ensureDirInside(transfer.destinationRoot, '.contextbridge/inbox');
    ensureDirInside(transfer.destinationRoot, directory);
    const jsonRelative = `${directory}/${packet.id}.json`;
    const markdownRelative = `${directory}/${packet.id}.md`;
    const operation = this.beginExportOperation({
      transferId,
      destinationRoot: transfer.destinationRoot,
      jsonRelative,
      markdownRelative,
      expectedSha256: packet.sha256,
    });
    if (operation.state === 'mismatch') {
      throw new ContextBridgeError(
        'HASH_MISMATCH',
        'This export already failed a hash check. Reconcile reports it; the file was not replaced.',
      );
    }
    const jsonPath = confine(transfer.destinationRoot, jsonRelative);
    const markdownPath = confine(transfer.destinationRoot, markdownRelative);
    const payload = Buffer.from(sealed.envelopeCanonical, 'utf8');
    const markdown = Buffer.from(renderPacketMarkdown(packet.body, packet.sha256), 'utf8');
    if (this.otherOperationOwns(operation)) {
      const message = 'Refusing to overwrite an existing file.';
      this.markOperation(operation.id, 'interrupted', message);
      this.failTransfer(transferId, message);
      throw new PathGuardError(message);
    }
    if (!this.regularFileExists(jsonPath) || !this.regularFileExists(markdownPath)) {
      options?.beforeWrite?.();
      const createdJson = !this.regularFileExists(jsonPath);
      try {
        if (createdJson) atomicCreateExclusive(jsonPath, payload);
      } catch (error) {
        this.markOperation(operation.id, 'interrupted', errorMessage(error));
        this.failTransfer(transferId, errorMessage(error));
        throw error;
      }
      try {
        if (!this.regularFileExists(markdownPath)) atomicCreateExclusive(markdownPath, markdown);
      } catch (error) {
        if (createdJson) unlinkQuiet(jsonPath);
        this.markOperation(operation.id, 'interrupted', errorMessage(error));
        this.failTransfer(transferId, errorMessage(error));
        throw error;
      }
    }
    try {
      options?.afterWrite?.(jsonPath);
      const readBack = readNamedFile(jsonPath);
      if (!readBack.equals(payload)) {
        throw new ContextBridgeError(
          'HASH_MISMATCH',
          'Exported bytes changed before verification.',
        );
      }
      const checked = verifyEnvelopeBytes(readBack);
      if (checked.sha256 !== packet.sha256) {
        throw new ContextBridgeError(
          'HASH_MISMATCH',
          'Exported body hash does not match the stored packet.',
        );
      }
    } catch (error) {
      this.markOperation(operation.id, 'mismatch', errorMessage(error));
      this.recordVerificationFailure(transferId, jsonPath, errorMessage(error));
      return {
        transferId,
        packetId: packet.id,
        sha256: packet.sha256,
        jsonPath,
        markdownPath,
        state: 'failed',
        paste: '',
      };
    }
    this.markOperation(operation.id, 'files_present', 'Exchange files match the stored packet.');
    options?.afterFilesRecorded?.();
    this.persistExportReceipts(transferId, jsonPath, jsonRelative);
    options?.beforeManifest?.();
    this.writeManifest(transfer.destinationRoot, {
      packet_id: packet.id,
      transfer_id: transferId,
      destination_client_id: packetDestination(transfer.destinationClientId),
      json_path: jsonRelative,
      markdown_path: markdownRelative,
      canonical_sha256: packet.sha256,
      written_at: nowIso(),
    });
    this.markOperation(operation.id, 'manifest_recorded', 'Manifest entry matches the export.');
    return {
      transferId,
      packetId: packet.id,
      sha256: packet.sha256,
      jsonPath,
      markdownPath,
      state: 'file_written',
      paste: pasteSentence({
        destinationClientId: transfer.destinationClientId,
        packetId: packet.id,
        exchangePath: jsonPath,
        sha256: packet.sha256,
      }),
    };
  }

  /**
   * Finish export bookkeeping that a crash left behind. Writing a missing
   * packet file is not done here; that still requires exportTransfer.
   * A second call does not add a second copy of the same receipt.
   */
  reconcile(): RecoveryItem[] {
    return this.listOperations().map((operation) => this.reconcileOperation(operation));
  }

  listOperations(): OperationRecord[] {
    return many(
      this.database.prepare('SELECT * FROM operations ORDER BY created_at, id').all(),
    ).map(operationFrom);
  }

  listReceipts(transferId: string): ReceiptRecord[] {
    this.getTransfer(transferId);
    return many(
      this.database
        .prepare('SELECT * FROM receipts WHERE transfer_id = ? ORDER BY created_at, id')
        .all(transferId),
    ).map(receiptFrom);
  }

  packetMarkdown(packetId: string): string {
    const packet = this.getPacket(packetId);
    return renderPacketMarkdown(packet.body, packet.sha256);
  }

  overview(): {
    projects: Project[];
    transfers: TransferRecord[];
    operations: OperationRecord[];
    clients: typeof CLIENTS;
  } {
    return {
      projects: this.listProjects(),
      transfers: many(
        this.database
          .prepare('SELECT * FROM transfers ORDER BY created_at DESC, id DESC LIMIT 20')
          .all(),
      ).map(transferFrom),
      operations: this.listOperations(),
      clients: CLIENTS,
    };
  }

  pairExtension(extensionId: string): { ids: string[] } {
    if (!/^[a-p]{32}$/.test(extensionId)) {
      throw new ContextBridgeError(
        'EXTENSION_ID',
        'A Chrome extension id is 32 characters from a to p.',
      );
    }
    const ids = new Set(this.pairedExtensionIds());
    ids.add(extensionId);
    this.writePairedExtensions([...ids].sort());
    return { ids: this.pairedExtensionIds() };
  }

  pairedExtensionIds(): string[] {
    const file = path.join(this.storageRoot, 'config', 'paired-extensions.json');
    try {
      const parsed = JSON.parse(readNamedFile(file).toString('utf8')) as {
        ids?: unknown;
      };
      if (!Array.isArray(parsed.ids)) return [];
      return parsed.ids.filter((id): id is string => typeof id === 'string');
    } catch (error) {
      if (error instanceof ContextBridgeError && error.code === 'FILE_MISSING') return [];
      throw error;
    }
  }

  private writePairedExtensions(ids: string[]): void {
    const file = path.join(this.storageRoot, 'config', 'paired-extensions.json');
    atomicReplace(
      file,
      Buffer.from(
        canonicalize({
          schema: 'contextbridge.extensions/1',
          ids,
        }),
        'utf8',
      ),
    );
  }

  /**
   * Approve one client to read one packet. This does not write an exchange
   * file and does not start the destination. A confirmed or verified file
   * export to the same client already counts as this approval.
   */
  approveClientRead(input: {
    packetId: string;
    destinationClientId: string;
    confirm: boolean;
    acknowledgeFindings?: boolean;
    acknowledgeChild?: boolean;
  }): TransferRecord {
    if (input.confirm !== true) {
      throw new ContextBridgeError(
        'CONFIRMATION_REQUIRED',
        'Pass confirm: true to approve this client to read the packet.',
      );
    }
    if (!clientById(input.destinationClientId)) {
      throw new ContextBridgeError('CLIENT_UNKNOWN', 'Unknown destination client.');
    }
    const packet = this.getPacket(input.packetId);
    const existing = this.findReadGrant(packet.id, input.destinationClientId);
    if (existing) return existing;
    const findings = this.findingsFor(packet);
    if (findings.length > 0 && input.acknowledgeFindings !== true) {
      throw new ContextBridgeError(
        'PRIVACY_REVIEW_REQUIRED',
        `Scanner findings require explicit acknowledgement (${countCategories(findings)}). Review them, redact to a child packet, or pass acknowledgeFindings. ${SCANNER_LIMITATION}`,
      );
    }
    const children = this.childCount(packet.id);
    if (children > 0 && input.acknowledgeChild !== true) {
      throw new ContextBridgeError(
        'STALE_PACKET',
        `This packet already has ${children} child packet(s). Pass acknowledgeChild to approve this packet anyway.`,
      );
    }
    const id = randomUUID();
    const createdAt = nowIso();
    withTransaction(this.database, () => {
      const again = this.findReadGrant(packet.id, input.destinationClientId);
      if (again) return;
      this.database
        .prepare(
          `INSERT INTO transfers (
            id, packet_id, destination_client_id, destination_session_id, destination_root,
            state, kind, exchange_path, created_at, confirmed_at
          ) VALUES (?, ?, ?, NULL, NULL, 'confirmed', 'export', NULL, ?, ?)`,
        )
        .run(id, packet.id, input.destinationClientId, createdAt, createdAt);
      this.addReceipt(
        id,
        'privacy_reviewed',
        'pass',
        `findings=${findings.length}. ${RECEIPT_MEANINGS.privacy_reviewed.not}`,
      );
      if (findings.length > 0) {
        this.addReceipt(
          id,
          'user_kept_secret',
          'pass',
          `categories=${countCategories(findings)}. ${RECEIPT_MEANINGS.user_kept_secret.not}`,
        );
      }
      if (children > 0) {
        this.addReceipt(
          id,
          'stale_warning_shown',
          'pass',
          `children=${children}. ${RECEIPT_MEANINGS.stale_warning_shown.not}`,
        );
      }
      this.addReceipt(
        id,
        'client_read_approved',
        'pass',
        `${RECEIPT_MEANINGS.client_read_approved.pass} ${RECEIPT_MEANINGS.client_read_approved.not}`,
      );
    });
    return this.findReadGrant(packet.id, input.destinationClientId) ?? this.getTransfer(id);
  }

  createMcpCredential(input: { clientId: string; label: string; projectIds: readonly string[] }): {
    credential: McpPrincipal;
    token: string;
  } {
    const client = clientById(input.clientId);
    if (!client) throw new ContextBridgeError('CLIENT_UNKNOWN', 'Unknown MCP client.');
    const label = input.label.trim();
    if (label.length === 0 || label.length > 200) {
      throw new ContextBridgeError(
        'CREDENTIAL_LABEL',
        'Credential label must be 1 to 200 characters.',
      );
    }
    const projectIds = [...new Set(input.projectIds)];
    if (projectIds.length === 0) {
      throw new ContextBridgeError(
        'PROJECT_REQUIRED',
        'An MCP credential needs at least one project.',
      );
    }
    for (const projectId of projectIds) this.getProject(projectId);
    const token = randomBytes(32).toString('hex');
    const credential: McpPrincipal = {
      id: randomUUID(),
      clientId: client.id,
      label,
      projectIds: [...projectIds].sort(),
      createdAt: nowIso(),
      revokedAt: null,
    };
    withTransaction(this.database, () => {
      this.database
        .prepare(
          `INSERT INTO mcp_credentials (id, client_id, label, token_sha256, created_at, revoked_at)
           VALUES (?, ?, ?, ?, ?, NULL)`,
        )
        .run(
          credential.id,
          credential.clientId,
          credential.label,
          digest(token),
          credential.createdAt,
        );
      const link = this.database.prepare(
        'INSERT INTO mcp_credential_projects (credential_id, project_id) VALUES (?, ?)',
      );
      for (const projectId of credential.projectIds) link.run(credential.id, projectId);
    });
    return { credential, token };
  }

  listMcpCredentials(): McpPrincipal[] {
    return many(
      this.database.prepare('SELECT * FROM mcp_credentials ORDER BY created_at, id').all(),
    ).map((row) => this.principalFrom(row));
  }

  setMcpProject(id: string, projectId: string, grant: boolean): McpPrincipal {
    return withTransaction(this.database, () => {
      const current = this.mcpCredential(id);
      if (current.revokedAt) throw new ContextBridgeError('INVALID_STATE', 'Credential revoked.');
      this.getProject(projectId);
      this.database.prepare(grant
        ? 'INSERT OR IGNORE INTO mcp_credential_projects (credential_id, project_id) VALUES (?, ?)'
        : 'DELETE FROM mcp_credential_projects WHERE credential_id = ? AND project_id = ?'
      ).run(id, projectId);
      return this.mcpCredential(id);
    });
  }

  revokeMcpCredential(id: string): McpPrincipal {
    const current = this.mcpCredential(id);
    if (current.revokedAt) return current;
    const revokedAt = nowIso();
    this.database
      .prepare('UPDATE mcp_credentials SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL')
      .run(revokedAt, id);
    return this.mcpCredential(id);
  }

  /** SHA-256 lookup. The dashboard token is not a row here, so it does not authenticate. */
  authenticateMcp(token: string): McpPrincipal | undefined {
    if (token.length < 32) return undefined;
    const row = one(
      this.database
        .prepare('SELECT * FROM mcp_credentials WHERE token_sha256 = ? AND revoked_at IS NULL')
        .get(digest(token)),
    );
    if (!row) return undefined;
    return this.principalFrom(row);
  }

  listProjectsForClient(principal: McpPrincipal): Project[] {
    return this.listProjects().filter((project) => principal.projectIds.includes(project.id));
  }

  listApprovedPackets(principal: McpPrincipal, projectId?: string): StoredPacket[] {
    const projects = this.scopedProjectIds(principal, projectId);
    if (projects.length === 0) return [];
    return this.packetsGrantedTo(principal.clientId, projects);
  }

  inboxForClient(principal: McpPrincipal, projectId?: string): StoredPacket[] {
    const granted = this.listApprovedPackets(principal, projectId);
    if (granted.length === 0) return [];
    const answered = new Set(
      many(
        this.database
          .prepare(
            'SELECT parent_packet_id FROM reply_drafts WHERE credential_id = ? ORDER BY created_at, id',
          )
          .all(principal.id),
      ).map((row) => text(row, 'parent_packet_id')),
    );
    return granted.filter((packet) => !answered.has(packet.id));
  }

  packetForClient(principal: McpPrincipal, packetId: string): StoredPacket {
    const packet = this.getPacket(packetId);
    if (!principal.projectIds.includes(packet.projectId)) {
      throw new ContextBridgeError(
        'PROJECT_SCOPE',
        'This project is outside this client credential.',
      );
    }
    if (!this.findReadGrant(packet.id, principal.clientId)) {
      throw new ContextBridgeError('NOT_APPROVED', 'This packet is not approved for this client.');
    }
    return packet;
  }

  saveReplyDraft(
    principal: McpPrincipal,
    input: { parentPacketId: string; text: string },
  ): ReplyDraft {
    const parent = this.packetForClient(principal, input.parentPacketId);
    if (input.text.trim().length === 0) {
      throw new ContextBridgeError('PACKET_EMPTY', 'A reply draft needs text.');
    }
    if (Buffer.byteLength(input.text, 'utf8') > MAX_PACKET_BYTES) {
      throw new ContextBridgeError(
        'PACKET_TOO_LARGE',
        'The reply draft exceeds the packet byte limit.',
      );
    }
    const draft: ReplyDraft = {
      id: randomUUID(),
      parentPacketId: parent.id,
      projectId: parent.projectId,
      sourceClientId: principal.clientId,
      credentialId: principal.id,
      text: input.text,
      status: 'draft',
      packetId: null,
      createdAt: nowIso(),
      reviewedAt: null,
    };
    this.database
      .prepare(
        `INSERT INTO reply_drafts (
          id, parent_packet_id, project_id, source_client_id, credential_id, body,
          status, packet_id, created_at, reviewed_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'draft', NULL, ?, NULL)`,
      )
      .run(
        draft.id,
        draft.parentPacketId,
        draft.projectId,
        draft.sourceClientId,
        draft.credentialId,
        draft.text,
        draft.createdAt,
      );
    return draft;
  }

  listReplyDrafts(projectId: string): ReplyDraft[] {
    this.getProject(projectId);
    return many(
      this.database
        .prepare('SELECT * FROM reply_drafts WHERE project_id = ? ORDER BY created_at, id')
        .all(projectId),
    ).map((row) => draftFrom(row));
  }

  /**
   * Turn a draft into an immutable child packet after the person reviews it.
   * The child is not granted to any destination. Nothing is submitted.
   */
  approveReplyDraft(draftId: string, options: { acknowledgeFindings?: boolean }): StoredPacket {
    const draft = this.replyDraft(draftId);
    if (draft.status === 'approved' && draft.packetId) return this.getPacket(draft.packetId);
    if (draft.status !== 'draft') {
      throw new ContextBridgeError('INVALID_STATE', 'Only a draft can be approved.');
    }
    const findings = scanForSecrets(draft.text);
    if (findings.length > 0 && options.acknowledgeFindings !== true) {
      const counts = findingCounts(findings);
      throw new ContextBridgeError(
        'PRIVACY_REVIEW_REQUIRED',
        `Scanner findings require explicit acknowledgement (${counts}). ${SCANNER_LIMITATION}`,
      );
    }
    const packet = this.createPacket({
      projectId: draft.projectId,
      parentPacketId: draft.parentPacketId,
      branchLabel: 'reply-draft',
      sourceClient: draft.sourceClientId,
      sourceRef: `reply-draft:${draft.id}`,
      title: `Reply draft ${draft.id}`,
      messages: [{ role: 'assistant', text: draft.text }],
    });
    const reviewedAt = nowIso();
    this.database
      .prepare(
        `UPDATE reply_drafts SET status = 'approved', packet_id = ?, reviewed_at = ?
         WHERE id = ? AND status = 'draft'`,
      )
      .run(packet.id, reviewedAt, draft.id);
    return packet;
  }

  rejectReplyDraft(draftId: string): ReplyDraft {
    const draft = this.replyDraft(draftId);
    if (draft.status === 'rejected') return draft;
    if (draft.status !== 'draft') {
      throw new ContextBridgeError('INVALID_STATE', 'Only a draft can be rejected.');
    }
    const reviewedAt = nowIso();
    this.database
      .prepare(
        `UPDATE reply_drafts SET status = 'rejected', reviewed_at = ? WHERE id = ? AND status = 'draft'`,
      )
      .run(reviewedAt, draftId);
    return this.replyDraft(draftId);
  }

  exportPacketFile(input: {
    packetId: string;
    root: string;
    relativePath: string;
    acceptGitRisk?: boolean;
  }): { jsonPath: string; markdownPath: string; sha256: string } {
    const packet = this.getPacket(input.packetId);
    const root = resolveProjectRoot(input.root);
    const git = gitignoreStatus(root);
    if (git.git && !git.ignored && input.acceptGitRisk !== true) {
      throw new ContextBridgeError(
        'GITIGNORE_REQUIRED',
        'Refusing to write into a Git checkout that does not ignore .contextbridge/.',
      );
    }
    const sealed = sealOrThrow(packet.body);
    const jsonPath = confine(root, input.relativePath);
    const markdownRelative = input.relativePath.endsWith('.json')
      ? `${input.relativePath.slice(0, -'.json'.length)}.md`
      : `${input.relativePath}.md`;
    const markdownPath = confine(root, markdownRelative);
    atomicCreateExclusive(jsonPath, Buffer.from(sealed.envelopeCanonical, 'utf8'));
    try {
      atomicCreateExclusive(
        markdownPath,
        Buffer.from(renderPacketMarkdown(packet.body, packet.sha256), 'utf8'),
      );
    } catch (error) {
      unlinkQuiet(jsonPath);
      throw error;
    }
    const readBack = readNamedFile(jsonPath);
    const checked = verifyEnvelopeBytes(readBack);
    if (checked.sha256 !== packet.sha256) {
      throw new ContextBridgeError(
        'HASH_MISMATCH',
        'Manual export hash does not match the stored packet.',
      );
    }
    return { jsonPath, markdownPath, sha256: packet.sha256 };
  }

  cancelTransfer(transferId: string): TransferRecord {
    const transfer = this.getTransfer(transferId);
    if (transfer.state !== 'prepared' && transfer.state !== 'confirmed') {
      throw new ContextBridgeError('INVALID_STATE', 'This transfer can no longer be cancelled.');
    }
    withTransaction(this.database, () => {
      this.database
        .prepare(
          `UPDATE transfers SET state = 'cancelled' WHERE id = ? AND state IN ('prepared', 'confirmed')`,
        )
        .run(transferId);
    });
    return this.getTransfer(transferId);
  }

  markSubmitted(transferId: string): ReceiptRecord {
    const transfer = this.getTransfer(transferId);
    if (transfer.state !== 'file_written') {
      throw new ContextBridgeError(
        'INVALID_STATE',
        'Mark submitted only after a verified file write.',
      );
    }
    if (this.hasReceipt(transferId, 'user_marked_submitted', 'pass')) {
      throw new ContextBridgeError('ALREADY_MARKED', 'This transfer was already marked submitted.');
    }
    let receiptId = '';
    withTransaction(this.database, () => {
      receiptId = this.addReceipt(
        transferId,
        'user_marked_submitted',
        'pass',
        RECEIPT_MEANINGS.user_marked_submitted.pass +
          ' ' +
          RECEIPT_MEANINGS.user_marked_submitted.not,
      );
    });
    const current = this.getTransfer(transferId);
    if (current.state !== 'file_written') {
      throw new ContextBridgeError(
        'STORE_INTEGRITY',
        'Marking submitted changed the transfer state.',
      );
    }
    return this.getReceipt(receiptId);
  }

  /**
   * Record a composer observation from the draft, the inserted string, and the
   * composer text afterwards. The caller does not choose `verified`. A
   * sentinel-only match is a partial receipt. This does not press Send and
   * does not change the transfer state.
   */
  recordComposerObservation(input: {
    transferId: string;
    sessionRef: string;
    tabUrl: string;
    override: boolean;
    draftBefore: string;
    insertedText: string;
    composerAfter: string;
  }): ReceiptRecord[] {
    const before = this.getTransfer(input.transferId);
    const decision = assessComposerTarget(input.sessionRef, input.tabUrl, input.override);
    const assessment = assessInsertion(input.draftBefore, input.insertedText, input.composerAfter);
    const ids: string[] = [];
    withTransaction(this.database, () => {
      if (!decision.ok) {
        ids.push(
          this.addReceipt(
            input.transferId,
            'composer_insertion_attempted',
            'fail',
            `reason=${decision.reason}. No insertion was performed. ${RECEIPT_MEANINGS.composer_insertion_attempted.not}`,
          ),
        );
        return;
      }
      if (decision.overrideUsed) {
        ids.push(
          this.addReceipt(
            input.transferId,
            'destination_override',
            'pass',
            `tab=${input.tabUrl}. ${RECEIPT_MEANINGS.destination_override.not}`,
          ),
        );
      }
      ids.push(
        this.addReceipt(
          input.transferId,
          'composer_insertion_attempted',
          'pass',
          RECEIPT_MEANINGS.composer_insertion_attempted.pass +
            ' ' +
            RECEIPT_MEANINGS.composer_insertion_attempted.not,
        ),
      );
      const summary = `draft=${assessment.draftPreserved ? 'preserved' : 'lost'} full=${assessment.fullTextPresent ? 'yes' : 'no'} position=${assessment.insertionPosition} conversation=${decision.overrideUsed ? 'override' : 'match'}`;
      if (assessment.classification === 'verified' && !decision.overrideUsed) {
        ids.push(
          this.addReceipt(
            input.transferId,
            'composer_text_verified',
            'pass',
            `${summary}. ${RECEIPT_MEANINGS.composer_text_verified.pass} ${RECEIPT_MEANINGS.composer_text_verified.not}`,
          ),
        );
      } else if (assessment.classification === 'verified' && decision.overrideUsed) {
        ids.push(
          this.addReceipt(
            input.transferId,
            'composer_partially_verified',
            'pass',
            `${summary}. Full text matched after an explicit conversation override. ${RECEIPT_MEANINGS.composer_partially_verified.not}`,
          ),
        );
      } else if (assessment.classification === 'partial') {
        ids.push(
          this.addReceipt(
            input.transferId,
            'composer_partially_verified',
            'pass',
            `${summary}. ${RECEIPT_MEANINGS.composer_partially_verified.pass} ${RECEIPT_MEANINGS.composer_partially_verified.not}`,
          ),
        );
      } else {
        ids.push(
          this.addReceipt(
            input.transferId,
            'composer_text_verified',
            'fail',
            `${summary}. The composer did not contain the inserted text. Paste manually. This is not a failed model response.`,
          ),
        );
      }
    });
    const after = this.getTransfer(input.transferId);
    if (after.state !== before.state) {
      throw new ContextBridgeError(
        'STORE_INTEGRITY',
        'A composer receipt changed the transfer state.',
      );
    }
    return ids.map((id) => this.getReceipt(id));
  }

  history(projectId: string): History {
    return {
      packets: this.listPackets(projectId),
      revisions: many(
        this.database
          .prepare(
            `SELECT revisions.* FROM revisions
             JOIN packets ON packets.id = revisions.to_packet_id
             WHERE packets.project_id = ?
             ORDER BY revisions.rowid`,
          )
          .all(projectId),
      ).map(revisionFrom),
      transfers: many(
        this.database
          .prepare(
            `SELECT transfers.* FROM transfers
             JOIN packets ON packets.id = transfers.packet_id
             WHERE packets.project_id = ?
             ORDER BY transfers.created_at, transfers.id`,
          )
          .all(projectId),
      ).map(transferFrom),
      receipts: many(
        this.database
          .prepare(
            `SELECT receipts.* FROM receipts
             JOIN transfers ON transfers.id = receipts.transfer_id
             JOIN packets ON packets.id = transfers.packet_id
             WHERE packets.project_id = ?
             ORDER BY receipts.created_at, receipts.id`,
          )
          .all(projectId),
      ).map(receiptFrom),
    };
  }

  readAttachment(sha256: string): Buffer {
    const file = path.join(this.storageRoot, 'attachments', sha256);
    let stat;
    try {
      stat = lstatSync(file);
    } catch {
      throw new ContextBridgeError(
        'ATTACHMENT_MISSING',
        'Attachment bytes are not in the local store.',
      );
    }
    if (stat.isSymbolicLink() || !stat.isFile()) {
      throw new ContextBridgeError(
        'ATTACHMENT_INTEGRITY',
        'Attachment storage is not a regular file.',
      );
    }
    const actual = fileDigest(file);
    if (actual !== sha256) {
      throw new ContextBridgeError(
        'ATTACHMENT_INTEGRITY',
        'Attachment bytes do not match the stored hash.',
      );
    }
    return readNamedFile(file, MAX_ATTACHMENT_BYTES);
  }

  getTransfer(id: string): TransferRecord {
    const row = one(this.database.prepare('SELECT * FROM transfers WHERE id = ?').get(id));
    if (!row) throw new ContextBridgeError('TRANSFER_MISSING', 'Transfer was not found.');
    return transferFrom(row);
  }

  private findReadGrant(packetId: string, clientId: string): TransferRecord | undefined {
    const row = one(
      this.database
        .prepare(
          `SELECT * FROM transfers
           WHERE packet_id = ? AND destination_client_id = ? AND kind = 'export'
             AND state IN ('confirmed', 'file_written')
           ORDER BY created_at, id
           LIMIT 1`,
        )
        .get(packetId, clientId),
    );
    return row ? transferFrom(row) : undefined;
  }

  private mcpCredential(id: string): McpPrincipal {
    const row = one(this.database.prepare('SELECT * FROM mcp_credentials WHERE id = ?').get(id));
    if (!row) throw new ContextBridgeError('CREDENTIAL_MISSING', 'MCP credential was not found.');
    return this.principalFrom(row);
  }

  private principalFrom(row: SqlRow): McpPrincipal {
    const id = text(row, 'id');
    const client = clientById(text(row, 'client_id'));
    if (!client) throw new ContextBridgeError('DB_ROW', 'MCP credential names an unknown client.');
    const projectIds = many(
      this.database
        .prepare(
          'SELECT project_id FROM mcp_credential_projects WHERE credential_id = ? ORDER BY project_id',
        )
        .all(id),
    ).map((link) => text(link, 'project_id'));
    return {
      id,
      clientId: client.id,
      label: text(row, 'label'),
      projectIds,
      createdAt: text(row, 'created_at'),
      revokedAt: textOrNull(row, 'revoked_at'),
    };
  }

  private scopedProjectIds(principal: McpPrincipal, projectId: string | undefined): string[] {
    if (projectId === undefined) return [...principal.projectIds];
    if (!principal.projectIds.includes(projectId)) {
      throw new ContextBridgeError(
        'PROJECT_SCOPE',
        'This project is outside this client credential.',
      );
    }
    return [projectId];
  }

  private packetsGrantedTo(clientId: string, projectIds: readonly string[]): StoredPacket[] {
    const marks = projectIds.map(() => '?').join(', ');
    return many(
      this.database
        .prepare(
          `SELECT DISTINCT packets.* FROM packets
           JOIN transfers ON transfers.packet_id = packets.id
           WHERE transfers.destination_client_id = ?
             AND transfers.kind = 'export'
             AND transfers.state IN ('confirmed', 'file_written')
             AND packets.project_id IN (${marks})
           ORDER BY packets.created_at, packets.id`,
        )
        .all(clientId, ...projectIds),
    ).map(packetFrom);
  }

  private replyDraft(id: string): ReplyDraft {
    const row = one(this.database.prepare('SELECT * FROM reply_drafts WHERE id = ?').get(id));
    if (!row) throw new ContextBridgeError('DRAFT_MISSING', 'Reply draft was not found.');
    return draftFrom(row);
  }

  private getReceipt(id: string): ReceiptRecord {
    const row = one(this.database.prepare('SELECT * FROM receipts WHERE id = ?').get(id));
    if (!row) throw new ContextBridgeError('RECEIPT_MISSING', 'Receipt was not found.');
    return receiptFrom(row);
  }

  private childCount(packetId: string): number {
    const row = one(
      this.database
        .prepare('SELECT COUNT(*) AS n FROM revisions WHERE from_packet_id = ?')
        .get(packetId),
    );
    return row ? integer(row, 'n') : 0;
  }

  private hasReceipt(transferId: string, check: ReceiptCheck, result: ReceiptResult): boolean {
    const row = one(
      this.database
        .prepare(
          'SELECT id FROM receipts WHERE transfer_id = ? AND check_name = ? AND result = ? LIMIT 1',
        )
        .get(transferId, check, result),
    );
    return row !== undefined;
  }

  private failTransfer(transferId: string, detail: string): void {
    withTransaction(this.database, () => {
      this.addReceipt(transferId, 'transfer_failed', 'fail', detail.slice(0, 400));
      this.database
        .prepare(`UPDATE transfers SET state = 'failed' WHERE id = ? AND state = 'confirmed'`)
        .run(transferId);
    });
  }

  private recordVerificationFailure(transferId: string, jsonPath: string, detail: string): void {
    withTransaction(this.database, () => {
      this.addReceipt(
        transferId,
        'file_written',
        'pass',
        `${jsonPath}. ${RECEIPT_MEANINGS.file_written.not}`,
      );
      this.addReceipt(transferId, 'file_integrity_verified', 'fail', detail.slice(0, 400));
      this.addReceipt(
        transferId,
        'transfer_failed',
        'fail',
        'File integrity verification failed. This does not mean a model rejected the work.',
      );
      this.database
        .prepare(
          `UPDATE transfers SET state = 'failed', exchange_path = ? WHERE id = ? AND state = 'confirmed'`,
        )
        .run(jsonPath, transferId);
    });
  }

  private findingsFor(packet: StoredPacket): LocatedFinding[] {
    const located: LocatedFinding[] = [];
    for (const message of packet.body.messages) {
      for (const finding of scanForSecrets(message.text)) {
        located.push({
          ...finding,
          id: `${message.id}:${finding.id}`,
          messageId: message.id,
          artifactId: null,
        });
      }
    }
    for (const artifact of packet.body.artifacts) {
      if (!TEXT_MEDIA.has(artifact.media_type) && !artifact.media_type.startsWith('text/'))
        continue;
      let bytes: Buffer;
      try {
        bytes = this.readAttachment(artifact.sha256);
      } catch (error) {
        if (error instanceof ContextBridgeError && error.code === 'ATTACHMENT_MISSING') continue;
        throw error;
      }
      if (bytes.includes(0)) continue;
      const textBody = bytes.toString('utf8');
      for (const finding of scanForSecrets(textBody)) {
        located.push({
          ...finding,
          id: `${artifact.id}:${finding.id}`,
          messageId: null,
          artifactId: artifact.id,
        });
      }
    }
    return located;
  }

  private collectArtifacts(
    project: Project,
    artifacts: { relativePath: string }[],
  ): PacketArtifact[] {
    if (artifacts.length === 0) return [];
    if (!project.rootPath) {
      throw new ContextBridgeError(
        'PROJECT_ROOT_REQUIRED',
        'Bind a project root before attaching files.',
      );
    }
    return artifacts.map((artifact) => {
      const absolute = confine(project.rootPath as string, artifact.relativePath);
      const bytes = readNamedFile(absolute, MAX_ATTACHMENT_BYTES);
      const sha256 = digest(bytes);
      this.storeAttachment(sha256, bytes);
      return {
        id: randomUUID(),
        relative_path: artifact.relativePath,
        sha256,
        media_type: mediaTypeFor(artifact.relativePath),
        byte_length: bytes.length,
      };
    });
  }

  private storeAttachment(sha256: string, bytes: Buffer): void {
    const dest = path.join(this.storageRoot, 'attachments', sha256);
    try {
      lstatSync(dest);
    } catch {
      atomicCreateExclusive(dest, bytes);
    }
    if (fileDigest(dest) !== sha256) {
      throw new ContextBridgeError(
        'ATTACHMENT_INTEGRITY',
        'Attachment bytes do not match the hash just computed.',
      );
    }
  }

  private sessionId(
    projectId: string,
    clientId: string,
    externalRef: string,
    title: string,
    createdAt: string,
  ): string {
    const existing = one(
      this.database
        .prepare(
          'SELECT id FROM sessions WHERE project_id = ? AND client_id = ? AND external_ref = ?',
        )
        .get(projectId, clientId, externalRef),
    );
    if (existing) return text(existing, 'id');
    const id = randomUUID();
    this.database
      .prepare(
        'INSERT INTO sessions (id, project_id, client_id, external_ref, title, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .run(id, projectId, clientId, externalRef, title.slice(0, 200), createdAt);
    return id;
  }

  private insertPacket(
    projectId: string,
    sealed: ReturnType<typeof sealPacket>,
    sessionId: string,
    branchLabel: string,
    viaTransferId: string | null = null,
  ): string {
    this.database
      .prepare(
        `INSERT INTO packets (
          id, project_id, parent_packet_id, created_at, media_type, canonical_sha256, body
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        sealed.body.id,
        projectId,
        sealed.body.parent_id,
        sealed.body.created_at,
        PACKET_MEDIA_TYPE,
        sealed.sha256,
        sealed.canonical,
      );
    const insertMessage = this.database.prepare(
      `INSERT INTO messages (id, session_id, role, text, ordinal, source_message_id, captured_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const message of sealed.body.messages) {
      insertMessage.run(
        message.id,
        sessionId,
        message.role,
        message.text,
        message.ordinal,
        message.source_message_id,
        message.captured_at,
      );
    }
    const insertArtifact = this.database.prepare(
      `INSERT INTO artifacts (id, packet_id, relative_path, sha256, media_type, byte_length)
       VALUES (?, ?, ?, ?, ?, ?)`,
    );
    for (const artifact of sealed.body.artifacts) {
      insertArtifact.run(
        artifact.id,
        sealed.body.id,
        artifact.relative_path,
        artifact.sha256,
        artifact.media_type,
        artifact.byte_length,
      );
    }
    const revisionId = randomUUID();
    this.database
      .prepare(
        `INSERT INTO revisions (id, from_packet_id, to_packet_id, branch_label, via_transfer_id)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .run(revisionId, sealed.body.parent_id, sealed.body.id, branchLabel, viaTransferId);
    return revisionId;
  }

  private addReceipt(
    transferId: string,
    check: ReceiptCheck,
    result: ReceiptResult,
    detail: string,
  ): string {
    if (detail.length > 500) {
      throw new ContextBridgeError('RECEIPT_DETAIL', 'Receipt detail is too long.');
    }
    const id = randomUUID();
    this.database
      .prepare(
        'INSERT INTO receipts (id, transfer_id, check_name, result, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .run(id, transferId, check, result, detail, nowIso());
    return id;
  }

  private beginExportOperation(input: {
    transferId: string;
    destinationRoot: string;
    jsonRelative: string;
    markdownRelative: string;
    expectedSha256: string;
  }): OperationRecord {
    const existing = one(
      this.database
        .prepare('SELECT * FROM operations WHERE transfer_id = ? AND kind = ?')
        .get(input.transferId, 'export'),
    );
    if (existing) return operationFrom(existing);
    const now = nowIso();
    const id = randomUUID();
    withTransaction(this.database, () => {
      this.database
        .prepare(
          `INSERT INTO operations (
            id, transfer_id, kind, state, destination_root, json_relative, markdown_relative,
            expected_sha256, detail, created_at, updated_at
          ) VALUES (?, ?, 'export', 'writing', ?, ?, ?, ?, '', ?, ?)`,
        )
        .run(
          id,
          input.transferId,
          input.destinationRoot,
          input.jsonRelative,
          input.markdownRelative,
          input.expectedSha256,
          now,
          now,
        );
    });
    return this.getOperation(id);
  }

  private markOperation(id: string, state: OperationState, detail: string): void {
    withTransaction(this.database, () => {
      this.database
        .prepare('UPDATE operations SET state = ?, detail = ?, updated_at = ? WHERE id = ?')
        .run(state, detail.slice(0, 400), nowIso(), id);
    });
  }

  private persistExportReceipts(transferId: string, jsonPath: string, jsonRelative: string): void {
    withTransaction(this.database, () => {
      if (!this.hasReceipt(transferId, 'path_confined', 'pass')) {
        this.addReceipt(
          transferId,
          'path_confined',
          'pass',
          `${jsonRelative}. ${RECEIPT_MEANINGS.path_confined.not}`,
        );
      }
      if (!this.hasReceipt(transferId, 'file_written', 'pass')) {
        this.addReceipt(
          transferId,
          'file_written',
          'pass',
          `${jsonRelative}. ${RECEIPT_MEANINGS.file_written.not}`,
        );
      }
      if (!this.hasReceipt(transferId, 'file_integrity_verified', 'pass')) {
        this.addReceipt(
          transferId,
          'file_integrity_verified',
          'pass',
          `${RECEIPT_MEANINGS.file_integrity_verified.pass} ${RECEIPT_MEANINGS.file_integrity_verified.not}`,
        );
      }
      this.database
        .prepare(
          `UPDATE transfers SET state = 'file_written', exchange_path = ? WHERE id = ? AND state = 'confirmed'`,
        )
        .run(jsonPath, transferId);
      this.database
        .prepare(
          `UPDATE operations SET state = 'receipts_recorded', detail = ?, updated_at = ?
           WHERE transfer_id = ? AND kind = 'export' AND state IN ('writing', 'files_present', 'interrupted')`,
        )
        .run('Receipts recorded for the verified export.', nowIso(), transferId);
    });
  }

  private regularFileExists(filePath: string): boolean {
    try {
      const stat = lstatSync(filePath);
      return stat.isFile() && !stat.isSymbolicLink();
    } catch {
      return false;
    }
  }

  private otherOperationOwns(operation: OperationRecord): boolean {
    const row = one(
      this.database
        .prepare(
          `SELECT id FROM operations
           WHERE destination_root = ? AND json_relative = ? AND id != ?
             AND state IN ('files_present', 'receipts_recorded', 'manifest_recorded')
           LIMIT 1`,
        )
        .get(operation.destinationRoot, operation.jsonRelative, operation.id),
    );
    return row !== undefined;
  }

  private reconcileOperation(operation: OperationRecord): RecoveryItem {
    const transfer = this.getTransfer(operation.transferId);
    const base = {
      operationId: operation.id,
      transferId: operation.transferId,
      previousState: operation.state,
    };
    if (transfer.state === 'failed' || transfer.state === 'cancelled') {
      return {
        ...base,
        state: operation.state,
        action: 'already_failed',
        detail: `Transfer is ${transfer.state}. Recovery did not change the exchange file.`,
      };
    }
    if (operation.state === 'manifest_recorded') {
      const mismatch = this.exportHashProblem(operation);
      if (mismatch) {
        return { ...base, state: operation.state, action: 'hash_mismatch', detail: mismatch };
      }
      return {
        ...base,
        state: operation.state,
        action: 'already_settled',
        detail: 'Export files, receipts, and manifest already agree.',
      };
    }
    if (operation.state === 'mismatch') {
      return {
        ...base,
        state: operation.state,
        action: 'hash_mismatch',
        detail: operation.detail || 'A previous verification failed. The file was not replaced.',
      };
    }
    const problem = this.exportHashProblem(operation);
    if (problem) {
      if (problem.startsWith('missing')) {
        if (operation.state !== 'interrupted') {
          this.markOperation(operation.id, 'interrupted', problem);
        }
        return {
          ...base,
          state: 'interrupted',
          action: 'interrupted',
          detail: problem,
        };
      }
      this.markOperation(operation.id, 'mismatch', problem);
      if (transfer.state === 'confirmed') {
        this.recordVerificationFailure(
          operation.transferId,
          confine(operation.destinationRoot, operation.jsonRelative),
          problem,
        );
      }
      return { ...base, state: 'mismatch', action: 'hash_mismatch', detail: problem };
    }
    const jsonPath = confine(operation.destinationRoot, operation.jsonRelative);
    if (
      operation.state === 'writing' ||
      operation.state === 'files_present' ||
      operation.state === 'interrupted'
    ) {
      this.persistExportReceipts(operation.transferId, jsonPath, operation.jsonRelative);
    }
    try {
      this.writeManifest(operation.destinationRoot, {
        packet_id: transfer.packetId,
        transfer_id: operation.transferId,
        destination_client_id: packetDestination(transfer.destinationClientId),
        json_path: operation.jsonRelative,
        markdown_path: operation.markdownRelative,
        canonical_sha256: operation.expectedSha256,
        written_at: nowIso(),
      });
    } catch (error) {
      return {
        ...base,
        state: operation.state,
        action: 'manifest_inconsistent',
        detail: errorMessage(error),
      };
    }
    this.markOperation(operation.id, 'manifest_recorded', 'Reconciled from the exchange files.');
    const action =
      operation.state === 'receipts_recorded' ? 'repaired_manifest' : 'completed_receipts';
    return {
      ...base,
      state: 'manifest_recorded',
      action,
      detail:
        action === 'repaired_manifest'
          ? 'Receipts were already stored. The manifest entry was written.'
          : 'Files matched the stored packet. Receipts and the manifest were completed.',
    };
  }

  /** `missing...` means the file is absent. Any other string is a hash or read problem. */
  private exportHashProblem(operation: OperationRecord): string | null {
    let jsonPath: string;
    try {
      jsonPath = confine(operation.destinationRoot, operation.jsonRelative);
    } catch (error) {
      return errorMessage(error);
    }
    if (!this.regularFileExists(jsonPath)) return `missing json ${operation.jsonRelative}`;
    try {
      const checked = verifyEnvelopeBytes(readNamedFile(jsonPath));
      if (checked.sha256 !== operation.expectedSha256) {
        return 'Exported body hash does not match the stored packet.';
      }
    } catch (error) {
      return errorMessage(error);
    }
    return null;
  }

  private getOperation(id: string): OperationRecord {
    const row = one(this.database.prepare('SELECT * FROM operations WHERE id = ?').get(id));
    if (!row) throw new ContextBridgeError('OPERATION_MISSING', 'Export operation was not found.');
    return operationFrom(row);
  }

  private writeManifest(
    root: string,
    entry: {
      packet_id: string;
      transfer_id: string;
      destination_client_id: ClientId;
      json_path: string;
      markdown_path: string;
      canonical_sha256: string;
      written_at: string;
    },
  ): void {
    const manifestPath = confine(root, '.contextbridge/manifest.json');
    let current = emptyManifest();
    try {
      const bytes = readNamedFile(manifestPath);
      current = manifestSchema.parse(JSON.parse(bytes.toString('utf8')));
    } catch (error) {
      if (!(error instanceof ContextBridgeError) || error.code !== 'FILE_MISSING') throw error;
    }
    const next = {
      schema: current.schema,
      exports: [...current.exports.filter((item) => item.transfer_id !== entry.transfer_id), entry],
    };
    atomicReplace(manifestPath, Buffer.from(canonicalize(next), 'utf8'));
  }
}

function seedClients(database: DatabaseSync): void {
  const insert = database.prepare(
    `INSERT OR IGNORE INTO clients (
      id, kind, capture_page, insert_composer, read_packet_file, write_reply_file, adapter_shipped
    ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
  );
  for (const client of CLIENTS) {
    insert.run(
      client.id,
      client.kind,
      client.capture_page ? 1 : 0,
      client.insert_composer ? 1 : 0,
      client.read_packet_file ? 1 : 0,
      client.write_reply_file ? 1 : 0,
      client.adapter_shipped ? 1 : 0,
    );
  }
}

function ensureSettings(root: string): void {
  const file = path.join(root, 'config', 'settings.json');
  try {
    lstatSync(file);
  } catch {
    atomicCreateExclusive(
      file,
      Buffer.from(
        canonicalize({
          schema: 'contextbridge.config/1',
          created_at: nowIso(),
          note: 'Local configuration only. No account credentials and no telemetry.',
        }),
        'utf8',
      ),
    );
  }
}

function projectFrom(row: SqlRow): Project {
  return {
    id: text(row, 'id'),
    name: text(row, 'name'),
    createdAt: text(row, 'created_at'),
    rootPath: textOrNull(row, 'root_path'),
    archivedAt: textOrNull(row, 'archived_at'),
  };
}

function packetFrom(row: SqlRow): StoredPacket {
  const canonical = text(row, 'body');
  const sha256 = text(row, 'canonical_sha256');
  if (digest(canonical) !== sha256) {
    throw new ContextBridgeError('STORE_INTEGRITY', 'Stored packet hash does not match its body.');
  }
  let body: PacketBody;
  try {
    body = packetBodySchema.parse(JSON.parse(canonical));
  } catch (error) {
    unwrapSchema(error);
  }
  return {
    id: text(row, 'id'),
    projectId: text(row, 'project_id'),
    parentPacketId: textOrNull(row, 'parent_packet_id'),
    createdAt: text(row, 'created_at'),
    mediaType: text(row, 'media_type'),
    sha256,
    canonical,
    body,
  };
}

function operationFrom(row: SqlRow): OperationRecord {
  const state = text(row, 'state');
  if (
    state !== 'writing' &&
    state !== 'files_present' &&
    state !== 'receipts_recorded' &&
    state !== 'manifest_recorded' &&
    state !== 'mismatch' &&
    state !== 'interrupted'
  ) {
    throw new ContextBridgeError('DB_ROW', 'Unexpected operation state.');
  }
  const kind = text(row, 'kind');
  if (kind !== 'export') throw new ContextBridgeError('DB_ROW', 'Unexpected operation kind.');
  return {
    id: text(row, 'id'),
    transferId: text(row, 'transfer_id'),
    kind,
    state,
    destinationRoot: text(row, 'destination_root'),
    jsonRelative: text(row, 'json_relative'),
    markdownRelative: text(row, 'markdown_relative'),
    expectedSha256: text(row, 'expected_sha256'),
    detail: text(row, 'detail'),
    createdAt: text(row, 'created_at'),
    updatedAt: text(row, 'updated_at'),
  };
}

function transferFrom(row: SqlRow): TransferRecord {
  return {
    id: text(row, 'id'),
    packetId: text(row, 'packet_id'),
    destinationClientId: text(row, 'destination_client_id'),
    destinationSessionId: textOrNull(row, 'destination_session_id'),
    destinationRoot: textOrNull(row, 'destination_root'),
    state: text(row, 'state'),
    kind: text(row, 'kind'),
    exchangePath: textOrNull(row, 'exchange_path'),
    createdAt: text(row, 'created_at'),
    confirmedAt: textOrNull(row, 'confirmed_at'),
  };
}

function receiptFrom(row: SqlRow): ReceiptRecord {
  return {
    id: text(row, 'id'),
    transferId: text(row, 'transfer_id'),
    check: text(row, 'check_name'),
    result: text(row, 'result'),
    detail: text(row, 'detail'),
    createdAt: text(row, 'created_at'),
  };
}

function revisionFrom(row: SqlRow): RevisionRecord {
  return {
    id: text(row, 'id'),
    fromPacketId: textOrNull(row, 'from_packet_id'),
    toPacketId: text(row, 'to_packet_id'),
    branchLabel: text(row, 'branch_label'),
    viaTransferId: textOrNull(row, 'via_transfer_id'),
  };
}

function draftFrom(row: SqlRow): ReplyDraft {
  const status = text(row, 'status');
  if (status !== 'draft' && status !== 'approved' && status !== 'rejected') {
    throw new ContextBridgeError('DB_ROW', 'Unexpected reply draft status.');
  }
  const client = clientById(text(row, 'source_client_id'));
  if (!client) throw new ContextBridgeError('DB_ROW', 'Reply draft names an unknown client.');
  return {
    id: text(row, 'id'),
    parentPacketId: text(row, 'parent_packet_id'),
    projectId: text(row, 'project_id'),
    sourceClientId: client.id,
    credentialId: text(row, 'credential_id'),
    text: text(row, 'body'),
    status,
    packetId: textOrNull(row, 'packet_id'),
    createdAt: text(row, 'created_at'),
    reviewedAt: textOrNull(row, 'reviewed_at'),
  };
}

function findingCounts(findings: readonly RedactionFinding[]): string {
  const counts = new Map<string, number>();
  for (const finding of findings)
    counts.set(finding.category, (counts.get(finding.category) ?? 0) + 1);
  return [...counts.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([category, count]) => `${category}=${count}`)
    .join(',');
}

function countCategories(findings: readonly LocatedFinding[]): string {
  const counts = new Map<string, number>();
  for (const finding of findings)
    counts.set(finding.category, (counts.get(finding.category) ?? 0) + 1);
  return [...counts.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([category, count]) => `${category}=${count}`)
    .join(',');
}

function packetDestination(id: string): ClientId {
  if (!clientById(id) || !supportsFileExport(id)) {
    throw new ContextBridgeError(
      'CLIENT_UNAVAILABLE',
      'Destination cannot be recorded in the manifest.',
    );
  }
  return id as ClientId;
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return 'Transfer failed.';
}

function unlinkQuiet(file: string): void {
  try {
    unlinkSync(file);
  } catch {
    // The exclusive create may not have published the name.
  }
}
