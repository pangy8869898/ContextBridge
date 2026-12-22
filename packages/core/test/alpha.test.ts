import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { dispatchMcp } from '../src/mcp.js';
import {
  activateContextSession,
  approveMessage,
  captureMessage,
  confirmBinding,
  createBinding,
  createContextSession,
  getContextSession,
  listMemory,
  recordDelivery,
  reviewContext,
  revokeContextSession,
  saveInteractionDraft,
  selectSessionClient,
} from '../src/memory.js';
import { ContextStore } from '../src/index.js';
import { tempDir } from './helpers.js';

const ACCEPT = 'application/json, text/event-stream';

describe('alpha acceptance workflow', () => {
  it('keeps authorized memory across application switches, revocation, and restart', () => {
    const storage = path.join(tempDir(), 'storage');
    const store = ContextStore.open(storage);
    const project = store.createProject({ name: 'Alpha acceptance' });
    const binding = confirmBinding(
      store,
      createBinding(store, {
        projectId: project.id,
        clientId: 'claude-desktop',
        label: 'Alpha chat',
        externalRef: 'https://claude.ai/chat/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
      }).id,
    );
    expect(binding.verificationStatus).toBe('user_confirmed');

    const imported = captureMessage(store, {
      projectId: project.id,
      clientId: 'cursor',
      role: 'user',
      text: 'ALPHA-IMPORT-MARKER',
      captureMethod: 'manual',
      confirm: true,
    });
    const draft = captureMessage(store, {
      projectId: project.id,
      clientId: 'claude-desktop',
      role: 'assistant',
      text: 'ALPHA-DRAFT-MARKER',
      captureMethod: 'mcp_draft',
      confirm: false,
    });
    expect(draft.authorizationStatus).toBe('draft');
    expect(listMemory(store, { projectId: project.id }).map((item) => item.text)).toEqual(['ALPHA-IMPORT-MARKER']);
    approveMessage(store, draft.id);

    const cursor = store.createMcpCredential({
      clientId: 'cursor',
      label: 'Cursor',
      projectIds: [project.id],
    });
    const claude = store.createMcpCredential({
      clientId: 'claude-desktop',
      label: 'Claude Desktop',
      projectIds: [project.id],
    });
    const chatgpt = store.createMcpCredential({
      clientId: 'chatgpt',
      label: 'ChatGPT',
      projectIds: [project.id],
    });

    const cursorSession = activate(store, project.id, 'cursor', [imported.id, draft.id]);
    const toCursor = tool(store, cursor.token, 'get_project_context', { sessionId: cursorSession.id }) as {
      messages: { text: string; sourceClient: string; authorizationStatus: string }[];
    };
    expect(toCursor.messages.map((item) => item.text).sort()).toEqual(['ALPHA-DRAFT-MARKER', 'ALPHA-IMPORT-MARKER']);
    expect(toCursor.messages.every((item) => item.authorizationStatus === 'approved')).toBe(true);

    const claudeSession = activate(store, project.id, 'claude-desktop', [imported.id, draft.id]);
    expect(() => tool(store, claude.token, 'get_project_context', { sessionId: cursorSession.id })).toThrow(
      /different application/,
    );
    expect(() => tool(store, cursor.token, 'get_project_context', { sessionId: claudeSession.id })).toThrow(
      /different application/,
    );
    const toClaude = tool(store, claude.token, 'get_project_context', { sessionId: claudeSession.id }) as {
      messages: { text: string }[];
    };
    expect(toClaude.messages.map((item) => item.text).sort()).toEqual(['ALPHA-DRAFT-MARKER', 'ALPHA-IMPORT-MARKER']);

    const principal = store.authenticateMcp(claude.token);
    if (!principal) throw new Error('missing Claude principal');
    const contribution = saveInteractionDraft(store, principal, {
      sessionId: claudeSession.id,
      role: 'assistant',
      text: 'ALPHA-CONTRIBUTION-MARKER',
    });
    expect(contribution.authorizationStatus).toBe('draft');
    approveMessage(store, contribution.id);

    const cursorReturn = activate(store, project.id, 'cursor', [imported.id, draft.id, contribution.id]);
    const returned = tool(store, cursor.token, 'get_project_context', { sessionId: cursorReturn.id }) as {
      messages: { text: string }[];
    };
    expect(returned.messages.map((item) => item.text)).toContain('ALPHA-CONTRIBUTION-MARKER');

    const chatgptSession = activate(store, project.id, 'chatgpt', [contribution.id]);
    const copied = recordDelivery(store, {
      sessionId: chatgptSession.id,
      mechanism: 'clipboard',
      destinationClientId: 'chatgpt',
    });
    expect(copied).toEqual({ mechanism: 'clipboard', state: 'copied', inserted: false, submitted: false });
    expect(() => tool(store, chatgpt.token, 'get_project_context', { sessionId: cursorReturn.id })).toThrow(
      /different application/,
    );

    revokeContextSession(store, cursorSession.id);
    revokeContextSession(store, claudeSession.id);
    revokeContextSession(store, cursorReturn.id);
    revokeContextSession(store, chatgptSession.id);
    expect(() => tool(store, cursor.token, 'get_project_context', { sessionId: cursorReturn.id })).toThrow(
      /no longer retrieve/,
    );
    store.close();

    const restarted = ContextStore.open(storage);
    expect(restarted.getProject(project.id).name).toBe('Alpha acceptance');
    expect(listMemory(restarted, { projectId: project.id }).map((item) => item.text).sort()).toEqual([
      'ALPHA-CONTRIBUTION-MARKER',
      'ALPHA-DRAFT-MARKER',
      'ALPHA-IMPORT-MARKER',
    ]);
    expect(getContextSession(restarted, cursorReturn.id).status).toBe('revoked');
    restarted.close();
  });
});

function activate(store: ContextStore, projectId: string, clientId: string, messageIds: string[]) {
  const session = createContextSession(store, { projectId, ttlSeconds: 3600 });
  selectSessionClient(store, { sessionId: session.id, clientId });
  reviewContext(store, { sessionId: session.id, mode: 'manual', messageIds, fileIds: [] });
  return activateContextSession(store, session.id, true);
}

function tool(
  store: ContextStore,
  token: string,
  name: string,
  args: Record<string, unknown>,
): Record<string, unknown> {
  const principal = store.authenticateMcp(token);
  if (!principal) throw new Error('missing principal');
  const result = dispatchMcp({
    store,
    principal,
    rawBody: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }),
    headers: { accept: ACCEPT },
  });
  const body = result.body as {
    result?: { content?: { text: string }[]; isError?: boolean };
    error?: { message: string };
  };
  if (body.error) throw new Error(body.error.message);
  const text = body.result?.content?.[0]?.text ?? '';
  if (body.result?.isError) throw new Error(text);
  return JSON.parse(text) as Record<string, unknown>;
}
