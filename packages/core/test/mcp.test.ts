import http from 'node:http';
import { Readable, Writable } from 'node:stream';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { describe, expect, it } from 'vitest';

import { main } from '../src/cli.js';
import { forwardMcpLine } from '../src/mcp-stdio.js';
import { ContextStore, startServer } from '../src/index.js';
import { tempDir } from './helpers.js';

const ACCEPT = 'application/json, text/event-stream';
const pasted =
  '请解释这段代码\n\n```ts\nexport function add(left: number, right: number) {\n  return left + right;\n}\n```\n';

describe('MCP and clipboard', () => {
  it('speaks the official client in both protocol eras and keeps drafts unapproved', async () => {
    const store = ContextStore.open(path.join(tempDir(), 'storage'));
    const running = await startServer(store, { port: 0, log: () => undefined });
    const project = store.createProject({ name: 'Cursor demo' });
    const other = store.createProject({ name: 'Other' });
    const packet = store.createPacket({
      projectId: project.id,
      sourceClient: 'grok',
      sourceRef: 'clipboard',
      title: 'From Grok',
      messages: [{ role: 'user', text: pasted }],
    });
    const secret = store.createPacket({
      projectId: project.id,
      sourceClient: 'grok',
      sourceRef: 'clipboard',
      title: 'Secret',
      messages: [{ role: 'user', text: 'token sk-abcdefghijklmnopqrstuvwxyz' }],
    });
    const outside = store.createPacket({
      projectId: other.id,
      sourceClient: 'chatgpt',
      sourceRef: 'clipboard',
      title: 'Outside',
      messages: [{ role: 'user', text: 'other project' }],
    });
    const cursorCredential = store.createMcpCredential({
      clientId: 'cursor',
      label: 'Cursor on this Mac',
      projectIds: [project.id],
    });
    const claudeCredential = store.createMcpCredential({
      clientId: 'claude-code',
      label: 'Claude Code',
      projectIds: [project.id],
    });

    const health = await request(running.port, { method: 'GET', path: '/api/v1/health' });
    expect(health.status).toBe(200);
    const dashboardOnMcp = await mcp(running.port, running.token, {
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2025-11-25',
        capabilities: {},
        clientInfo: { name: 'dashboard', version: '0' },
      },
    });
    expect(dashboardOnMcp.status).toBe(401);
    const mcpOnApi = await request(running.port, {
      method: 'GET',
      path: '/api/v1/projects',
      token: cursorCredential.token,
    });
    expect(mcpOnApi.status).toBe(401);
    const foreign = await mcp(running.port, cursorCredential.token, initializeBody(), {
      origin: 'https://evil.example',
    });
    expect(foreign.status).toBe(403);

    const modern = await connect(running.port, cursorCredential.token, 'auto');
    expect(modern.client.getProtocolEra()).toBe('modern');
    expect(modern.client.getNegotiatedProtocolVersion()).toBe('2026-07-28');
    expect(modern.client.getServerVersion()).toEqual({ name: 'contextbridge', version: '0.1.0' });
    const listed = await modern.client.listTools();
    expect(listed.tools.map((tool) => tool.name)).toEqual([
      'list_projects',
      'list_approved_packets',
      'get_packet',
      'get_packet_markdown',
      'get_inbox',
      'save_reply_draft',
      'get_active_session',
      'get_project_context',
      'search_project_memory',
      'get_message',
      'get_recent_activity',
      'save_interaction_draft',
      'list_pending_handoffs',
      'get_handoff',
      'save_handoff_result',
      'record_handoff_receipt',
    ]);
    for (const tool of listed.tools) {
      expect(tool.inputSchema).toMatchObject({ type: 'object' });
    }
    await expect(
      modern.client.callTool({ name: 'list_projects', arguments: { extra: true } }),
    ).rejects.toThrow(/Unexpected argument|Invalid params|-32602/i);

    const projects = jsonText(
      await modern.client.callTool({ name: 'list_projects', arguments: {} }),
    );
    expect(projects).toEqual({ projects: [{ id: project.id, name: 'Cursor demo' }] });
    const none = jsonText(
      await modern.client.callTool({ name: 'list_approved_packets', arguments: {} }),
    );
    expect(none).toEqual({ packets: [] });
    const denied = await modern.client.callTool({
      name: 'get_packet',
      arguments: { packetId: packet.id },
    });
    expect(denied.isError).toBe(true);
    expect(textOf(denied)).toContain('NOT_APPROVED');

    const blocked = await request(running.port, {
      method: 'POST',
      path: '/api/v1/client-reads',
      token: running.token,
      body: JSON.stringify({
        packetId: secret.id,
        destinationClientId: 'cursor',
        confirm: true,
      }),
    });
    expect(blocked.status).toBe(409);
    const approvedSecret = await request(running.port, {
      method: 'POST',
      path: '/api/v1/client-reads',
      token: running.token,
      body: JSON.stringify({
        packetId: secret.id,
        destinationClientId: 'cursor',
        confirm: true,
        acknowledgeFindings: true,
      }),
    });
    expect(approvedSecret.status).toBe(201);
    store.approveClientRead({
      packetId: packet.id,
      destinationClientId: 'cursor',
      confirm: true,
    });
    store.approveClientRead({
      packetId: outside.id,
      destinationClientId: 'cursor',
      confirm: true,
    });

    const got = jsonText(
      await modern.client.callTool({ name: 'get_packet', arguments: { packetId: packet.id } }),
    ) as { messages: { text: string }[] };
    expect(got.messages[0]?.text).toBe(pasted);
    const markdown = jsonText(
      await modern.client.callTool({
        name: 'get_packet_markdown',
        arguments: { packetId: packet.id },
      }),
    ) as { markdown: string };
    expect(markdown.markdown).toContain('请解释这段代码');
    expect(markdown.markdown).toContain('export function add');
    const scopedOut = await modern.client.callTool({
      name: 'get_packet',
      arguments: { packetId: outside.id },
    });
    expect(textOf(scopedOut)).toContain('PROJECT_SCOPE');

    const cross = await mcp(running.port, claudeCredential.token, {
      jsonrpc: '2.0',
      id: 7,
      method: 'tools/call',
      params: { name: 'get_packet', arguments: { packetId: packet.id } },
    });
    expect(cross.status).toBe(200);
    expect(JSON.parse(cross.body).result.isError).toBe(true);
    expect(JSON.parse(cross.body).result.content[0].text).toContain('NOT_APPROVED');

    const inbox = jsonText(await modern.client.callTool({ name: 'get_inbox', arguments: {} })) as {
      packets: { id: string }[];
    };
    expect(inbox.packets.map((item) => item.id).sort()).toEqual([packet.id, secret.id].sort());
    const draft = jsonText(
      await modern.client.callTool({
        name: 'save_reply_draft',
        arguments: {
          parentPacketId: packet.id,
          text: '函数 add 返回左右两边的和。\n\n```ts\nreturn left + right;\n```',
        },
      }),
    ) as { id: string; status: string };
    expect(draft.status).toBe('draft');
    const afterDraft = jsonText(
      await modern.client.callTool({ name: 'get_inbox', arguments: {} }),
    ) as { packets: { id: string }[] };
    expect(afterDraft.packets.map((item) => item.id)).not.toContain(packet.id);
    expect(store.getPacket(packet.id).parentPacketId).toBeNull();
    expect(store.listPackets(project.id).some((item) => item.parentPacketId === packet.id)).toBe(
      false,
    );

    const preview = await request(running.port, {
      method: 'POST',
      path: '/api/v1/privacy/preview',
      token: running.token,
      body: JSON.stringify({ text: pasted }),
    });
    expect(preview.status).toBe(200);
    expect(JSON.parse(preview.body).findings).toEqual([]);
    const child = store.approveReplyDraft(draft.id, {});
    expect(child.parentPacketId).toBe(packet.id);
    expect(child.body.messages[0]?.text).toContain('函数 add');
    expect(child.body.source_client).toBe('cursor');
    const grantedChild = store.listApprovedPackets(cursorCredential.credential);
    expect(grantedChild.map((item) => item.id)).not.toContain(child.id);

    store.revokeMcpCredential(cursorCredential.credential.id);
    const revoked = await mcp(running.port, cursorCredential.token, initializeBody());
    expect(revoked.status).toBe(401);
    const revokedForward = await forwardMcpLine({
      url: `http://127.0.0.1:${running.port}/mcp`,
      token: cursorCredential.token,
      line: JSON.stringify({
        jsonrpc: '2.0',
        id: 9,
        method: 'tools/call',
        params: { name: 'list_projects', arguments: {} },
      }),
    });
    expect(JSON.parse(revokedForward ?? '')).toEqual({
      jsonrpc: '2.0',
      id: 9,
      error: { code: -32001, message: 'An MCP client credential is required.' },
    });

    const legacy = await connect(running.port, claudeCredential.token, 'legacy');
    expect(legacy.client.getProtocolEra()).toBe('legacy');
    expect(legacy.client.getNegotiatedProtocolVersion()).toBe('2025-11-25');
    const legacyTools = await legacy.client.listTools();
    expect(legacyTools.tools).toHaveLength(16);

    const forwarded = await forwardMcpLine({
      url: `http://127.0.0.1:${running.port}/mcp`,
      token: claudeCredential.token,
      line: JSON.stringify(initializeBody()),
    });
    expect(forwarded).toBeDefined();
    expect(JSON.parse(forwarded ?? '').result.protocolVersion).toBe('2025-11-25');
    const methodNotAllowed = await request(running.port, { method: 'GET', path: '/mcp' });
    expect(methodNotAllowed.status).toBe(405);

    const lines: string[] = [];
    const code = main(['--storage', store.storageRoot, '--json', 'mcp-client', 'list'], {
      stdout: (line) => lines.push(line),
      stderr: () => undefined,
    });
    expect(code).toBe(0);
    const listedCredentials = JSON.parse(lines.join('\n')) as {
      id: string;
      revokedAt: string | null;
    }[];
    expect(
      listedCredentials.find((item) => item.id === cursorCredential.credential.id)?.revokedAt,
    ).toBeTruthy();
    expect(JSON.stringify(listedCredentials)).not.toContain(cursorCredential.token);

    await modern.client.close();
    await legacy.client.close();
    await running.close();
    store.close();
  });

  it('forwards one stdio line without opening a second database', async () => {
    const input = Readable.from(['{"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}\n']);
    const output: string[] = [];
    const sink = new Writable({
      write(chunk, _encoding, callback) {
        output.push(String(chunk));
        callback();
      },
    });
    const { runMcpStdio } = await import('../src/mcp-stdio.js');
    await expect(
      runMcpStdio({
        url: 'http://example.com/mcp',
        token: 'x'.repeat(64),
        stdin: input,
        stdout: sink,
        stderr: sink,
      }),
    ).resolves.toBeUndefined();
    expect(output.join('')).toContain('127.0.0.1');
    const missing = main(['mcp-stdio'], {
      stdout: () => undefined,
      stderr: () => undefined,
    });
    expect(missing).toBe(1);
    const { resolveMcpToken } = await import('../src/mcp-stdio.js');
    const tokenFile = path.join(tempDir(), 'mcp.env');
    writeFileSync(tokenFile, 'CONTEXTBRIDGE_MCP_TOKEN=abcdef0123456789abcdef0123456789\n');
    expect(resolveMcpToken({ CONTEXTBRIDGE_MCP_TOKEN_FILE: tokenFile })).toBe(
      'abcdef0123456789abcdef0123456789',
    );
    expect(resolveMcpToken({}, tokenFile)).toBe('abcdef0123456789abcdef0123456789');
    expect(resolveMcpToken({})).toBe('');
    const unreachable = await forwardMcpLine({
      url: 'http://127.0.0.1:1/mcp',
      token: 'x'.repeat(64),
      line: JSON.stringify({ jsonrpc: '2.0', id: 4, method: 'initialize', params: {} }),
    });
    expect(JSON.parse(unreachable ?? '')).toEqual({
      jsonrpc: '2.0',
      id: 4,
      error: { code: -32001, message: 'The ContextBridge Core is not reachable on loopback.' },
    });
    const stayedDown = await forwardMcpLine({
      url: 'http://127.0.0.1:1/mcp',
      token: 'x'.repeat(64),
      line: JSON.stringify({ jsonrpc: '2.0', id: 6, method: 'tools/list', params: {} }),
    });
    expect(JSON.parse(stayedDown ?? '')).toEqual({
      jsonrpc: '2.0',
      id: 6,
      error: { code: -32001, message: 'The ContextBridge Core is not reachable on loopback.' },
    });
    const delayedStore = ContextStore.open(path.join(tempDir(), 'delayed'));
    const delayedProject = delayedStore.createProject({ name: 'Delayed' });
    const delayedToken = delayedStore.createMcpCredential({
      clientId: 'cursor',
      label: 'Delayed',
      projectIds: [delayedProject.id],
    }).token;
    const reserved = await startServer(delayedStore, { port: 0, log: () => undefined });
    const delayedPort = reserved.port;
    await reserved.close();
    const pending = forwardMcpLine({
      url: `http://127.0.0.1:${delayedPort}/mcp`,
      token: delayedToken,
      line: JSON.stringify(initializeBody()),
    });
    await new Promise((resolve) => setTimeout(resolve, 900));
    const restarted = await startServer(delayedStore, { port: delayedPort, log: () => undefined });
    const recovered = await pending;
    expect(JSON.parse(recovered ?? '').result.protocolVersion).toBe('2025-11-25');
    expect(JSON.parse(recovered ?? '').result.instructions).toMatch(/get_active_session/);
    const listed = await forwardMcpLine({
      url: `http://127.0.0.1:${delayedPort}/mcp`,
      token: delayedToken,
      line: JSON.stringify({ jsonrpc: '2.0', id: 3, method: 'tools/list', params: {} }),
    });
    expect(JSON.parse(listed ?? '').result.tools).toHaveLength(16);
    await restarted.close();
    const duringRestart = forwardMcpLine({
      url: `http://127.0.0.1:${delayedPort}/mcp`,
      token: delayedToken,
      line: JSON.stringify({ jsonrpc: '2.0', id: 5, method: 'tools/list', params: {} }),
    });
    await new Promise((resolve) => setTimeout(resolve, 80));
    const again = await startServer(delayedStore, { port: delayedPort, log: () => undefined });
    const resumed = await duringRestart;
    expect(JSON.parse(resumed ?? '').result.tools).toHaveLength(16);
    await again.close();
    delayedStore.close();
    const dashboard = readFileSync(
      path.join(path.dirname(fileURLToPath(import.meta.url)), '../../../apps/dashboard/app.js'),
      'utf8',
    );
    expect(dashboard).not.toContain('clipboard.read');
    expect(dashboard).toContain("messages: [{ role: 'user', text }]");
  });
});

async function connect(
  port: number,
  token: string,
  mode: 'auto' | 'legacy',
): Promise<{ client: Client; transport: StreamableHTTPClientTransport }> {
  const client = new Client(
    { name: 'contextbridge-test', version: '0.0.0' },
    mode === 'auto' ? { versionNegotiation: { mode: 'auto' } } : undefined,
  );
  const transport = new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`), {
    requestInit: { headers: { authorization: `Bearer ${token}` } },
  });
  await client.connect(transport);
  return { client, transport };
}

function initializeBody(): Record<string, unknown> {
  return {
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: {
      protocolVersion: '2025-11-25',
      capabilities: {},
      clientInfo: { name: 'contextbridge-test', version: '0.0.0' },
    },
  };
}

function jsonText(result: unknown): unknown {
  return JSON.parse(textOf(result));
}

function textOf(result: unknown): string {
  const content = (result as { content?: { text?: string }[] }).content;
  const text = content?.[0]?.text;
  if (typeof text !== 'string') throw new Error('Tool result had no text.');
  return text;
}

function mcp(
  port: number,
  token: string,
  body: unknown,
  extra?: { origin?: string },
): Promise<{ status: number; body: string }> {
  return request(port, {
    method: 'POST',
    path: '/mcp',
    token,
    body: JSON.stringify(body),
    headers: { accept: ACCEPT, ...(extra?.origin ? { origin: extra.origin } : {}) },
  });
}

function request(
  port: number,
  input: {
    method: string;
    path: string;
    token?: string;
    body?: string;
    headers?: Record<string, string>;
  },
): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const headers: Record<string, string> = { ...(input.headers ?? {}) };
    if (input.token) headers.authorization = `Bearer ${input.token}`;
    if (input.body) headers['content-type'] = 'application/json';
    const req = http.request(
      { hostname: '127.0.0.1', port, path: input.path, method: input.method, headers },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () =>
          resolve({ status: res.statusCode ?? 0, body: Buffer.concat(chunks).toString('utf8') }),
        );
      },
    );
    req.on('error', reject);
    if (input.body) req.write(input.body);
    req.end();
  });
}
