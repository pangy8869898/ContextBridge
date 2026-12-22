import { describe, expect, it } from 'vitest';

import { dispatchMcp } from '../src/mcp.js';
import {
  activateContextSession,
  approveMessage,
  captureMessage,
  createContextSession,
  reviewContext,
  selectSessionClient,
} from '../src/memory.js';
import {
  approveHandoffResult,
  createHandoff,
  getHandoff,
  listHandoffReceipts,
  recordHandoffDelivery,
  saveLocalHandoffResult,
} from '../src/handoff.js';
import { ContextBridgeError, ContextStore } from '../src/index.js';
import { tempDir } from './helpers.js';

const ACCEPT = 'application/json, text/event-stream';

describe('native handoffs', () => {
  it('stores a project-scoped handoff and keeps copied, inserted, and retrieved separate', () => {
    const store = ContextStore.open(tempDir());
    expect(store.migrationVersion()).toBe(9);
    const project = store.createProject({ name: 'Handoff demo' });
    const other = store.createProject({ name: 'Other' });
    const handoff = createHandoff(store, {
      projectId: project.id,
      sourceClient: 'chatgpt',
      destinationClient: 'cursor',
      text: 'Implement the parser.',
      confirm: true,
    });
    expect(handoff.taskId).toBe(handoff.id);
    expect(handoff.status).toBe('saved');
    expect(handoff.text).toBe('Implement the parser.');
    expect(getHandoff(store, handoff.id).contentSha256).toHaveLength(64);

    const copied = recordHandoffDelivery(store, {
      handoffId: handoff.id,
      status: 'copied',
      mechanism: 'clipboard',
    });
    expect(copied.status).toBe('copied');
    const inserted = recordHandoffDelivery(store, {
      handoffId: handoff.id,
      status: 'inserted',
      mechanism: 'deeplink',
    });
    expect(inserted.status).toBe('inserted');
    expect(() =>
      recordHandoffDelivery(store, {
        handoffId: handoff.id,
        status: 'submitted',
        mechanism: 'accessibility',
      }),
    ).toThrow(ContextBridgeError);

    const cursor = store.createMcpCredential({
      clientId: 'cursor',
      label: 'Cursor',
      projectIds: [project.id],
    });
    const listed = tool(store, cursor.token, 'list_pending_handoffs', {}) as {
      handoffs: { id: string; text?: string }[];
    };
    expect(listed.handoffs.map((item) => item.id)).toEqual([handoff.id]);
    expect(listed.handoffs[0]?.text).toBeUndefined();

    expect(() =>
      tool(store, cursor.token, 'get_handoff', { sessionId: 'missing', handoffId: handoff.id }),
    ).toThrow(/SESSION_MISSING|not found|SESSION/i);

    const session = activateCursor(store, project.id);
    const retrieved = tool(store, cursor.token, 'get_handoff', {
      sessionId: session,
      handoffId: handoff.id,
    }) as { text: string; status: string };
    expect(retrieved.text).toBe('Implement the parser.');
    expect(retrieved.status).toBe('retrieved');

    const chatgpt = store.createMcpCredential({
      clientId: 'chatgpt',
      label: 'ChatGPT',
      projectIds: [project.id],
    });
    expect(() =>
      tool(store, chatgpt.token, 'get_handoff', { sessionId: session, handoffId: handoff.id }),
    ).toThrow(/SESSION_CLIENT|another application/);

    const foreign = store.createMcpCredential({
      clientId: 'cursor',
      label: 'Cursor other',
      projectIds: [other.id],
    });
    const foreignList = tool(store, foreign.token, 'list_pending_handoffs', {}) as {
      handoffs: { id: string }[];
    };
    expect(foreignList.handoffs).toEqual([]);

    const result = tool(store, cursor.token, 'save_handoff_result', {
      sessionId: session,
      handoffId: handoff.id,
      text: 'Parser landed.',
    }) as { status: string };
    expect(result.status).toBe('draft');
    expect(getHandoff(store, handoff.id).resultStatus).toBe('draft');
    expect(getHandoff(store, handoff.id).resultText).toBe('Parser landed.');
    expect(listHandoffReceipts(store, handoff.id).some((item) => item.checkName === 'handoff_result_saved')).toBe(
      true,
    );
    const associated = saveLocalHandoffResult(store, {
      handoffId: handoff.id,
      text: 'Parser landed.',
      confirm: true,
    });
    expect(associated.resultStatus).toBe('draft');
    expect(associated.resultText).toBe('Parser landed.');
    expect(associated.resultSourceClient).toBe('cursor');
    expect(() =>
      saveLocalHandoffResult(store, { handoffId: handoff.id, text: 'Parser landed.', confirm: false }),
    ).toThrow(ContextBridgeError);
    const approved = approveHandoffResult(store, handoff.id);
    expect(approved.resultStatus).toBe('approved');
    expect(approved.resultSourceClient).toBe('cursor');
    store.close();
  });
});

function activateCursor(store: ContextStore, projectId: string): string {
  const draft = captureMessage(store, {
    projectId,
    clientId: 'chatgpt',
    role: 'assistant',
    text: 'Approved marker.',
    captureMethod: 'manual',
    confirm: true,
  });
  approveMessage(store, draft.id);
  const created = createContextSession(store, { projectId });
  selectSessionClient(store, { sessionId: created.id, clientId: 'cursor' });
  reviewContext(store, { sessionId: created.id, mode: 'manual', messageIds: [draft.id] });
  activateContextSession(store, created.id, true);
  return created.id;
}

function tool(store: ContextStore, token: string, name: string, args: Record<string, unknown>): unknown {
  const principal = store.authenticateMcp(token);
  if (!principal) throw new Error('missing principal');
  const result = dispatchMcp({
    store,
    principal,
    rawBody: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }),
    headers: { accept: ACCEPT, protocolVersion: '2025-11-25' },
  });
  const body = result.body as { result?: { content?: { text: string }[]; isError?: boolean }; error?: { message: string } };
  if (body.error) throw new Error(body.error.message);
  const text = body.result?.content?.[0]?.text ?? '';
  if (body.result?.isError) throw new Error(text);
  return JSON.parse(text) as unknown;
}
