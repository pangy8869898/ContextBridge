import http from 'node:http';
import { statSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { main } from '../src/cli.js';
import { ContextStore, MAX_HTTP_BODY, startServer } from '../src/index.js';
import { tempDir } from './helpers.js';

describe('local HTTP API', () => {
  it('binds only 127.0.0.1 and rejects a bad host, origin, and missing token', async () => {
    const { store, port, token, address, close } = await listen();
    expect(address).toBe('127.0.0.1');
    expect(statSync(path.join(store.storageRoot, 'config', 'auth-token')).mode & 0o777).toBe(0o600);
    const health = await request(port, { method: 'GET', path: '/api/v1/health' });
    expect(health.status).toBe(200);
    expect(JSON.parse(health.body).bind).toBe('127.0.0.1');
    expect(JSON.parse(health.body).migration).toBe(11);
    expect(JSON.parse(health.body).runtime).toBe('0.1.0');
    const badHost = await request(port, {
      method: 'GET',
      path: '/api/v1/projects',
      host: 'example.com',
      token,
    });
    expect(badHost.status).toBe(400);
    expect(badHost.body).not.toContain(token);
    const foreign = await request(port, {
      method: 'GET',
      path: '/api/v1/projects',
      origin: 'https://evil.example',
      token,
    });
    expect(foreign.status).toBe(403);
    expect(foreign.headers['access-control-allow-origin']).toBeUndefined();
    const missing = await request(port, { method: 'GET', path: '/api/v1/projects' });
    expect(missing.status).toBe(401);
    const preflight = await request(port, {
      method: 'OPTIONS',
      path: '/api/v1/projects',
      origin: `http://127.0.0.1:${port}`,
    });
    expect(preflight.status).toBe(204);
    expect(preflight.headers['access-control-allow-origin']).toBe(`http://127.0.0.1:${port}`);
    const deniedPreflight = await request(port, {
      method: 'OPTIONS',
      path: '/api/v1/projects',
      origin: 'https://evil.example',
    });
    expect(deniedPreflight.status).toBe(403);
    expect(deniedPreflight.headers['access-control-allow-origin']).toBeUndefined();
    const huge = await request(port, {
      method: 'POST',
      path: '/api/v1/projects',
      token,
      body: `{"name":"${'x'.repeat(MAX_HTTP_BODY)}"}`,
    });
    expect(huge.status).toBe(413);
    await close();
  });

  it('matches the CLI store and requires privacy acknowledgement before confirm', async () => {
    const dir = tempDir();
    const projectRoot = path.join(dir, 'project');
    const { mkdirSync } = await import('node:fs');
    mkdirSync(projectRoot);
    const storage = path.join(dir, 'storage');
    const store = ContextStore.open(storage);
    const running = await startServer(store, { port: 0, log: () => undefined });
    const created = await request(running.port, {
      method: 'POST',
      path: '/api/v1/projects',
      token: running.token,
      body: JSON.stringify({ name: 'From HTTP', rootPath: projectRoot }),
    });
    expect(created.status).toBe(201);
    const project = JSON.parse(created.body) as { id: string };
    const lines: string[] = [];
    const code = main(['--storage', storage, '--json', 'project', 'list'], {
      stdout: (line) => lines.push(line),
      stderr: () => undefined,
    });
    expect(code).toBe(0);
    expect(lines.join('\n')).toContain(project.id);
    expect(store.listProjects().some((item) => item.id === project.id)).toBe(true);
    const packetResponse = await request(running.port, {
      method: 'POST',
      path: '/api/v1/packets',
      token: running.token,
      body: JSON.stringify({
        projectId: project.id,
        sourceClient: 'chatgpt',
        sourceRef: 'https://chatgpt.com/c/example',
        title: 'secret note',
        messages: [{ role: 'user', text: 'token sk-abcdefghijklmnopqrstuvwxyz' }],
      }),
    });
    expect(packetResponse.status).toBe(201);
    const packet = JSON.parse(packetResponse.body) as { id: string };
    const prepared = await request(running.port, {
      method: 'POST',
      path: '/api/v1/transfers',
      token: running.token,
      body: JSON.stringify({
        packetId: packet.id,
        destinationClientId: 'claude-code',
        destinationRoot: projectRoot,
      }),
    });
    expect(prepared.status).toBe(201);
    const transfer = JSON.parse(prepared.body) as { id: string };
    const unauthenticated = await request(running.port, {
      method: 'POST',
      path: `/api/v1/transfers/${transfer.id}/confirm`,
      body: JSON.stringify({ confirm: true, acknowledgeFindings: true }),
    });
    expect(unauthenticated.status).toBe(401);
    const blocked = await request(running.port, {
      method: 'POST',
      path: `/api/v1/transfers/${transfer.id}/confirm`,
      token: running.token,
      body: JSON.stringify({ confirm: true }),
    });
    expect(blocked.status).toBe(409);
    expect(JSON.parse(blocked.body).error.code).toBe('PRIVACY_REVIEW_REQUIRED');
    const confirmed = await request(running.port, {
      method: 'POST',
      path: `/api/v1/transfers/${transfer.id}/confirm`,
      token: running.token,
      body: JSON.stringify({ confirm: true, acknowledgeFindings: true }),
    });
    expect(confirmed.status).toBe(200);
    const page = await request(running.port, { method: 'GET', path: '/' });
    expect(page.status).toBe(200);
    expect(String(page.headers['set-cookie'])).toContain('HttpOnly');
    expect(page.body).not.toContain(running.token);
    const cookie = String(page.headers['set-cookie']).split(';')[0];
    const clients = await request(running.port, {
      method: 'GET',
      path: '/api/v1/clients',
      origin: `http://127.0.0.1:${running.port}`,
      headers: { cookie: cookie ?? '' },
    });
    expect(clients.status).toBe(200);
    expect(clients.body).toContain('claude-code');
    expect(clients.body).not.toContain(running.token);
    await running.close();
    store.close();
  });

  it('refuses a stale conversation binding over HTTP', async () => {
    const { store, port, token, close } = await listen();
    const created = await request(port, {
      method: 'POST',
      path: '/api/v1/projects',
      token,
      body: JSON.stringify({ name: 'Stale link' }),
    });
    expect(created.status).toBe(201);
    const project = JSON.parse(created.body) as { id: string };
    const bindingResponse = await request(port, {
      method: 'POST',
      path: '/api/v1/bindings',
      token,
      body: JSON.stringify({
        projectId: project.id,
        clientId: 'claude-desktop',
        label: 'Claude chat',
        externalRef: 'https://claude.ai/chat/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
      }),
    });
    expect(bindingResponse.status).toBe(201);
    const binding = JSON.parse(bindingResponse.body) as { id: string };
    const stale = await request(port, {
      method: 'POST',
      path: `/api/v1/bindings/${binding.id}/stale`,
      token,
      body: '{}',
    });
    expect(stale.status).toBe(200);
    expect(JSON.parse(stale.body).staleAt).toBeTruthy();
    const confirm = await request(port, {
      method: 'POST',
      path: `/api/v1/bindings/${binding.id}/confirm`,
      token,
      body: '{}',
    });
    expect(confirm.status).toBe(403);
    expect(JSON.parse(confirm.body).error.code).toBe('BINDING_STALE');
    expect(store.migrationVersion()).toBe(11);
    await close();
  });

  it('records handoff lifecycle, conversation checks, and cancellation over HTTP', async () => {
    const { store, port, token, close } = await listen();
    const created = await request(port, {
      method: 'POST',
      path: '/api/v1/projects',
      token,
      body: JSON.stringify({ name: 'Lifecycle' }),
    });
    const project = JSON.parse(created.body) as { id: string };
    const handoffResponse = await request(port, {
      method: 'POST',
      path: '/api/v1/handoffs',
      token,
      body: JSON.stringify({
        projectId: project.id,
        sourceClient: 'chatgpt',
        destinationClient: 'cursor',
        text: 'Implement the parser.',
        confirm: true,
      }),
    });
    expect(handoffResponse.status).toBe(201);
    const handoff = JSON.parse(handoffResponse.body) as { id: string; lifecycle: string };
    expect(handoff.lifecycle).toBe('created');
    const checked = await request(port, {
      method: 'POST',
      path: `/api/v1/handoffs/${handoff.id}/conversation`,
      token,
      body: JSON.stringify({ conversationCheck: 'content_fallback' }),
    });
    expect(checked.status).toBe(200);
    expect(JSON.parse(checked.body).conversationCheck).toBe('content_fallback');
    const delivered = await request(port, {
      method: 'POST',
      path: `/api/v1/handoffs/${handoff.id}/delivery`,
      token,
      body: JSON.stringify({ status: 'inserted', mechanism: 'accessibility' }),
    });
    expect(JSON.parse(delivered.body).lifecycle).toBe('awaiting_execution');
    const cancelled = await request(port, {
      method: 'POST',
      path: `/api/v1/handoffs/${handoff.id}/cancel`,
      token,
      body: '{}',
    });
    expect(JSON.parse(cancelled.body).lifecycle).toBe('cancelled');
    expect(store.migrationVersion()).toBe(11);
    await close();
  });
});

async function listen(): Promise<{
  store: ContextStore;
  port: number;
  token: string;
  address: string;
  close: () => Promise<void>;
}> {
  const store = ContextStore.open(path.join(tempDir(), 'storage'));
  const running = await startServer(store, { port: 0, log: () => undefined });
  return {
    store,
    port: running.port,
    token: running.token,
    address: running.address,
    close: async () => {
      await running.close();
      store.close();
    },
  };
}

function request(
  port: number,
  input: {
    method: string;
    path: string;
    host?: string;
    origin?: string;
    token?: string;
    body?: string;
    headers?: Record<string, string>;
  },
): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: string }> {
  return new Promise((resolve, reject) => {
    const headers: Record<string, string> = { ...(input.headers ?? {}) };
    if (input.host) headers.host = input.host;
    if (input.origin) headers.origin = input.origin;
    if (input.token) headers.authorization = `Bearer ${input.token}`;
    if (input.body) headers['content-type'] = 'application/json';
    const req = http.request(
      { hostname: '127.0.0.1', port, path: input.path, method: input.method, headers },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () =>
          resolve({
            status: res.statusCode ?? 0,
            headers: res.headers,
            body: Buffer.concat(chunks).toString('utf8'),
          }),
        );
      },
    );
    req.on('error', reject);
    if (input.body) req.write(input.body);
    req.end();
  });
}
