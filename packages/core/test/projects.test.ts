import { mkdirSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { dispatchMcp } from '../src/mcp.js';
import {
  activateContextSession,
  approveMessage,
  archiveProject,
  captureMessage,
  createBinding,
  createContextSession,
  diagnostics,
  listMemory,
  listWorkspaces,
  replaceWorkspace,
  restoreProject,
  reviewContext,
  saveInteractionDraft,
  selectSessionClient,
} from '../src/memory.js';
import { ContextBridgeError, ContextStore, startServer } from '../src/index.js';
import { tempDir } from './helpers.js';

const ACCEPT = 'application/json, text/event-stream';

describe('project management and recorded MCP activity', () => {
  it('rejects an invalid name, keeps duplicate names isolated, and persists across reopen', () => {
    const root = path.join(tempDir(), 'storage');
    const store = ContextStore.open(root);
    expect(() => store.createProject({ name: '   ' })).toThrow(ContextBridgeError);
    expect(() => store.createProject({ name: 'x'.repeat(201) })).toThrow(/1 to 200/);
    const first = store.createProject({ name: 'Shared name' });
    const second = store.createProject({ name: 'Shared name' });
    expect(first.id).not.toBe(second.id);
    captureMessage(store, {
      projectId: first.id,
      clientId: 'chatgpt',
      role: 'user',
      text: 'only first project',
      captureMethod: 'manual',
      confirm: true,
    });
    expect(listMemory(store, { projectId: second.id })).toEqual([]);
    expect(listMemory(store, { projectId: first.id }).map((item) => item.text)).toEqual([
      'only first project',
    ]);
    store.close();
    const again = ContextStore.open(root);
    expect(again.getProject(first.id).name).toBe('Shared name');
    expect(listMemory(again, { projectId: first.id }).map((item) => item.text)).toEqual([
      'only first project',
    ]);
    again.close();
  });

  it('archives and restores a project without granting a new credential', () => {
    const store = ContextStore.open(path.join(tempDir(), 'storage'));
    const existing = store.createProject({ name: 'Existing' });
    const credential = store.createMcpCredential({
      clientId: 'cursor',
      label: 'Cursor',
      projectIds: [existing.id],
    });
    const created = store.createProject({ name: 'Later' });
    expect(store.listMcpCredentials()).toHaveLength(1);
    expect(store.listMcpCredentials()[0]?.projectIds).toEqual([existing.id]);
    expect(store.listMcpCredentials()[0]?.projectIds).not.toContain(created.id);
    archiveProject(store, created.id);
    expect(store.getProject(created.id).archivedAt).toBeTruthy();
    expect(() =>
      captureMessage(store, {
        projectId: created.id,
        clientId: 'chatgpt',
        role: 'user',
        text: 'blocked',
        captureMethod: 'manual',
        confirm: true,
      }),
    ).toThrow(/archived/);
    restoreProject(store, created.id);
    expect(store.getProject(created.id).archivedAt).toBeNull();
    const restored = captureMessage(store, {
      projectId: created.id,
      clientId: 'chatgpt',
      role: 'user',
      text: 'after restore',
      captureMethod: 'manual',
      confirm: true,
    });
    expect(restored.text).toBe('after restore');
    expect(credential.credential.projectIds).toEqual([existing.id]);
    store.close();
  });

  it('lists drafts separately and keeps them unshared until approval', () => {
    const store = ContextStore.open(path.join(tempDir(), 'storage'));
    const project = store.createProject({ name: 'Drafts' });
    const approved = captureMessage(store, {
      projectId: project.id,
      clientId: 'chatgpt',
      role: 'user',
      text: 'approved note',
      captureMethod: 'clipboard',
      confirm: true,
    });
    const session = createContextSession(store, { projectId: project.id, ttlSeconds: 3600 });
    selectSessionClient(store, { sessionId: session.id, clientId: 'cursor' });
    reviewContext(store, { sessionId: session.id, mode: 'manual', messageIds: [approved.id], fileIds: [] });
    activateContextSession(store, session.id, true);
    const cursor = store.createMcpCredential({
      clientId: 'cursor',
      label: 'Cursor',
      projectIds: [project.id],
    });
    const principal = store.authenticateMcp(cursor.token);
    if (!principal) throw new Error('missing principal');
    const draft = saveInteractionDraft(store, principal, {
      sessionId: session.id,
      role: 'assistant',
      text: 'draft only',
    });
    expect(listMemory(store, { projectId: project.id }).map((item) => item.id)).toEqual([approved.id]);
    expect(listMemory(store, { projectId: project.id, status: 'draft' }).map((item) => item.text)).toEqual([
      'draft only',
    ]);
    expect(draft.authorizationStatus).toBe('draft');
    const approvedDraft = approveMessage(store, draft.id);
    expect(approvedDraft.text).toBe('draft only');
    expect(approvedDraft.authorizationStatus).toBe('approved');
    expect(listMemory(store, { projectId: project.id, status: 'draft' })).toEqual([]);
    store.close();
  });

  it('records an authenticated handshake without storing the token, and names the active project', () => {
    const store = ContextStore.open(path.join(tempDir(), 'storage'));
    const project = store.createProject({ name: 'Named project' });
    const message = captureMessage(store, {
      projectId: project.id,
      clientId: 'chatgpt',
      role: 'user',
      text: 'session note',
      captureMethod: 'manual',
      confirm: true,
    });
    const cursor = store.createMcpCredential({
      clientId: 'cursor',
      label: 'Cursor',
      projectIds: [project.id],
    });
    expect(diagnostics(store).mcp.handshakeObserved).toBe(false);
    expect(diagnostics(store).mcp.chatgpt).toBe('unverified');
    const principal = store.authenticateMcp(cursor.token);
    if (!principal) throw new Error('missing principal');
    const handshake = dispatchMcp({
      store,
      principal,
      rawBody: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'test', version: '0' } },
      }),
      headers: { accept: ACCEPT },
    });
    expect(handshake.status).toBe(200);
    expect(JSON.stringify(handshake.body)).toMatch(/get_active_session/);
    expect(JSON.stringify(handshake.body)).toMatch(/another application/);
    expect(JSON.stringify(handshake.body)).toMatch(/does not submit messages/);
    const afterHandshake = diagnostics(store);
    expect(afterHandshake.mcp.handshakeObserved).toBe(true);
    expect(afterHandshake.mcp.cursor).toBe('connected');
    expect(afterHandshake.clients.find((item) => item.clientId === 'cursor')).toEqual(
      expect.objectContaining({
        credentialValid: true,
        projectAuthorized: true,
        toolsDiscovered: false,
        activeSession: false,
        retrievalRecorded: false,
      }),
    );
    expect(JSON.stringify(afterHandshake)).not.toContain(cursor.token);
    const idle = call(store, cursor.token, 'get_active_session', {});
    expect(idle.sessions).toEqual([]);
    expect(String(idle.note)).toMatch(/No active session/);
    const session = createContextSession(store, { projectId: project.id, ttlSeconds: 3600 });
    selectSessionClient(store, { sessionId: session.id, clientId: 'cursor' });
    reviewContext(store, { sessionId: session.id, mode: 'manual', messageIds: [message.id], fileIds: [] });
    activateContextSession(store, session.id, true);
    const active = call(store, cursor.token, 'get_active_session', {}) as {
      sessions: { id: string; projectName: string }[];
    };
    expect(active.sessions).toEqual([
      expect.objectContaining({ id: session.id, projectName: 'Named project' }),
    ]);
    store.close();
  });

  it('keeps native ChatGPT and Cursor associations isolated and persistent', async () => {
    const root = path.join(tempDir(), 'storage');
    const firstFolder = path.join(tempDir(), 'cursor-a');
    const secondFolder = path.join(tempDir(), 'cursor-b');
    mkdirSync(firstFolder, { recursive: true });
    mkdirSync(secondFolder, { recursive: true });
    const store = ContextStore.open(root);
    const first = store.createProject({ name: 'Native A' });
    const second = store.createProject({ name: 'Native B' });
    replaceWorkspace(store, {
      projectId: first.id,
      clientId: 'chatgpt',
      externalRef: 'name:Disposable A',
      title: 'Disposable A',
    });
    replaceWorkspace(store, {
      projectId: first.id,
      clientId: 'cursor',
      externalRef: firstFolder,
      title: 'cursor-a',
    });
    replaceWorkspace(store, {
      projectId: second.id,
      clientId: 'chatgpt',
      externalRef: 'name:Disposable B',
      title: 'Disposable B',
    });
    replaceWorkspace(store, {
      projectId: second.id,
      clientId: 'cursor',
      externalRef: secondFolder,
      title: 'cursor-b',
    });
    expect(() =>
      replaceWorkspace(store, {
        projectId: second.id,
        clientId: 'cursor',
        externalRef: firstFolder,
        title: 'cursor-a',
      }),
    ).toThrow(/another open project/);
    expect(() =>
      replaceWorkspace(store, {
        projectId: first.id,
        clientId: 'chatgpt',
        externalRef: 'thread-not-a-project',
        title: 'Wrong',
      }),
    ).toThrow(/project name/);
    createBinding(store, {
      projectId: first.id,
      clientId: 'chatgpt',
      label: 'Chat A',
      externalRef: 'thread-a',
    });
    expect(() =>
      createBinding(store, {
        projectId: second.id,
        clientId: 'chatgpt',
        label: 'Chat A again',
        externalRef: 'thread-a',
      }),
    ).toThrow(/another open project/);
    expect(listWorkspaces(store, first.id).map((item) => item.externalRef).sort()).toEqual(
      ['name:Disposable A', firstFolder].sort(),
    );
    expect(listWorkspaces(store, second.id).map((item) => item.title).sort()).toEqual([
      'Disposable B',
      'cursor-b',
    ]);
    store.close();
    const again = ContextStore.open(root);
    expect(listWorkspaces(again, first.id)).toHaveLength(2);
    expect(listWorkspaces(again, second.id)).toHaveLength(2);
    const running = await startServer(again, { port: 0, log: () => undefined });
    const listed = await fetchJson(
      running.port,
      running.token,
      'GET',
      `/api/v1/projects/${first.id}/workspaces`,
    );
    expect(listed.status).toBe(200);
    expect(JSON.parse(listed.body)).toHaveLength(2);
    await running.close();
    again.close();
  });

  it('refuses a duplicate conversation binding in the same project', () => {
    const store = ContextStore.open(path.join(tempDir(), 'storage'));
    const project = store.createProject({ name: 'Bindings' });
    createBinding(store, {
      projectId: project.id,
      clientId: 'chatgpt',
      label: 'Chat',
      externalRef: 'thread-1',
    });
    expect(() =>
      createBinding(store, {
        projectId: project.id,
        clientId: 'chatgpt',
        label: 'Again',
        externalRef: 'thread-1',
      }),
    ).toThrow(/already bound/);
    store.close();
  });

  it('restores a project over HTTP and refuses an unknown memory status', async () => {
    const store = ContextStore.open(path.join(tempDir(), 'storage'));
    const running = await startServer(store, { port: 0, log: () => undefined });
    const created = await fetchJson(running.port, running.token, 'POST', '/api/v1/projects', {
      name: 'HTTP project',
    });
    expect(created.status).toBe(201);
    const project = JSON.parse(created.body) as { id: string };
    const archived = await fetchJson(
      running.port,
      running.token,
      'POST',
      `/api/v1/projects/${project.id}/archive`,
    );
    expect(JSON.parse(archived.body).archivedAt).toBeTruthy();
    const restored = await fetchJson(
      running.port,
      running.token,
      'POST',
      `/api/v1/projects/${project.id}/restore`,
    );
    expect(restored.status).toBe(200);
    expect(JSON.parse(restored.body).archivedAt).toBeNull();
    const badStatus = await fetchJson(
      running.port,
      running.token,
      'GET',
      `/api/v1/projects/${project.id}/memory?status=packet`,
    );
    expect(badStatus.status).toBe(400);
    await running.close();
    store.close();
  });
});

function call(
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
    rawBody: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name, arguments: args },
    }),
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

async function fetchJson(
  port: number,
  token: string,
  method: string,
  pathName: string,
  body?: Record<string, unknown>,
): Promise<{ status: number; body: string }> {
  const response = await fetch(`http://127.0.0.1:${port}${pathName}`, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      ...(body ? { 'content-type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return { status: response.status, body: await response.text() };
}
