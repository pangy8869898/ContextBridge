import { expect, it } from 'vitest';
import { ContextStore, startServer } from '../src/index.js';
import {
  activateContextSession,
  approveMessage,
  autoShare,
  createContextSession,
  listMemory,
  reviewContext,
  selectSessionClient,
} from '../src/memory.js';
import { tempDir } from './helpers.js';

async function fixture() {
  const root = tempDir();
  const store = ContextStore.open(root);
  const projectId = store.createProject({ name: 'Shared' }).id;
  const other = store.createProject({ name: 'Private' }).id;
  const client = (clientId: string) =>
    store.createMcpCredential({ clientId, label: clientId, projectIds: [projectId] });
  const cursor = client('cursor'),
    chat = client('chatgpt');
  const server = await startServer(store, { port: 0, log: () => {} });
  const post = (path: string, body: unknown, token = server.token) =>
    fetch('http://127.0.0.1:' + server.port + path, {
      method: 'POST',
      headers: {
        authorization: 'Bearer ' + token,
        accept: 'application/json, text/event-stream',
        'content-type': 'application/json',
      },
      body: JSON.stringify(body),
    });
  const mode = (autoShare: boolean, token = server.token) =>
    post('/api/v1/projects/' + projectId + '/shared-memory', { autoShare, confirm: true }, token);
  async function call(who: typeof cursor, name: string, args: object) {
    const response = await post(
      '/mcp',
      { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } },
      who.token,
    );
    const body = await response.json();
    if (body.error) throw new Error(body.error.message);
    const text = body.result.content[0].text;
    if (body.result.isError) throw new Error(text);
    return JSON.parse(text);
  }
  const save = (who: typeof cursor, text: string, id = projectId) =>
    call(who, 'save_interaction_draft', { projectId: id, text, role: 'assistant' });
  const read = (who: typeof cursor, id = projectId) =>
    call(who, 'get_project_context', { projectId: id });
  const close = async () => {
    await server.close();
    store.close();
  };
  const activity = (id: string, token = server.token) =>
    fetch('http://127.0.0.1:' + server.port + '/api/v1/projects/' + id + '/mcp-activity', {
      headers: { authorization: 'Bearer ' + token },
    });
  return { store, root, projectId, other, cursor, chat, post, mode, call, save, read, close, activity };
}

it('shares both ways from zero records without sessions and enforces scope on every call', async () => {
  const { store, root, projectId, other, cursor, chat, mode, call, save, read, close } =
    await fixture();
  try {
    expect((await mode(true, cursor.token)).status).toBe(401);
    expect((await mode(true)).ok).toBe(true);
    expect((await read(chat)).messages).toEqual([]);
    for (const [writer, reader, marker] of [
      [cursor, chat, 'CursorBlue'],
      [chat, cursor, 'ChatGreen'],
    ] as const) {
      expect((await save(writer, marker)).status).toBe('approved');
      expect((await read(reader)).delivery).toContain(marker);
      expect(
        (await call(reader, 'search_project_memory', { projectId, query: marker })).delivery,
      ).toContain(marker);
      await expect(read(writer, other)).rejects.toThrow('PROJECT_SCOPE');
      await expect(save(writer, 'denied', other)).rejects.toThrow('PROJECT_SCOPE');
    }
    expect(listMemory(store, { projectId: other, status: 'draft' })).toEqual([]);
    expect((await save(cursor, 'token sk-abcdefghijklmnopqrstuvwxyz')).status).toBe('draft');
    expect((await read(chat)).delivery).not.toContain('sk-');
    store.setMcpProject(cursor.credential.id, projectId, false);
    await expect(read(cursor)).rejects.toThrow('PROJECT_SCOPE');
    await expect(save(cursor, 'denied')).rejects.toThrow('PROJECT_SCOPE');
    expect((await read(chat)).delivery).toContain('CursorBlue');
  } finally {
    await close();
  }
  const reopened = ContextStore.open(root);
  try {
    expect(autoShare(reopened, projectId)).toBe(true);
    expect(autoShare(reopened, other)).toBe(false);
  } finally {
    reopened.close();
  }
});

it('allows empty activation and a first draft while keeping reviewed selection private', async () => {
  const { store, projectId, cursor, chat, call, save, read, post, mode, close } = await fixture();
  const activate = (clientId: string, messageIds: string[]) => {
    const sessionId = createContextSession(store, { projectId }).id;
    selectSessionClient(store, { sessionId, clientId });
    reviewContext(store, { sessionId, mode: 'manual', messageIds });
    activateContextSession(store, sessionId, true);
    return sessionId;
  };
  try {
    const draft = await save(cursor, 'First draft');
    expect(draft.status).toBe('draft');
    expect((await read(chat)).messages).toEqual([]);
    const sessionId = activate('chatgpt', []);
    expect(
      (
        await call(chat, 'save_interaction_draft', {
          sessionId,
          role: 'assistant',
          text: 'Second draft',
        })
      ).status,
    ).toBe('draft');
    approveMessage(store, draft.id);
    await expect(read(chat)).rejects.toThrow('SESSION_REQUIRED');
    expect(JSON.stringify(await call(chat, 'get_project_context', { sessionId }))).not.toContain(
      'First draft',
    );
    const reviewed = activate('chatgpt', [draft.id]);
    expect((await call(chat, 'get_project_context', { sessionId: reviewed })).delivery).toContain(
      'First draft',
    );
    const note = async (text: string) =>
      (
        await post('/api/v1/projects/' + projectId + '/notes', {
          text,
          confirm: true,
          clientId: 'cursor',
        })
      ).json();
    expect((await note('manual note')).authorizationStatus).toBe('draft');
    await mode(true);
    expect((await note('shared note')).authorizationStatus).toBe('approved');
    expect((await read(chat)).delivery).not.toContain('manual note');
    await mode(false);
    await expect(read(chat)).rejects.toThrow('SESSION_REQUIRED');
  } finally {
    await close();
  }
});

it('reports only successful project memory reads and writes to the local dashboard', async () => {
  const { projectId, other, cursor, chat, activity, mode, save, read, close } = await fixture();
  try {
    expect((await activity(projectId, cursor.token)).status).toBe(401);
    expect((await activity('missing')).status).toBe(404);
    expect(await (await activity(projectId)).json()).toEqual([]);
    await mode(true);
    await save(cursor, 'Private marker');
    await read(chat);
    await expect(read(cursor, other)).rejects.toThrow('PROJECT_SCOPE');
    expect(await (await activity(other)).json()).toEqual([]);
    const time = expect.stringMatching(/^\d{4}-.*Z$/);
    expect(await (await activity(projectId)).json()).toEqual([
      { clientId: 'chatgpt', lastReadAt: time, lastWriteAt: null },
      { clientId: 'cursor', lastReadAt: null, lastWriteAt: time },
    ]);
    await read(cursor);
    expect((await (await activity(projectId)).json())[1]).toEqual({
      clientId: 'cursor', lastReadAt: time, lastWriteAt: time,
    });
  } finally { await close(); }
});
