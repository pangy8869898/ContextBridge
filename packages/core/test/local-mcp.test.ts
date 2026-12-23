import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';
import { ContextStore, startServer } from '../src/index.js';
import { main } from '../src/cli.js';
import { syncLaunchers } from '../src/local-mcp.js';
import { tempDir } from './helpers.js';

it('changes only confirmed local scopes with original tokens over loopback', async () => {
  const root = tempDir();
  const store = ContextStore.open(root);
  const running = await startServer(store, { port: 0, log: () => {} });
  try {
    const base = 'http://127.0.0.1:' + running.port;
    const old = store.createProject({ name: 'Original' });
    const make = (clientId: string) => {
      const value = store.createMcpCredential({ clientId, label: clientId, projectIds: [old.id] });
      writeFileSync(
        path.join(root, 'config', clientId + '-mcp.env'),
        'CONTEXTBRIDGE_MCP_TOKEN=' + value.token,
        { mode: 0o600 },
      );
      return value;
    };
    const cursor = make('cursor'),
      chat = make('chatgpt');
    const project = store.createProject({ name: 'Shared' });
    const post = (url: string, token: string, body: unknown) =>
      fetch(base + url, {
        method: 'POST',
        headers: {
          authorization: 'Bearer ' + token,
          'content-type': 'application/json',
          accept: 'application/json, text/event-stream',
        },
        body: JSON.stringify(body),
      });
    const list = async (token: string) => {
      const res = await post('/mcp', token, {
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: { name: 'list_projects', arguments: {} },
      });
      expect(res.status).toBe(200);
      return JSON.parse((await res.json()).result.content[0].text).projects.map(
        (p: { id: string }) => p.id,
      );
    };
    const route = '/api/v1/mcp-clients/' + cursor.credential.id.replaceAll('-', '%2D') + '/grant-project';
    const body = { projectId: project.id, localClient: 'cursor', confirm: true };
    expect(await list(cursor.token)).toEqual([old.id]);
    expect(await list(chat.token)).toEqual([old.id]);
    expect((await post(route, cursor.token, body)).status).toBe(401);
    expect((await post(route, running.token, { ...body, confirm: false })).ok).toBe(false);
    expect((await post(route, running.token, { ...body, localClient: 'chatgpt' })).ok).toBe(false);
    expect((await post(route, running.token, body)).status).toBe(200);
    const cli = (action: string, client: string) =>
      main(
        [
          '--storage',
          root,
          'mcp-client',
          action,
          '--client',
          client,
          '--project',
          project.id,
          '--confirm',
        ],
        { stdout: () => {}, stderr: () => {} },
      );
    expect(cli('grant-project', 'chatgpt')).toBe(0);
    for (const c of [cursor, chat]) expect(await list(c.token)).toContain(project.id);
    expect(cli('revoke-project', 'cursor')).toBe(0);
    expect(await list(cursor.token)).toEqual([old.id]);
    expect(await list(chat.token)).toContain(project.id);
    expect(
      main(
        [
          '--storage',
          root,
          'mcp-client',
          'revoke-project',
          cursor.credential.id,
          '--project',
          old.id,
          '--confirm',
        ],
        { stdout: () => {}, stderr: () => {} },
      ),
    ).toBe(0);
    expect(await list(cursor.token)).toEqual([]);
    expect(() => store.setMcpProject(chat.credential.id, 'missing', true)).toThrow(/not found/);
    store.revokeMcpCredential(cursor.credential.id);
    for (const grant of [true, false])
      expect(() => store.setMcpProject(cursor.credential.id, project.id, grant)).toThrow(/revoked/);
  } finally {
    await running.close();
    store.close();
  }
});

it('previews and synchronizes global launchers without changing other servers', () => {
  const home = tempDir(),
    storage = path.join(home, '.contextbridge');
  const cli = path.join(storage, 'runtime/packages/core/dist/cli.js');
  mkdirSync(path.dirname(cli), { recursive: true });
  writeFileSync(cli, '');
  const cursor = path.join(home, '.cursor/mcp.json'),
    codex = path.join(home, '.codex/config.toml');
  for (const f of [cursor, codex]) mkdirSync(path.dirname(f));
  writeFileSync(cursor, JSON.stringify({ mcpServers: { other: { command: 'keep' } } }));
  const initial =
    'model = "keep"\n[mcp_servers.contextbridge]\nargs = ["old"]\n[mcp_servers.contextbridge.env]\nX = "old"\n[mcp_servers.other]\ncommand = "keep"\n';
  writeFileSync(codex, initial);
  expect(syncLaunchers(storage, false, home).changed).toHaveLength(2);
  expect(readFileSync(codex, 'utf8')).toBe(initial);
  syncLaunchers(storage, true, home);
  const servers = JSON.parse(readFileSync(cursor, 'utf8')).mcpServers;
  expect(servers.other.command).toBe('keep');
  expect(servers.contextbridge.args[0]).toBe(cli);
  const result = readFileSync(codex, 'utf8');
  expect(result).toContain(cli);
  expect(result).toContain('[mcp_servers.other]\ncommand = "keep"');
  expect(result).not.toContain('"old"');
  expect(syncLaunchers(storage, false, home).changed).toEqual([]);
});
