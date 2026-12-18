import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { dispatchMcp } from '../src/mcp.js';
import {
  activateContextSession,
  archiveProject,
  captureFile,
  captureMessage,
  closeContextSession,
  createContextSession,
  createConversation,
  diagnostics,
  listMemory,
  reviewContext,
  revokeContextSession,
  selectSessionClient,
  setPinned,
} from '../src/memory.js';
import { ContextBridgeError, ContextStore } from '../src/index.js';
import { tempDir } from './helpers.js';

const ACCEPT = 'application/json, text/event-stream';

describe('project memory and context sessions', () => {
  it('keeps an existing packet and records clipboard messages with provenance', () => {
    const store = open();
    expect(store.migrationVersion()).toBe(4);
    const project = store.createProject({ name: 'Project A' });
    const packet = store.createPacket({
      projectId: project.id,
      sourceClient: 'cursor',
      sourceRef: 'phase4a-marker',
      title: 'Existing',
      messages: [{ role: 'user', text: 'packet text stays' }],
    });
    expect(store.getPacket(packet.id).body.messages[0]?.text).toBe('packet text stays');
    const conversation = createConversation(store, {
      projectId: project.id,
      clientId: 'chatgpt',
      title: 'Architecture',
      externalRef: 'chatgpt-chat-1',
    });
    const input = captureMessage(store, {
      projectId: project.id,
      clientId: 'chatgpt',
      role: 'user',
      text: 'ChatGPT input blue-folder',
      sourceModel: 'gpt-5',
      conversationId: conversation.id,
      captureMethod: 'clipboard',
      confirm: true,
    });
    const output = captureMessage(store, {
      projectId: project.id,
      clientId: 'chatgpt',
      role: 'assistant',
      text: 'ChatGPT output blue-folder',
      conversationId: conversation.id,
      captureMethod: 'clipboard',
      confirm: true,
    });
    expect(input.text).toBe('ChatGPT input blue-folder');
    expect(input.conversationId).toBe(output.conversationId);
    expect(input.sourceClient).toBe('chatgpt');
    expect(input.sourceModel).toBe('gpt-5');
    expect(input.captureMethod).toBe('clipboard');
    expect(input.authorizationStatus).toBe('approved');
    expect(input.contentSha256).toHaveLength(64);
    expect(listMemory(store, { projectId: project.id }).map((message) => message.id)).toEqual([
      output.id,
      input.id,
    ]);
    expect(listMemory(store, { projectId: project.id, query: 'output' }).map((item) => item.id)).toEqual([
      output.id,
    ]);
    store.close();
  });

  it('isolates projects, clients, expiry, revocation, and concurrent sessions', () => {
    const store = open();
    const projectA = store.createProject({ name: 'Project A' });
    const projectB = store.createProject({ name: 'Project B' });
    const aUser = captureMessage(store, {
      projectId: projectA.id,
      clientId: 'chatgpt',
      role: 'user',
      text: 'only project A',
      captureMethod: 'clipboard',
      confirm: true,
    });
    const bUser = captureMessage(store, {
      projectId: projectB.id,
      clientId: 'chatgpt',
      role: 'user',
      text: 'only project B secret-marker',
      captureMethod: 'clipboard',
      confirm: true,
    });
    const file = captureFile(store, {
      projectId: projectA.id,
      name: 'note.txt',
      text: 'file body for A',
      confirm: true,
    });
    const cursor = store.createMcpCredential({
      clientId: 'cursor',
      label: 'Cursor',
      projectIds: [projectA.id, projectB.id],
    });
    const chatgpt = store.createMcpCredential({
      clientId: 'chatgpt',
      label: 'ChatGPT',
      projectIds: [projectA.id],
    });
    const otherCursor = store.createMcpCredential({
      clientId: 'cursor',
      label: 'Other project only',
      projectIds: [projectB.id],
    });

    const sessionA = activateManual(store, projectA.id, 'cursor', [aUser.id], [file.id]);
    const sessionB = activateManual(store, projectB.id, 'cursor', [bUser.id], []);
    expect(sessionA.id).not.toBe(sessionB.id);

    const fromA = tool(store, cursor.token, 'get_project_context', { sessionId: sessionA.id });
    expect(fromA.delivery).toContain('only project A');
    expect(fromA.delivery).toContain('file body for A');
    expect(fromA.delivery).not.toContain('only project B');
    const fromB = tool(store, cursor.token, 'get_project_context', { sessionId: sessionB.id });
    expect(fromB.delivery).toBe('only project B secret-marker');
    expect(fromB.delivery).not.toContain('only project A');

    expect(() => tool(store, chatgpt.token, 'get_project_context', { sessionId: sessionA.id })).toThrow(
      /different application/,
    );
    expect(() =>
      tool(store, otherCursor.token, 'get_project_context', { sessionId: sessionA.id }),
    ).toThrow(/cannot use that project/);
    expect(() =>
      reviewContext(store, {
        sessionId: createReady(store, projectA.id, 'cursor').id,
        mode: 'manual',
        messageIds: [bUser.id],
      }),
    ).toThrow(/not in this project/);

    const draft = tool(store, cursor.token, 'save_interaction_draft', {
      sessionId: sessionA.id,
      role: 'assistant',
      text: 'unapproved cursor note',
    }) as { status: string; id: string };
    expect(draft.status).toBe('draft');
    expect(() =>
      tool(store, cursor.token, 'get_message', { sessionId: sessionA.id, messageId: draft.id }),
    ).toThrow(/not in this session/);

    const active = tool(store, cursor.token, 'get_active_session', {}) as {
      sessions: { id: string }[];
    };
    expect(active.sessions.map((session) => session.id).sort()).toEqual([sessionA.id, sessionB.id].sort());
    expect(JSON.stringify(active)).not.toContain('only project A');

    revokeContextSession(store, sessionA.id);
    expect(() => tool(store, cursor.token, 'get_project_context', { sessionId: sessionA.id })).toThrow(
      /no longer retrieve/,
    );
    expect(tool(store, cursor.token, 'get_project_context', { sessionId: sessionB.id }).delivery).toBe(
      'only project B secret-marker',
    );

    store.database
      .prepare(`UPDATE context_sessions SET expires_at = ? WHERE id = ?`)
      .run('2000-01-01T00:00:00.000Z', sessionB.id);
    expect(() => tool(store, cursor.token, 'search_project_memory', {
      sessionId: sessionB.id,
      query: 'secret-marker',
    })).toThrow(/expired/);

    const granted = store.createPacket({
      projectId: projectA.id,
      sourceClient: 'chatgpt',
      sourceRef: 'legacy',
      title: 'Legacy',
      messages: [{ role: 'user', text: 'legacy packet' }],
    });
    store.approveClientRead({
      packetId: granted.id,
      destinationClientId: 'cursor',
      confirm: true,
    });
    const legacy = tool(store, cursor.token, 'get_packet', { packetId: granted.id }) as {
      messages: { text: string }[];
    };
    expect(legacy.messages[0]?.text).toBe('legacy packet');
    expect(() => tool(store, cursor.token, 'get_packet', { packetId: aUser.id })).toThrow();
    store.close();
  });

  it('selects recent records deterministically and scans before activation', () => {
    const store = open();
    const project = store.createProject({ name: 'Recent' });
    const older = captureMessage(store, {
      projectId: project.id,
      clientId: 'cursor',
      role: 'assistant',
      text: 'older result',
      captureMethod: 'manual',
      confirm: true,
    });
    const newer = captureMessage(store, {
      projectId: project.id,
      clientId: 'cursor',
      role: 'user',
      text: 'newer question',
      captureMethod: 'manual',
      confirm: true,
    });
    setPinned(store, older.id, true);
    const session = createContextSession(store, { projectId: project.id, ttlSeconds: 3600 });
    selectSessionClient(store, { sessionId: session.id, clientId: 'chatgpt', targetModel: 'gpt-5' });
    const reviewed = reviewContext(store, {
      sessionId: session.id,
      mode: 'recent',
      recentCount: 1,
      sourceClientId: 'cursor',
    });
    expect(reviewed.preview.messages.map((message) => message.id)).toEqual([older.id]);
    expect(reviewed.preview.omittedMessageIds).not.toContain(older.id);
    expect(reviewed.preview.delivery).toBe('older result');
    expect(reviewed.session.targetModel).toBe('gpt-5');
    expect(reviewed.preview.messages.some((message) => message.id === newer.id)).toBe(false);

    const secretSession = createContextSession(store, { projectId: project.id, ttlSeconds: 3600 });
    selectSessionClient(store, { sessionId: secretSession.id, clientId: 'cursor' });
    captureMessage(store, {
      projectId: project.id,
      clientId: 'cursor',
      role: 'user',
      text: 'token sk-abcdefghijklmnopqrstuvwxyz',
      captureMethod: 'clipboard',
      confirm: true,
    });
    expect(() =>
      reviewContext(store, {
        sessionId: secretSession.id,
        mode: 'recent',
        recentCount: 5,
      }),
    ).toThrow(ContextBridgeError);
    const acknowledged = reviewContext(store, {
      sessionId: secretSession.id,
      mode: 'recent',
      recentCount: 5,
      acknowledgeFindings: true,
    });
    expect(acknowledged.preview.findings.length).toBeGreaterThan(0);
    expect(() => activateContextSession(store, secretSession.id, false)).toThrow(/confirm: true/);
    store.close();
  });

  it('refuses activation without confirmation and keeps on-demand retrieval bounded', () => {
    const store = open();
    const project = store.createProject({ name: 'Demand' });
    const message = captureMessage(store, {
      projectId: project.id,
      clientId: 'chatgpt',
      role: 'assistant',
      text: 'searchable architecture note',
      captureMethod: 'clipboard',
      confirm: true,
    });
    const session = createContextSession(store, { projectId: project.id, ttlSeconds: 3600 });
    selectSessionClient(store, { sessionId: session.id, clientId: 'cursor' });
    reviewContext(store, {
      sessionId: session.id,
      mode: 'on_demand',
      messageIds: [message.id],
    });
    expect(() => activateContextSession(store, session.id, false)).toThrow(/confirm: true/);
    activateContextSession(store, session.id, true);
    const cursor = store.createMcpCredential({
      clientId: 'cursor',
      label: 'Cursor',
      projectIds: [project.id],
    });
    const context = tool(store, cursor.token, 'get_project_context', { sessionId: session.id }) as {
      delivery?: string;
      messageIds: string[];
    };
    expect(context.delivery).toBeUndefined();
    expect(context.messageIds).toEqual([message.id]);
    const found = tool(store, cursor.token, 'search_project_memory', {
      sessionId: session.id,
      query: 'architecture',
    }) as { messages: { text: string }[] };
    expect(found.messages.map((item) => item.text)).toEqual(['searchable architecture note']);
    const activity = tool(store, cursor.token, 'get_recent_activity', { sessionId: session.id }) as {
      activity: { id: string; byteLength: number }[];
    };
    expect(activity.activity[0]?.id).toBe(message.id);
    expect(JSON.stringify(activity)).not.toContain('searchable architecture note');
    closeContextSession(store, session.id);
    expect(() => tool(store, cursor.token, 'get_message', {
      sessionId: session.id,
      messageId: message.id,
    })).toThrow(/no longer retrieve/);
    archiveProject(store, project.id);
    expect(() =>
      captureMessage(store, {
        projectId: project.id,
        clientId: 'cursor',
        role: 'user',
        text: 'too late',
        captureMethod: 'clipboard',
        confirm: true,
      }),
    ).toThrow(/archived/);
    const report = diagnostics(store);
    expect(report.mcp.handshakeObserved).toBe(false);
    expect(report.mcp.cursor).toBe('disconnected');
    expect(report.adapters.find((adapter) => adapter.id === 'cursor')?.capabilities).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: 'mcp', state: 'disconnected' }),
        expect.objectContaining({ name: 'clipboard_import', state: 'supported' }),
      ]),
    );
    store.close();
  });
});

function open(): ContextStore {
  return ContextStore.open(path.join(tempDir(), 'storage'));
}

function createReady(store: ContextStore, projectId: string, clientId: string) {
  const session = createContextSession(store, { projectId, ttlSeconds: 3600 });
  return selectSessionClient(store, { sessionId: session.id, clientId });
}

function activateManual(
  store: ContextStore,
  projectId: string,
  clientId: string,
  messageIds: string[],
  fileIds: string[],
) {
  const session = createReady(store, projectId, clientId);
  reviewContext(store, { sessionId: session.id, mode: 'manual', messageIds, fileIds });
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
  const body = result.body as { result?: { content?: { text: string }[]; isError?: boolean }; error?: { message: string } };
  if (body.error) throw new Error(body.error.message);
  const text = body.result?.content?.[0]?.text ?? '';
  if (body.result?.isError) throw new Error(text);
  return JSON.parse(text) as Record<string, unknown>;
}
