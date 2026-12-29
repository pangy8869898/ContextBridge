import { startServer } from '../src/server.js';
import { main } from '../src/cli.js';
import { cpSync, symlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { MAX_PACKET_BYTES } from '@contextbridge/protocol';
import { expect, it, onTestFinished } from 'vitest';
import { previewChatGPT, importChatGPT } from '../src/chatgpt-import.js';
import {
  approveMessage,
  createContextSession,
  listMemory,
  listConversations,
  reviewContext,
  selectSessionClient,
} from '../src/memory.js';
import { ContextStore } from '../src/store.js';
import { tempDir } from './helpers.js';

function setup() {
  const store = ContextStore.open(tempDir());
  onTestFinished(() => store.close());
  const projectId = store.createProject({ name: 'A' }).id;
  const dir = tempDir();
  cpSync(path.join(import.meta.dirname, 'fixtures/chatgpt'), dir, { recursive: true });
  const preview = (files = [dir]) => previewChatGPT(store, projectId, files);
  const save = (hash: string, ids: string[], ack = false) =>
    importChatGPT(store, projectId, [dir], hash, ids, true, ack);
  const drafts = () => listMemory(store, { projectId, status: 'draft' });
  return { store, projectId, dir, preview, save, drafts };
}
it('previews without writes, isolates drafts, and delivers approved original text to Cursor', () => {
  const { store, projectId, preview, save, drafts } = setup();
  const other = store.createProject({ name: 'B' }).id;
  const { items, projectName, previewId } = preview();
  expect(projectName).toBe('Survey');
  expect(items.map((i) => i.kind)).toEqual(['chat', 'instructions', 'file']);
  expect(items[1]?.messages[0]?.text).toBe('Keep weights.\n');
  expect(drafts()).toEqual([]);
  expect(listMemory(store, { projectId })).toEqual([]);
  const result = save(previewId, ['1', '3']);
  expect(drafts()).toHaveLength(3);
  expect(
    drafts().every((m) => m.sourceClient === 'chatgpt' && m.captureMethod === 'chatgpt_import'),
  ).toBe(true);
  expect(listMemory(store, { projectId: other, status: 'draft' })).toEqual([]);
  expect(listMemory(store, { projectId })).toEqual([]);
  const id = result.messageIds[1]!;
  const record = approveMessage(store, id);
  expect(record.text).toBe('  Stratify by region.\n');
  expect(save(previewId, ['1', '3'])).toEqual(result);
  expect(
    listConversations(store, projectId)
      .map((c) => c.title)
      .sort(),
  ).toEqual(['Survey design', 'notes.txt']);
  expect(record.contentSha256).toMatch(/^[0-9a-f]{64}$/);
  expect(listMemory(store, { projectId })).toEqual([record]);
  expect(listMemory(store, { projectId: other })).toEqual([]);
  const sessionId = createContextSession(store, { projectId, ttlSeconds: 600 }).id;
  selectSessionClient(store, { sessionId, clientId: 'cursor' });
  expect(
    reviewContext(store, { sessionId, mode: 'manual', messageIds: [id] }).preview.delivery,
  ).toBe(record.text);
});
it('requires fresh review and acknowledgement before any writes', () => {
  const { dir, preview, save, drafts } = setup();
  const original = preview();
  writeFileSync(path.join(dir, 'notes.txt'), 'review@synthetic.invalid');
  expect(() => save(original.previewId, ['3'], true)).toThrow(/Preview/);
  const { previewId } = preview();
  expect(() => save(previewId, ['2', '3'])).toThrow(/privacy/);
  expect(drafts()).toEqual([]);
  save(previewId, ['2', '3'], true);
  expect(drafts()).toHaveLength(2);
});
it('rejects truncated, unknown, cyclic and oversized input', () => {
  const { dir, preview } = setup();
  for (const bad of [
    '[{',
    '{}',
    '[{"title":"a","current_node":"x","mapping":{"x":{"parent":"x","message":{"author":{"role":"system"}}}}}]',
    'x'.repeat(MAX_PACKET_BYTES + 1),
  ]) {
    writeFileSync(path.join(dir, 'conversations.json'), bad);
    expect(() => preview()).toThrow();
  }
});
it('refuses traversal, symlinks and private inputs', () => {
  const { dir, preview } = setup();
  symlinkSync(path.join(dir, 'notes.txt'), path.join(dir, 'link.txt'));
  expect(() => preview()).toThrow();
  for (const name of [
    '../notes.txt',
    '.codex/session.txt',
    '.claude/x.md',
    '.grok/a.txt',
    'cookies.txt',
    'tokens.txt',
    'session.txt',
  ]) {
    expect(() => preview([dir + '/' + name])).toThrow(/refused|Unsafe|non-private/);
  }
});
it('cannot acknowledge away an access token', () => {
  const { dir, preview, save } = setup();
  writeFileSync(path.join(dir, 'notes.txt'), 'access_token=syntheticSampleOnly');
  expect(() => save(preview().previewId, ['3'], true)).toThrow(/credentials/);
});
it('previews and imports with repeated CLI selections', () => {
  const { dir, store, projectId, drafts } = setup();
  const run = (...args: string[]) => {
    let out = '';
    const code = main(
      ['chatgpt', ...args, '--project', projectId, '--storage', store.storageRoot, '--path', dir],
      { stdout: (s) => (out = s), stderr: (s) => (out = s) },
    );
    expect(code, out).toBe(0);
    return JSON.parse(out) as { previewId: string; messageIds: string[] };
  };
  const { previewId } = run('preview');
  expect(
    run('import', '--preview', previewId, '--item', '2', '--item', '3', '--confirm').messageIds,
  ).toHaveLength(2);
  expect(drafts()).toHaveLength(2);
});
it('uses the native loopback API with a project-bound preview', async () => {
  const { dir, store, projectId, drafts } = setup();
  const server = await startServer(store, { port: 0 });
  try {
    const post = (action: string, extra: object, headers: Record<string, string> = {}) =>
      fetch('http://127.0.0.1:' + server.port + '/api/v1/chatgpt/' + action, {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + server.token,
          'Content-Type': 'application/json',
          ...headers,
        },
        body: JSON.stringify({ projectId, paths: [dir], ...extra }),
      });
    expect((await post('preview', {}, { Origin: 'http://127.0.0.1:' + server.port })).status).toBe(
      403,
    );
    const response = await post('preview', {});
    expect(response.status).toBe(200);
    const { previewId } = (await response.json()) as { previewId: string };
    const selection = { previewId, itemIds: ['2'], confirm: true };
    expect(
      (await post('import', { ...selection, projectId: store.createProject({ name: 'B' }).id })).ok,
    ).toBe(false);
    expect(drafts()).toEqual([]);
    expect((await post('import', selection)).status).toBe(200);
    expect(drafts()[0]?.text).toBe('Keep weights.\n');
  } finally {
    await server.close();
  }
});
