import { randomUUID } from 'node:crypto';

import { MAX_PACKET_BYTES, clientById, type ClientId } from '@contextbridge/protocol';

import { digest } from './digest.js';
import { many, one, text, textOrNull, type SqlRow } from './db.js';
import { ContextBridgeError } from './errors.js';
import { approveMessage, captureMessage, getContextSession } from './memory.js';
import { type ContextStore, type McpPrincipal } from './store.js';

export type HandoffStatus = 'saved' | 'copied' | 'inserted' | 'retrieved' | 'submitted';
export type HandoffMechanism = 'accessibility' | 'deeplink' | 'clipboard' | 'mcp' | 'none';

export type HandoffResultStatus = 'none' | 'draft' | 'approved';
export type HandoffLifecycle =
  | 'created'
  | 'delivered'
  | 'awaiting_execution'
  | 'result_captured'
  | 'result_returned'
  | 'completed'
  | 'failed'
  | 'cancelled';
export type ConversationCheck = 'thread_id' | 'content_fallback';

export interface Handoff {
  id: string;
  taskId: string;
  projectId: string;
  sourceClient: ClientId;
  destinationClient: ClientId;
  conversationId: string | null;
  bindingId: string | null;
  text: string;
  contentSha256: string;
  status: HandoffStatus;
  deliveryMechanism: HandoffMechanism | null;
  resultText: string | null;
  resultSha256: string | null;
  resultStatus: HandoffResultStatus;
  resultMessageId: string | null;
  resultSourceClient: ClientId | null;
  lifecycle: HandoffLifecycle;
  conversationCheck: ConversationCheck | null;
  failureDetail: string | null;
  resultDeliveryStatus: HandoffStatus | null;
  resultDeliveryMechanism: HandoffMechanism | null;
  createdAt: string;
  updatedAt: string;
}

export interface HandoffReceipt {
  id: string;
  handoffId: string;
  clientId: ClientId;
  checkName: string;
  detail: string;
  createdAt: string;
}

const STATUSES: HandoffStatus[] = ['saved', 'copied', 'inserted', 'retrieved', 'submitted'];
const MECHANISMS: HandoffMechanism[] = ['accessibility', 'deeplink', 'clipboard', 'mcp', 'none'];
const LIFECYCLES: HandoffLifecycle[] = [
  'created',
  'delivered',
  'awaiting_execution',
  'result_captured',
  'result_returned',
  'completed',
  'failed',
  'cancelled',
];

export function createHandoff(
  store: ContextStore,
  input: {
    projectId: string;
    sourceClient: string;
    destinationClient: string;
    text: string;
    conversationId?: string | undefined;
    bindingId?: string | undefined;
    confirm: boolean;
  },
): Handoff {
  if (input.confirm !== true) {
    throw new ContextBridgeError('CONFIRMATION_REQUIRED', 'Saving a handoff requires confirm: true.');
  }
  requireOpenProject(store, input.projectId);
  const sourceClient = requireClient(input.sourceClient);
  const destinationClient = requireClient(input.destinationClient);
  if (sourceClient === destinationClient) {
    throw new ContextBridgeError('SCHEMA_INVALID', 'A handoff needs two different applications.');
  }
  if (input.text.length === 0) {
    throw new ContextBridgeError('PACKET_EMPTY', 'A handoff needs text.');
  }
  if (Buffer.byteLength(input.text, 'utf8') > MAX_PACKET_BYTES) {
    throw new ContextBridgeError('PAYLOAD_TOO_LARGE', 'The handoff exceeds the byte limit.');
  }
  if (sourceClient === 'chatgpt' && destinationClient === 'cursor') {
    const duplicate = pendingReturnHandoffs(store, input.projectId).find(
      (handoff) => handoff.contentSha256 === digest(input.text),
    );
    if (duplicate) {
      throw new ContextBridgeError(
        'INVALID_STATE',
        'That ChatGPT response is already waiting on a pending Cursor task.',
      );
    }
  }
  const id = randomUUID();
  const now = nowIso();
  store.database
    .prepare(
      `INSERT INTO handoffs (
        id, task_id, project_id, source_client, destination_client, conversation_id, binding_id, text,
        content_sha256, status, delivery_mechanism, result_status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'saved', NULL, 'none', ?, ?)`,
    )
    .run(
      id,
      id,
      input.projectId,
      sourceClient,
      destinationClient,
      input.conversationId ?? null,
      input.bindingId ?? null,
      input.text,
      digest(input.text),
      now,
      now,
    );
  addReceipt(store, id, sourceClient, 'handoff_saved', 'The selected text was stored. No application was started.');
  return getHandoff(store, id);
}

export function getHandoff(store: ContextStore, id: string): Handoff {
  const row = one(store.database.prepare('SELECT * FROM handoffs WHERE id = ?').get(id));
  if (!row) throw new ContextBridgeError('NOT_FOUND', 'Handoff was not found.');
  return handoffFromRow(row);
}

export function listHandoffs(store: ContextStore, projectId: string): Handoff[] {
  requireProject(store, projectId);
  return many(
    store.database
      .prepare('SELECT * FROM handoffs WHERE project_id = ? ORDER BY created_at DESC, rowid DESC')
      .all(projectId),
  ).map(handoffFromRow);
}

export function recordHandoffDelivery(
  store: ContextStore,
  input: { handoffId: string; status: string; mechanism: string },
): Handoff {
  const current = getHandoff(store, input.handoffId);
  const status = requireStatus(input.status);
  const mechanism = requireMechanism(input.mechanism);
  if (status === 'submitted') {
    throw new ContextBridgeError(
      'INVALID_STATE',
      'ContextBridge does not mark a handoff submitted. The person submits in the destination application.',
    );
  }
  if (status === 'retrieved' && mechanism !== 'mcp') {
    throw new ContextBridgeError('SCHEMA_INVALID', 'Retrieval is recorded only after an MCP tool call.');
  }
  if (status === 'saved') {
    throw new ContextBridgeError('INVALID_STATE', 'A delivery update cannot move a handoff back to saved.');
  }
  const now = nowIso();
  store.database
    .prepare('UPDATE handoffs SET status = ?, delivery_mechanism = ?, updated_at = ? WHERE id = ?')
    .run(status, mechanism, now, current.id);
  addReceipt(
    store,
    current.id,
    current.destinationClient,
    `handoff_${status}`,
    `Delivery recorded as ${status} via ${mechanism}. Copied is not inserted, inserted is not submitted, and retrieved is not submitted.`,
  );
  if (status === 'inserted') {
    setLifecycle(store, current.id, 'delivered', 'Composer insertion was independently verified.');
    if (current.destinationClient === 'cursor') {
      setLifecycle(store, current.id, 'awaiting_execution', 'The inserted Cursor task is waiting for an execution report.');
    }
  }
  return getHandoff(store, current.id);
}

export function recordConversationCheck(
  store: ContextStore,
  input: { handoffId: string; conversationId?: string | undefined; conversationCheck: string },
): Handoff {
  const handoff = getHandoff(store, input.handoffId);
  if (input.conversationCheck !== 'thread_id' && input.conversationCheck !== 'content_fallback') {
    throw new ContextBridgeError('SCHEMA_INVALID', 'A conversation check is thread_id or content_fallback.');
  }
  if (input.conversationCheck === 'thread_id' && !(input.conversationId ?? handoff.conversationId)) {
    throw new ContextBridgeError('SCHEMA_INVALID', 'A thread-id check needs a conversation id.');
  }
  store.database
    .prepare(
      `UPDATE handoffs
       SET conversation_id = COALESCE(?, conversation_id), conversation_check = ?, updated_at = ?
       WHERE id = ?`,
    )
    .run(input.conversationId ?? null, input.conversationCheck, nowIso(), handoff.id);
  addReceipt(
    store,
    handoff.id,
    handoff.sourceClient,
    `conversation_${input.conversationCheck}`,
    input.conversationCheck === 'thread_id'
      ? 'The conversation was checked with a supported identifier.'
      : 'The conversation was checked with a content fallback. That is not a conversation identifier.',
  );
  return getHandoff(store, handoff.id);
}

export function recordResultReturned(
  store: ContextStore,
  input: { handoffId: string; status: string; mechanism: string },
): Handoff {
  const current = getHandoff(store, input.handoffId);
  if (current.resultStatus === 'none' || !current.resultText) {
    throw new ContextBridgeError('INVALID_STATE', 'A result must be captured before it can be returned.');
  }
  const status = requireStatus(input.status);
  const mechanism = requireMechanism(input.mechanism);
  if (status === 'submitted') {
    throw new ContextBridgeError(
      'INVALID_STATE',
      'ContextBridge does not mark a handoff submitted. The person submits in the destination application.',
    );
  }
  store.database
    .prepare(
      `UPDATE handoffs
       SET result_delivery_status = ?, result_delivery_mechanism = ?, updated_at = ?
       WHERE id = ?`,
    )
    .run(status, mechanism, nowIso(), current.id);
  addReceipt(
    store,
    current.id,
    current.sourceClient,
    `handoff_result_${status}`,
    `Result delivery recorded as ${status} via ${mechanism}. Copied is not inserted, and inserted is not submitted.`,
  );
  if (status === 'inserted') {
    setLifecycle(store, current.id, 'result_returned', 'The execution report was inserted into the originating conversation.');
    setLifecycle(store, current.id, 'completed', 'The task result was returned. Send was not pressed.');
  }
  return getHandoff(store, current.id);
}

export function failHandoff(store: ContextStore, input: { handoffId: string; detail: string }): Handoff {
  const handoff = getHandoff(store, input.handoffId);
  if (handoff.lifecycle === 'completed' || handoff.lifecycle === 'cancelled') {
    throw new ContextBridgeError('INVALID_STATE', 'A completed or cancelled task is not marked failed.');
  }
  const detail = input.detail.trim() || 'The task failed.';
  store.database
    .prepare(`UPDATE handoffs SET lifecycle = 'failed', failure_detail = ?, updated_at = ? WHERE id = ?`)
    .run(detail.slice(0, 500), nowIso(), handoff.id);
  addReceipt(store, handoff.id, handoff.sourceClient, 'handoff_failed', detail.slice(0, 500));
  return getHandoff(store, handoff.id);
}

export function cancelHandoff(store: ContextStore, handoffId: string): Handoff {
  const handoff = getHandoff(store, handoffId);
  if (handoff.lifecycle === 'completed') {
    throw new ContextBridgeError('INVALID_STATE', 'A completed task is not cancelled.');
  }
  store.database
    .prepare(`UPDATE handoffs SET lifecycle = 'cancelled', updated_at = ? WHERE id = ?`)
    .run(nowIso(), handoff.id);
  addReceipt(store, handoff.id, handoff.sourceClient, 'handoff_cancelled', 'The person cancelled the task.');
  return getHandoff(store, handoff.id);
}

export function pendingReturnHandoffs(store: ContextStore, projectId: string): Handoff[] {
  return listHandoffs(store, projectId).filter(
    (handoff) =>
      handoff.sourceClient === 'chatgpt' &&
      handoff.destinationClient === 'cursor' &&
      (handoff.lifecycle === 'awaiting_execution' || handoff.lifecycle === 'result_captured'),
  );
}

export function listHandoffReceipts(store: ContextStore, handoffId: string): HandoffReceipt[] {
  getHandoff(store, handoffId);
  return many(
    store.database
      .prepare('SELECT * FROM handoff_receipts WHERE handoff_id = ? ORDER BY created_at ASC, id ASC')
      .all(handoffId),
  ).map(receiptFromRow);
}

export function listPendingHandoffsForClient(
  store: ContextStore,
  principal: McpPrincipal,
): Array<Omit<Handoff, 'text' | 'resultText'>> {
  const allowed = new Set(principal.projectIds);
  return many(
    store.database
      .prepare(
        `SELECT * FROM handoffs
         WHERE destination_client = ? AND status IN ('saved', 'copied', 'inserted')
         ORDER BY created_at DESC, rowid DESC`,
      )
      .all(principal.clientId),
  )
    .map(handoffFromRow)
    .filter((handoff) => allowed.has(handoff.projectId))
    .map(({ text: _text, resultText: _resultText, ...rest }) => rest);
}

export function handoffForClient(
  store: ContextStore,
  principal: McpPrincipal,
  input: { sessionId: string; handoffId: string },
): Handoff {
  const session = requireActiveSession(store, principal, input.sessionId);
  const handoff = getHandoff(store, input.handoffId);
  if (handoff.projectId !== session.projectId) {
    throw new ContextBridgeError('PROJECT_SCOPE', 'That handoff is not in this session project.');
  }
  if (handoff.destinationClient !== principal.clientId) {
    throw new ContextBridgeError('SESSION_CLIENT', 'That handoff was not sent to this application.');
  }
  if (handoff.status !== 'retrieved' && handoff.status !== 'submitted') {
    recordHandoffDelivery(store, { handoffId: handoff.id, status: 'retrieved', mechanism: 'mcp' });
  } else {
    addReceipt(store, handoff.id, principal.clientId, 'handoff_retrieved', 'The destination application retrieved the handoff again.');
  }
  return getHandoff(store, handoff.id);
}

export function saveHandoffResult(
  store: ContextStore,
  principal: McpPrincipal,
  input: { sessionId: string; handoffId: string; text: string },
): { id: string; status: 'draft'; handoffId: string } {
  const session = requireActiveSession(store, principal, input.sessionId);
  const handoff = getHandoff(store, input.handoffId);
  if (handoff.projectId !== session.projectId || handoff.destinationClient !== principal.clientId) {
    throw new ContextBridgeError('PROJECT_SCOPE', 'That handoff is not available to this session.');
  }
  if (input.text.length === 0) {
    throw new ContextBridgeError('PACKET_EMPTY', 'A task result needs text.');
  }
  const draft = captureMessage(store, {
    projectId: session.projectId,
    clientId: principal.clientId,
    role: 'assistant',
    text: input.text,
    captureMethod: 'mcp_draft',
    confirm: false,
  });
  store.database
    .prepare(
      `UPDATE handoffs
       SET result_text = ?, result_sha256 = ?, result_status = 'draft', result_message_id = ?,
           result_source_client = ?, updated_at = ?
       WHERE id = ?`,
    )
    .run(input.text, digest(input.text), draft.id, principal.clientId, nowIso(), handoff.id);
  addReceipt(store, handoff.id, principal.clientId, 'handoff_result_saved', 'A task result was stored as a draft.');
  setLifecycle(store, handoff.id, 'result_captured', 'The Cursor execution report was stored as a draft. Project memory was not approved.');
  return { id: draft.id, status: 'draft', handoffId: handoff.id };
}

/// Stores a Cursor execution report against the ChatGPT handoff that started the task.
/// Pressing Return does not approve project memory.
export function saveLocalHandoffResult(
  store: ContextStore,
  input: { handoffId: string; text: string; confirm: boolean },
): Handoff {
  if (input.confirm !== true) {
    throw new ContextBridgeError('CONFIRMATION_REQUIRED', 'Saving a task result requires confirm: true.');
  }
  const handoff = getHandoff(store, input.handoffId);
  if (handoff.sourceClient !== 'chatgpt' || handoff.destinationClient !== 'cursor') {
    throw new ContextBridgeError('SCHEMA_INVALID', 'A return result belongs to a ChatGPT to Cursor handoff.');
  }
  if (input.text.length === 0) {
    throw new ContextBridgeError('PACKET_EMPTY', 'A task result needs text.');
  }
  if (Buffer.byteLength(input.text, 'utf8') > MAX_PACKET_BYTES) {
    throw new ContextBridgeError('PAYLOAD_TOO_LARGE', 'The task result exceeds the byte limit.');
  }
  if (handoff.resultStatus === 'approved') {
    throw new ContextBridgeError('INVALID_STATE', 'An approved task result is not replaced.');
  }
  store.database
    .prepare(
      `UPDATE handoffs
       SET result_text = ?, result_sha256 = ?, result_status = 'draft', result_source_client = 'cursor', updated_at = ?
       WHERE id = ?`,
    )
    .run(input.text, digest(input.text), nowIso(), handoff.id);
  addReceipt(store, handoff.id, 'cursor', 'handoff_result_saved', 'A Cursor execution report was associated with the originating ChatGPT handoff.');
  setLifecycle(store, handoff.id, 'result_captured', 'The Cursor execution report was stored as a draft. Project memory was not approved.');
  return getHandoff(store, handoff.id);
}

export function approveHandoffResult(store: ContextStore, handoffId: string): Handoff {
  const handoff = getHandoff(store, handoffId);
  if (handoff.resultStatus !== 'draft' || !handoff.resultText) {
    throw new ContextBridgeError('INVALID_STATE', 'Only a draft task result can be approved.');
  }
  if (handoff.resultMessageId) {
    approveMessage(store, handoff.resultMessageId);
  }
  store.database
    .prepare(`UPDATE handoffs SET result_status = 'approved', updated_at = ? WHERE id = ?`)
    .run(nowIso(), handoff.id);
  addReceipt(store, handoff.id, handoff.sourceClient, 'handoff_result_approved', 'The task result was approved for return.');
  return getHandoff(store, handoff.id);
}

export function approvedHandoffResult(store: ContextStore, handoffId: string): Handoff {
  const handoff = getHandoff(store, handoffId);
  if (handoff.resultStatus !== 'approved' || !handoff.resultText) {
    throw new ContextBridgeError('NOT_APPROVED', 'The task result is not approved.');
  }
  return handoff;
}

export function recordHandoffReceiptForClient(
  store: ContextStore,
  principal: McpPrincipal,
  input: { sessionId: string; handoffId: string; checkName: string; detail?: string | undefined },
): HandoffReceipt {
  const session = requireActiveSession(store, principal, input.sessionId);
  const handoff = getHandoff(store, input.handoffId);
  if (handoff.projectId !== session.projectId || handoff.destinationClient !== principal.clientId) {
    throw new ContextBridgeError('PROJECT_SCOPE', 'That handoff is not available to this session.');
  }
  const check = input.checkName.trim();
  if (check.length === 0 || check.length > 80) {
    throw new ContextBridgeError('SCHEMA_INVALID', 'A receipt check name is required.');
  }
  if (check === 'submitted' || check === 'handoff_submitted') {
    throw new ContextBridgeError(
      'INVALID_STATE',
      'A tool call is not evidence that the person submitted the message.',
    );
  }
  return addReceipt(store, handoff.id, principal.clientId, check, input.detail ?? 'Receipt recorded.');
}

function requireActiveSession(
  store: ContextStore,
  principal: McpPrincipal,
  sessionId: string,
): { projectId: string } {
  const session = getContextSession(store, sessionId);
  if (!principal.projectIds.includes(session.projectId)) {
    throw new ContextBridgeError('PROJECT_SCOPE', 'This credential cannot use that project.');
  }
  if (session.targetClientId !== principal.clientId) {
    throw new ContextBridgeError('SESSION_CLIENT', 'That session belongs to another application.');
  }
  if (session.status !== 'active') {
    throw new ContextBridgeError('SESSION_INACTIVE', 'An active session is required.');
  }
  return { projectId: session.projectId };
}

function addReceipt(
  store: ContextStore,
  handoffId: string,
  clientId: ClientId,
  checkName: string,
  detail: string,
): HandoffReceipt {
  const id = randomUUID();
  const createdAt = nowIso();
  store.database
    .prepare(
      `INSERT INTO handoff_receipts (id, handoff_id, client_id, check_name, detail, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(id, handoffId, clientId, checkName, detail.slice(0, 500), createdAt);
  return { id, handoffId, clientId, checkName, detail: detail.slice(0, 500), createdAt };
}

function handoffFromRow(row: SqlRow): Handoff {
  const resultStatus = textOrNull(row, 'result_status') ?? 'none';
  if (resultStatus !== 'none' && resultStatus !== 'draft' && resultStatus !== 'approved') {
    throw new ContextBridgeError('SCHEMA_INVALID', 'Unknown task result status.');
  }
  const resultSource = textOrNull(row, 'result_source_client');
  return {
    id: text(row, 'id'),
    taskId: textOrNull(row, 'task_id') ?? text(row, 'id'),
    projectId: text(row, 'project_id'),
    sourceClient: requireClient(text(row, 'source_client')),
    destinationClient: requireClient(text(row, 'destination_client')),
    conversationId: textOrNull(row, 'conversation_id'),
    bindingId: textOrNull(row, 'binding_id'),
    text: text(row, 'text'),
    contentSha256: text(row, 'content_sha256'),
    status: requireStatus(text(row, 'status')),
    deliveryMechanism: textOrNull(row, 'delivery_mechanism')
      ? requireMechanism(text(row, 'delivery_mechanism'))
      : null,
    resultText: textOrNull(row, 'result_text'),
    resultSha256: textOrNull(row, 'result_sha256'),
    resultStatus,
    resultMessageId: textOrNull(row, 'result_message_id'),
    resultSourceClient: resultSource ? requireClient(resultSource) : null,
    lifecycle: requireLifecycle(textOrNull(row, 'lifecycle') ?? 'created'),
    conversationCheck: requireConversationCheck(textOrNull(row, 'conversation_check')),
    failureDetail: textOrNull(row, 'failure_detail'),
    resultDeliveryStatus: textOrNull(row, 'result_delivery_status')
      ? requireStatus(text(row, 'result_delivery_status'))
      : null,
    resultDeliveryMechanism: textOrNull(row, 'result_delivery_mechanism')
      ? requireMechanism(text(row, 'result_delivery_mechanism'))
      : null,
    createdAt: text(row, 'created_at'),
    updatedAt: text(row, 'updated_at'),
  };
}

function setLifecycle(store: ContextStore, handoffId: string, lifecycle: HandoffLifecycle, detail: string): void {
  store.database
    .prepare(`UPDATE handoffs SET lifecycle = ?, updated_at = ? WHERE id = ?`)
    .run(lifecycle, nowIso(), handoffId);
  const handoff = getHandoff(store, handoffId);
  addReceipt(store, handoffId, handoff.sourceClient, `lifecycle_${lifecycle}`, detail);
}

function requireLifecycle(value: string): HandoffLifecycle {
  if ((LIFECYCLES as string[]).includes(value)) return value as HandoffLifecycle;
  throw new ContextBridgeError('SCHEMA_INVALID', 'Unknown task lifecycle.');
}

function requireConversationCheck(value: string | null): ConversationCheck | null {
  if (value === null) return null;
  if (value === 'thread_id' || value === 'content_fallback') return value;
  throw new ContextBridgeError('SCHEMA_INVALID', 'Unknown conversation check.');
}

function receiptFromRow(row: SqlRow): HandoffReceipt {
  return {
    id: text(row, 'id'),
    handoffId: text(row, 'handoff_id'),
    clientId: requireClient(text(row, 'client_id')),
    checkName: text(row, 'check_name'),
    detail: text(row, 'detail'),
    createdAt: text(row, 'created_at'),
  };
}

function requireClient(id: string): ClientId {
  if (!clientById(id)) throw new ContextBridgeError('SCHEMA_INVALID', 'Unknown client.');
  return id as ClientId;
}

function requireStatus(value: string): HandoffStatus {
  if (!STATUSES.includes(value as HandoffStatus)) {
    throw new ContextBridgeError('SCHEMA_INVALID', 'Unknown handoff status.');
  }
  return value as HandoffStatus;
}

function requireMechanism(value: string): HandoffMechanism {
  if (!MECHANISMS.includes(value as HandoffMechanism)) {
    throw new ContextBridgeError('SCHEMA_INVALID', 'Unknown delivery mechanism.');
  }
  return value as HandoffMechanism;
}

function requireProject(store: ContextStore, id: string): void {
  const row = one(store.database.prepare('SELECT id FROM projects WHERE id = ?').get(id));
  if (!row) throw new ContextBridgeError('PROJECT_MISSING', 'Project was not found.');
}

function requireOpenProject(store: ContextStore, id: string): void {
  const row = one(store.database.prepare('SELECT archived_at FROM projects WHERE id = ?').get(id));
  if (!row) throw new ContextBridgeError('PROJECT_MISSING', 'Project was not found.');
  if (row.archived_at !== null) {
    throw new ContextBridgeError('PROJECT_ARCHIVED', 'That project is archived.');
  }
}

function nowIso(): string {
  return new Date().toISOString();
}
