import { expect, it } from 'vitest';
import { ContextStore, startServer } from '../src/index.js';
import { listMemory } from '../src/memory.js';
import { tempDir } from './helpers.js';

it('keeps approved project memory after the Core process restarts', async () => {
  const root = tempDir();
  const first = ContextStore.open(root);
  const project = first.createProject({ name: 'Restart' });
  const other = first.createProject({ name: 'Isolated' });
  const cursor = first.createMcpCredential({
    clientId: 'cursor',
    label: 'cursor',
    projectIds: [project.id],
  });
  const chatgpt = first.createMcpCredential({
    clientId: 'chatgpt',
    label: 'chatgpt',
    projectIds: [project.id],
  });
  const server = await startServer(first, { port: 0, log: () => {} });
  const post = (port: number, token: string, path: string, body: unknown) =>
    fetch(`http://127.0.0.1:${port}${path}`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        accept: 'application/json, text/event-stream',
        'content-type': 'application/json',
      },
      body: JSON.stringify(body),
    });
  const mcp = async (port: number, token: string, name: string, args: object) => {
    const response = await post(port, token, '/mcp', {
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name, arguments: args },
    });
    const body = await response.json();
    if (body.error) throw new Error(body.error.message);
    const text = body.result.content[0].text as string;
    if (body.result.isError) throw new Error(text);
    return JSON.parse(text) as { delivery?: string; status?: string };
  };

  try {
    const created = await post(server.port, server.token, '/api/v1/projects', { name: 'Frontend' });
    expect(created.status).toBe(201);
    expect(
      (
        await post(server.port, server.token, `/api/v1/projects/${project.id}/shared-memory`, {
          autoShare: true,
          confirm: true,
        })
      ).ok,
    ).toBe(true);
    expect(
      (await mcp(server.port, cursor.token, 'save_interaction_draft', {
        projectId: project.id,
        role: 'assistant',
        text: 'Restart marker from Cursor',
      })).status,
    ).toBe('approved');
    expect(
      (await mcp(server.port, chatgpt.token, 'get_project_context', { projectId: project.id }))
        .delivery,
    ).toContain('Restart marker from Cursor');
    expect(
      (await mcp(server.port, chatgpt.token, 'save_interaction_draft', {
        projectId: project.id,
        role: 'assistant',
        text: 'Restart marker from Codex',
      })).status,
    ).toBe('approved');
    expect(
      (await mcp(server.port, cursor.token, 'search_project_memory', {
        projectId: project.id,
        query: 'Codex',
      })).delivery,
    ).toContain('Restart marker from Codex');
    await expect(
      mcp(server.port, cursor.token, 'get_project_context', { projectId: other.id }),
    ).rejects.toThrow('PROJECT_SCOPE');
  } finally {
    await server.close();
    first.close();
  }

  const second = ContextStore.open(root);
  const restarted = await startServer(second, { port: 0, log: () => {} });
  try {
    const approved = listMemory(second, { projectId: project.id, status: 'approved' });
    expect(approved.map((row) => row.text).sort()).toEqual([
      'Restart marker from Codex',
      'Restart marker from Cursor',
    ]);
    expect(listMemory(second, { projectId: other.id, status: 'approved' })).toEqual([]);
    expect(
      (await mcp(restarted.port, chatgpt.token, 'get_project_context', { projectId: project.id }))
        .delivery,
    ).toContain('Restart marker from Cursor');
    second.setMcpProject(cursor.credential.id, project.id, false);
    await expect(
      mcp(restarted.port, cursor.token, 'get_project_context', { projectId: project.id }),
    ).rejects.toThrow('PROJECT_SCOPE');
    const activity = await fetch(
      `http://127.0.0.1:${restarted.port}/api/v1/projects/${project.id}/mcp-activity`,
      { headers: { authorization: `Bearer ${restarted.token}` } },
    );
    const rows = (await activity.json()) as { clientId: string; lastReadAt: string | null }[];
    expect(rows.some((row) => row.clientId === 'chatgpt' && row.lastReadAt)).toBe(true);
  } finally {
    await restarted.close();
    second.close();
  }
});
