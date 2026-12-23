import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { dispatchMcp } from '../src/mcp.js';
import {
  activateContextSession,
  approveMessage,
  archiveProject,
  attachSessionBinding,
  captureFile,
  captureMessage,
  closeContextSession,
  confirmBinding,
  createBinding,
  createContextSession,
  createConversation,
  diagnostics,
  getContextSession,
  listMemory,
  markBindingStale,
  recordDelivery,
  recordSessionCapture,
  removeBinding,
  reviewContext,
  revokeContextSession,
  selectSessionClient,
  setPinned,
  setSessionCapture,
  updateBinding,
} from '../src/memory.js';
import { ContextBridgeError, ContextStore } from '../src/index.js';
import { tempDir } from './helpers.js';

const ACCEPT = 'application/json, text/event-stream';

describe('project memory and context sessions', () => {
  it('keeps an existing packet and records clipboard messages with provenance', () => {
    const store = open();
    expect(store.migrationVersion()).toBe(12);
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
    const listed = listMemory(store, { projectId: project.id });
    expect(listed.map((message) => message.id)).toEqual(
      [input, output]
        .sort((left, right) => {
          if (left.capturedAt !== right.capturedAt) return left.capturedAt < right.capturedAt ? 1 : -1;
          return left.id < right.id ? -1 : 1;
        })
        .map((message) => message.id),
    );
    expect(listMemory(store, { projectId: project.id, query: 'output' }).map((item) => item.id)).toEqual([
      output.id,
    ]);
    const repeated = captureMessage(store, {
      projectId: project.id,
      clientId: 'chatgpt',
      role: 'user',
      text: 'ChatGPT input blue-folder',
      captureMethod: 'clipboard',
      confirm: true,
    });
    expect(repeated.id).toBe(input.id);
    expect(listMemory(store, { projectId: project.id })).toHaveLength(2);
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
    expect(fromB.delivery).toContain('only project B secret-marker');
    expect(fromB.delivery).not.toContain('only project A');
    expect(fromB.layered).toBeUndefined();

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
    expect(tool(store, cursor.token, 'get_project_context', { sessionId: sessionB.id }).delivery).toContain(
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
    expect(report.mcp.handshakeObserved).toBe(true);
    expect(report.mcp.cursor).toBe('connected');
    expect(report.adapters.find((adapter) => adapter.id === 'cursor')?.capabilities).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: 'mcp', state: 'connected' }),
        expect.objectContaining({ name: 'clipboard_import', state: 'supported' }),
      ]),
    );
    store.close();
  });

  it('binds a conversation, captures only a confirmed match, and keeps packet grants', () => {
    const store = open();
    const project = store.createProject({ name: 'ContextBridge Development' });
    const other = store.createProject({ name: 'Other' });
    const message = captureMessage(store, {
      projectId: project.id,
      clientId: 'chatgpt',
      role: 'user',
      text: 'harmless architecture question',
      captureMethod: 'clipboard',
      confirm: true,
    });
    const packet = store.createPacket({
      projectId: project.id,
      sourceClient: 'chatgpt',
      sourceRef: 'persistent',
      title: 'Persistent',
      messages: [{ role: 'user', text: 'persistent grant stays' }],
    });
    store.approveClientRead({ packetId: packet.id, destinationClientId: 'cursor', confirm: true });
    expect(() =>
      createBinding(store, {
        projectId: project.id,
        clientId: 'cursor',
        label: 'Cursor chat',
        externalRef: 'cursor-chat-1',
      }),
    ).toThrow(/no conversation id/);
    const binding = createBinding(store, {
      projectId: project.id,
      clientId: 'cursor',
      label: 'Cursor chat',
    });
    expect(binding.bindingMethod).toBe('user_declared');
    expect(binding.verificationStatus).toBe('unverified');
    expect(binding.externalRef).toBeNull();
    const changed = updateBinding(store, binding.id, { label: 'Cursor chat renamed' });
    expect(changed.verificationStatus).toBe('unverified');
    const confirmed = confirmBinding(store, binding.id);
    expect(confirmed.verificationStatus).toBe('user_confirmed');
    const foreign = createBinding(store, {
      projectId: other.id,
      clientId: 'cursor',
      label: 'Elsewhere',
    });
    const session = activateManual(store, project.id, 'cursor', [message.id], []);
    expect(() => attachSessionBinding(store, session.id, foreign.id)).toThrow(/different project/);
    attachSessionBinding(store, session.id, binding.id);
    expect(() =>
      recordSessionCapture(store, {
        sessionId: session.id,
        bindingId: binding.id,
        role: 'assistant',
        text: 'partial',
        complete: false,
      }),
    ).toThrow(/unfinished/);
    expect(() =>
      recordSessionCapture(store, {
        sessionId: session.id,
        bindingId: binding.id,
        role: 'assistant',
        text: 'finished cursor answer',
        complete: true,
      }),
    ).toThrow(/not enabled/);
    setSessionCapture(store, session.id, true);
    const unrelated = confirmBinding(
      store,
      createBinding(store, {
        projectId: project.id,
        clientId: 'cursor',
        label: 'Another chat',
      }).id,
    );
    expect(() =>
      recordSessionCapture(store, {
        sessionId: session.id,
        bindingId: unrelated.id,
        role: 'assistant',
        text: 'wrong conversation',
        complete: true,
      }),
    ).toThrow(/not for the conversation/);
    const captured = recordSessionCapture(store, {
      sessionId: session.id,
      bindingId: binding.id,
      role: 'assistant',
      text: 'finished cursor answer',
      complete: true,
      sourceModel: 'grok-4.7',
    });
    const again = recordSessionCapture(store, {
      sessionId: session.id,
      bindingId: binding.id,
      role: 'assistant',
      text: 'finished cursor answer',
      complete: true,
    });
    expect(again.id).toBe(captured.id);
    expect(captured.authorizationStatus).toBe('draft');
    expect(captured.captureMethod).toBe('session');
    expect(listMemory(store, { projectId: project.id }).some((item) => item.id === captured.id)).toBe(false);
    expect(() => tool(store, credential(store, project.id).token, 'get_message', {
      sessionId: session.id,
      messageId: captured.id,
    })).toThrow(/not in this session/);
    const grants = store.database
      .prepare('SELECT COUNT(*) AS count FROM transfers WHERE packet_id = ?')
      .get(captured.id) as { count: number };
    expect(Number(grants.count)).toBe(0);
    approveMessage(store, captured.id);
    expect(listMemory(store, { projectId: project.id }).some((item) => item.id === captured.id)).toBe(true);
    const copied = recordDelivery(store, {
      sessionId: session.id,
      mechanism: 'clipboard',
      destinationClientId: 'cursor',
    });
    expect(copied).toEqual({ mechanism: 'clipboard', state: 'copied', inserted: false, submitted: false });
    expect(() =>
      recordDelivery(store, {
        sessionId: session.id,
        mechanism: 'accessibility',
        destinationClientId: 'cursor',
      }),
    ).toThrow(/not available/);
    expect(() =>
      recordDelivery(store, {
        sessionId: session.id,
        mechanism: 'clipboard',
        destinationClientId: 'chatgpt',
      }),
    ).toThrow(/does not match/);
    removeBinding(store, binding.id);
    expect(() =>
      recordSessionCapture(store, {
        sessionId: session.id,
        bindingId: binding.id,
        role: 'user',
        text: 'after removal',
        complete: true,
      }),
    ).toThrow(/removed/);
    const rebound = confirmBinding(
      store,
      createBinding(store, {
        projectId: project.id,
        clientId: 'cursor',
        label: 'Rebound chat',
      }).id,
    );
    attachSessionBinding(store, session.id, rebound.id);
    setSessionCapture(store, session.id, true);
    revokeContextSession(store, session.id);
    expect(() =>
      recordSessionCapture(store, {
        sessionId: session.id,
        bindingId: rebound.id,
        role: 'assistant',
        text: 'after revoke',
        complete: true,
      }),
    ).toThrow(/unless the session is active/);
    closeContextSession(store, session.id);
    expect(() =>
      recordSessionCapture(store, {
        sessionId: session.id,
        bindingId: unrelated.id,
        role: 'user',
        text: 'after close',
        complete: true,
      }),
    ).toThrow(/unless the session is active/);
    const cursor = credential(store, project.id);
    expect(
      (tool(store, cursor.token, 'get_packet', { packetId: packet.id }) as { messages: { text: string }[] })
        .messages[0]?.text,
    ).toBe('persistent grant stays');
    expect(() => tool(store, cursor.token, 'get_project_context', { sessionId: session.id })).toThrow(
      /no longer retrieve/,
    );
    expect(() => tool(store, cursor.token, 'get_packet', { packetId: captured.id })).toThrow();
    store.close();
  });

  it('keeps Claude Desktop on the same session boundary as Cursor', () => {
    const store = open();
    const project = store.createProject({ name: 'test 1' });
    const other = store.createProject({ name: 'Other' });
    const message = captureMessage(store, {
      projectId: project.id,
      clientId: 'chatgpt',
      role: 'user',
      text: 'harmless shared note',
      captureMethod: 'clipboard',
      confirm: true,
    });
    const packet = store.createPacket({
      projectId: project.id,
      sourceClient: 'chatgpt',
      sourceRef: 'claude-desktop-grant',
      title: 'Grant',
      messages: [{ role: 'user', text: 'packet grant for claude desktop' }],
    });
    store.approveClientRead({
      packetId: packet.id,
      destinationClientId: 'claude-desktop',
      confirm: true,
    });
    const claude = store.createMcpCredential({
      clientId: 'claude-desktop',
      label: 'Claude Desktop',
      projectIds: [project.id],
    });
    const foreign = store.createMcpCredential({
      clientId: 'claude-desktop',
      label: 'Other project',
      projectIds: [other.id],
    });
    const report = diagnostics(store);
    expect(report.mcp.claudeDesktop).toBe('disconnected');
    expect(report.mcp.handshakeObserved).toBe(false);
    const adapter = report.adapters.find((item) => item.id === 'claude-desktop');
    expect(adapter?.bundleIds).toEqual(['com.anthropic.claudefordesktop']);
    expect(adapter?.capabilities).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: 'mcp', state: 'disconnected' }),
        expect.objectContaining({ name: 'conversation_create', state: 'unsupported' }),
        expect.objectContaining({ name: 'conversation_binding', state: 'supported' }),
        expect.objectContaining({ name: 'clipboard_import', state: 'supported' }),
      ]),
    );
    const idle = tool(store, claude.token, 'get_active_session', {}) as {
      sessions: unknown[];
      note: string;
    };
    expect(idle.sessions).toEqual([]);
    expect(idle.note).toMatch(/No active session/);
    expect(idle.note).toMatch(/Activate one in ContextBridge/);
    expect(() => tool(store, claude.token, 'get_project_context', { sessionId: 'missing' })).toThrow();
    expect(() =>
      tool(store, claude.token, 'search_project_memory', { sessionId: 'missing', query: 'note' }),
    ).toThrow();
    const inbox = tool(store, claude.token, 'get_inbox', {}) as { packets: { id: string }[] };
    expect(inbox.packets.map((item) => item.id)).toContain(packet.id);
    const reply = tool(store, claude.token, 'save_reply_draft', {
      parentPacketId: packet.id,
      text: 'harmless reply draft',
    }) as { status: string };
    expect(reply.status).toBe('draft');
    const cursorSession = activateManual(store, project.id, 'cursor', [message.id], []);
    expect(() =>
      tool(store, claude.token, 'get_project_context', { sessionId: cursorSession.id }),
    ).toThrow(/different application/);
    const claudeSession = activateManual(store, project.id, 'claude-desktop', [message.id], []);
    expect(() =>
      tool(store, foreign.token, 'get_project_context', { sessionId: claudeSession.id }),
    ).toThrow(/cannot use that project/);
    const context = tool(store, claude.token, 'get_project_context', { sessionId: claudeSession.id }) as {
      delivery: string;
      messages: { text?: string; sourceClient: string }[];
    };
    expect(context.delivery).toContain('harmless shared note');
    expect(context.messages.map((item) => item.sourceClient)).toEqual(['chatgpt']);
    const draft = tool(store, claude.token, 'save_interaction_draft', {
      sessionId: claudeSession.id,
      role: 'assistant',
      text: 'harmless claude draft',
    }) as { id: string; status: string };
    expect(draft.status).toBe('draft');
    expect(listMemory(store, { projectId: project.id }).map((item) => item.id)).not.toContain(draft.id);
    const approved = approveMessage(store, draft.id);
    expect(approved.authorizationStatus).toBe('approved');
    const cursor = credential(store, project.id);
    const cursorMemory = activateManual(store, project.id, 'cursor', [approved.id], []);
    const retrieved = tool(store, cursor.token, 'get_project_context', { sessionId: cursorMemory.id }) as {
      delivery: string;
      messages: { sourceClient: string; authorizationStatus: string }[];
    };
    expect(retrieved.delivery).toContain('harmless claude draft');
    expect(retrieved.messages).toEqual([
      expect.objectContaining({
        sourceClient: 'claude-desktop',
        authorizationStatus: 'approved',
      }),
    ]);
    revokeContextSession(store, claudeSession.id);
    expect(() =>
      tool(store, claude.token, 'get_project_context', { sessionId: claudeSession.id }),
    ).toThrow(/no longer retrieve/);
    expect(
      (tool(store, cursor.token, 'get_project_context', { sessionId: cursorMemory.id }) as {
        delivery: string;
      }).delivery,
    ).toContain('harmless claude draft');
    store.close();
  });

  it('transfers approved memory in both directions and records source and approval', () => {
    const store = open();
    const project = store.createProject({ name: 'Transfer' });
    const fromClaude = captureMessage(store, {
      projectId: project.id,
      clientId: 'claude-desktop',
      role: 'assistant',
      text: 'CB-XFER-CLAUDE-MARKER',
      captureMethod: 'manual',
      confirm: true,
    });
    const claude = store.createMcpCredential({
      clientId: 'claude-desktop',
      label: 'Claude Desktop',
      projectIds: [project.id],
    });
    const cursor = store.createMcpCredential({
      clientId: 'cursor',
      label: 'Cursor',
      projectIds: [project.id],
    });
    const cursorSession = activateManual(store, project.id, 'cursor', [fromClaude.id], []);
    const toCursor = tool(store, cursor.token, 'get_project_context', { sessionId: cursorSession.id }) as {
      delivery: string;
      messages: { sourceClient: string; authorizationStatus: string }[];
    };
    expect(toCursor.delivery).toContain('CB-XFER-CLAUDE-MARKER');
    expect(toCursor.messages).toEqual([
      expect.objectContaining({
        sourceClient: 'claude-desktop',
        authorizationStatus: 'approved',
      }),
    ]);
    expect(getContextSession(store, cursorSession.id).retrievalRecorded).toBe(true);
    const cursorDraft = tool(store, cursor.token, 'save_interaction_draft', {
      sessionId: cursorSession.id,
      role: 'assistant',
      text: 'CB-XFER-CURSOR-MARKER',
    }) as { id: string; status: string };
    expect(cursorDraft.status).toBe('draft');
    expect(() =>
      tool(store, claude.token, 'get_project_context', { sessionId: cursorSession.id }),
    ).toThrow(/different application/);
    const approved = approveMessage(store, cursorDraft.id);
    expect(approved.text).toBe('CB-XFER-CURSOR-MARKER');
    expect(approved.sourceClient).toBe('cursor');
    const claudeSession = activateManual(store, project.id, 'claude-desktop', [approved.id], []);
    const toClaude = tool(store, claude.token, 'get_project_context', { sessionId: claudeSession.id }) as {
      delivery: string;
      messages: { sourceClient: string; authorizationStatus: string }[];
    };
    expect(toClaude.delivery).toContain('CB-XFER-CURSOR-MARKER');
    expect(toClaude.messages).toEqual([
      expect.objectContaining({
        sourceClient: 'cursor',
        authorizationStatus: 'approved',
      }),
    ]);
    expect(getContextSession(store, claudeSession.id).retrievalRecorded).toBe(true);
    closeContextSession(store, cursorSession.id);
    closeContextSession(store, claudeSession.id);
    expect(() => tool(store, cursor.token, 'get_project_context', { sessionId: cursorSession.id })).toThrow(
      /no longer retrieve/,
    );
    expect(() => tool(store, claude.token, 'get_project_context', { sessionId: claudeSession.id })).toThrow(
      /no longer retrieve/,
    );
    store.close();
  });

  it('keeps application sessions isolated across repeated switches', () => {
    const store = open();
    const project = store.createProject({ name: 'Switching' });
    const cursorOnly = captureMessage(store, {
      projectId: project.id,
      clientId: 'cursor',
      role: 'assistant',
      text: 'CURSOR-ONLY-MARKER',
      captureMethod: 'manual',
      confirm: true,
    });
    const claudeOnly = captureMessage(store, {
      projectId: project.id,
      clientId: 'claude-desktop',
      role: 'assistant',
      text: 'CLAUDE-ONLY-MARKER',
      captureMethod: 'manual',
      confirm: true,
    });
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
    const cursorSession = activateManual(store, project.id, 'cursor', [cursorOnly.id], []);
    const claudeSession = activateManual(store, project.id, 'claude-desktop', [claudeOnly.id], []);
    expect(getContextSession(store, cursorSession.id).messageIds).toEqual([cursorOnly.id]);
    expect(getContextSession(store, claudeSession.id).messageIds).toEqual([claudeOnly.id]);

    const switchOnce = () => {
      const cursorActive = tool(store, cursor.token, 'get_active_session', {}) as {
        sessions: { id: string; targetClientId: string }[];
      };
      const claudeActive = tool(store, claude.token, 'get_active_session', {}) as {
        sessions: { id: string; targetClientId: string }[];
      };
      expect(cursorActive.sessions.map((session) => session.id)).toEqual([cursorSession.id]);
      expect(claudeActive.sessions.map((session) => session.id)).toEqual([claudeSession.id]);
      expect(cursorActive.sessions.every((session) => session.targetClientId === 'cursor')).toBe(true);
      expect(claudeActive.sessions.every((session) => session.targetClientId === 'claude-desktop')).toBe(true);
      const toCursor = tool(store, cursor.token, 'get_project_context', { sessionId: cursorSession.id }) as {
        delivery: string;
      };
      const toClaude = tool(store, claude.token, 'get_project_context', { sessionId: claudeSession.id }) as {
        delivery: string;
      };
      expect(toCursor.delivery).toContain('CURSOR-ONLY-MARKER');
      expect(toClaude.delivery).toContain('CLAUDE-ONLY-MARKER');
      expect(toCursor.delivery).not.toContain('CLAUDE-ONLY-MARKER');
      expect(toClaude.delivery).not.toContain('CURSOR-ONLY-MARKER');
      expect(() => tool(store, cursor.token, 'get_project_context', { sessionId: claudeSession.id })).toThrow(
        /different application/,
      );
      expect(() => tool(store, claude.token, 'get_project_context', { sessionId: cursorSession.id })).toThrow(
        /different application/,
      );
    };
    switchOnce();
    switchOnce();
    switchOnce();
    closeContextSession(store, cursorSession.id);
    expect(() => tool(store, cursor.token, 'get_project_context', { sessionId: cursorSession.id })).toThrow(
      /no longer retrieve/,
    );
    expect(
      (tool(store, claude.token, 'get_project_context', { sessionId: claudeSession.id }) as {
        delivery: string;
      }).delivery,
    ).toContain('CLAUDE-ONLY-MARKER');
    const cursorAgain = activateManual(store, project.id, 'cursor', [cursorOnly.id], []);
    expect(cursorAgain.id).not.toBe(cursorSession.id);
    expect(
      (tool(store, cursor.token, 'get_project_context', { sessionId: cursorAgain.id }) as {
        delivery: string;
      }).delivery,
    ).toContain('CURSOR-ONLY-MARKER');
    expect(() => tool(store, claude.token, 'get_project_context', { sessionId: cursorAgain.id })).toThrow(
      /different application/,
    );
    store.close();
  });

  it('refuses an invalid conversation link and stores a documented one', () => {
    const store = open();
    const project = store.createProject({ name: 'Links' });
    expect(() =>
      createBinding(store, {
        projectId: project.id,
        clientId: 'claude-desktop',
        label: 'Bad',
        externalRef: 'not-a-chat',
      }),
    ).toThrow(/Claude Desktop chat URL/);
    expect(() =>
      createBinding(store, {
        projectId: project.id,
        clientId: 'claude-desktop',
        label: 'Bad host',
        externalRef: 'https://example.com/chat/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
      }),
    ).toThrow(/Claude Desktop chat URL/);
    const claude = createBinding(store, {
      projectId: project.id,
      clientId: 'claude-desktop',
      label: 'Claude chat',
      externalRef: 'https://claude.ai/chat/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
    });
    expect(claude.externalRef).toBe('aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee');
    expect(() =>
      createBinding(store, {
        projectId: project.id,
        clientId: 'claude-desktop',
        label: 'Same chat',
        externalRef: 'claude://claude.ai/chat/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
      }),
    ).toThrow(/already bound/);
    const stale = markBindingStale(store, claude.id);
    expect(stale.staleAt).toBeTruthy();
    expect(() => confirmBinding(store, claude.id)).toThrow(/stale/);
    expect(() =>
      createBinding(store, {
        projectId: project.id,
        clientId: 'claude-desktop',
        label: 'Stale duplicate',
        externalRef: 'https://claude.ai/chat/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
      }),
    ).toThrow(/already bound/);
    const memory = captureMessage(store, {
      projectId: project.id,
      clientId: 'claude-desktop',
      role: 'user',
      text: 'stale binding check',
      captureMethod: 'manual',
      confirm: true,
    });
    const session = activateManual(store, project.id, 'claude-desktop', [memory.id], []);
    expect(() => attachSessionBinding(store, session.id, claude.id)).toThrow(/stale/);
    const replaced = updateBinding(store, claude.id, {
      externalRef: 'https://claude.ai/chat/bbbbbbbb-cccc-dddd-eeee-ffffffffffff',
    });
    expect(replaced.staleAt).toBeNull();
    expect(replaced.verificationStatus).toBe('unverified');
    confirmBinding(store, claude.id);
    attachSessionBinding(store, session.id, claude.id);
    setSessionCapture(store, session.id, true);
    markBindingStale(store, claude.id);
    expect(() =>
      recordSessionCapture(store, {
        sessionId: session.id,
        bindingId: claude.id,
        role: 'assistant',
        text: 'should not store',
        complete: true,
      }),
    ).toThrow(/stale/);
    const chatgpt = createBinding(store, {
      projectId: project.id,
      clientId: 'chatgpt',
      label: 'ChatGPT chat',
      externalRef: 'codex://threads/thread-1',
    });
    expect(chatgpt.externalRef).toBe('thread-1');
    const chatgptWeb = createBinding(store, {
      projectId: project.id,
      clientId: 'chatgpt',
      label: 'ChatGPT web chat',
      externalRef: 'https://chatgpt.com/c/thread-web-1',
    });
    expect(chatgptWeb.externalRef).toBe('thread-web-1');
    const grok = createBinding(store, {
      projectId: project.id,
      clientId: 'grok',
      label: 'Grok chat',
      externalRef: 'https://grok.com/chat/grok-thread-1',
    });
    expect(grok.externalRef).toBe('grok-thread-1');
    expect(() =>
      createBinding(store, {
        projectId: project.id,
        clientId: 'grok',
        label: 'Grok title',
        externalRef: 'Project notes',
      }),
    ).toThrow(/grok.com/);
    store.close();
  });
});

function credential(store: ContextStore, projectId: string) {
  return store.createMcpCredential({
    clientId: 'cursor',
    label: 'Cursor',
    projectIds: [projectId],
  });
}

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
