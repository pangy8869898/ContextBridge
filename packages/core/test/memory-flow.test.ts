import { describe, expect, it } from 'vitest';

import { dispatchMcp } from '../src/mcp.js';
import {
  activateContextSession,
  approveMessage,
  createContextSession,
  reviewContext,
  saveInteractionDraft,
  selectSessionClient,
} from '../src/memory.js';
import { recallProjectMemory, rememberProjectResult, transferProjectMemory } from '../src/memory-flow.js';
import { ContextStore, setCapturePolicy } from '../src/index.js';
import { tempDir } from './helpers.js';

const ACCEPT = 'application/json, text/event-stream';

describe('recall remember transfer', () => {
  it('recalls compact approved memory and remembers a draft result', () => {
    const store = ContextStore.open(tempDir());
    const project = store.createProject({ name: 'Flow project' });
    const approved = rememberProjectResult(store, {
      projectId: project.id,
      clientId: 'cursor',
      role: 'assistant',
      text: 'Approved architecture stays local.',
    });
    expect(approved.authorizationStatus).toBe('draft');
    approveMessage(store, approved.id);
    const recalled = recallProjectMemory(store, { projectId: project.id, query: 'architecture' });
    expect(recalled.text).toContain('Approved architecture stays local.');
    expect(recalled.text).toContain('## L0');
    expect(recalled.text).toContain('## L1');
    expect(recalled.byteLength).toBeGreaterThan(0);
    const draft = rememberProjectResult(store, {
      projectId: project.id,
      clientId: 'claude-desktop',
      role: 'assistant',
      text: 'Claude continuation draft.',
    });
    expect(draft.authorizationStatus).toBe('draft');
    expect(recallProjectMemory(store, { projectId: project.id }).text).not.toContain('Claude continuation draft.');
    const preview = transferProjectMemory(store, { projectId: project.id, query: 'architecture' });
    expect(preview.text).toContain('Approved architecture stays local.');
    expect(preview.text).not.toContain('Claude continuation draft.');
    expect(recalled.retrieveMs).toBeGreaterThanOrEqual(0);
    expect(recalled.buildMs).toBeGreaterThanOrEqual(0);
  });

  it('keeps recall inside one project', () => {
    const store = ContextStore.open(tempDir());
    const alpha = store.createProject({ name: 'Alpha flow' });
    const beta = store.createProject({ name: 'Beta flow' });
    const alphaMessage = rememberProjectResult(store, {
      projectId: alpha.id,
      clientId: 'cursor',
      role: 'assistant',
      text: 'ALPHA-ONLY-FLOW-MARKER',
    });
    const betaMessage = rememberProjectResult(store, {
      projectId: beta.id,
      clientId: 'claude-desktop',
      role: 'assistant',
      text: 'BETA-ONLY-FLOW-MARKER',
    });
    approveMessage(store, alphaMessage.id);
    approveMessage(store, betaMessage.id);
    const recalled = recallProjectMemory(store, { projectId: alpha.id, query: 'MARKER' });
    expect(recalled.text).toContain('ALPHA-ONLY-FLOW-MARKER');
    expect(recalled.text).not.toContain('BETA-ONLY-FLOW-MARKER');
  });

  it('delivers one compact MCP context package without a second layered copy', () => {
    const store = ContextStore.open(tempDir());
    const project = store.createProject({ name: 'Compact delivery' });
    const message = rememberProjectResult(store, {
      projectId: project.id,
      clientId: 'cursor',
      role: 'assistant',
      text: 'UNIQUE-COMPACT-MARKER',
    });
    approveMessage(store, message.id);
    const cursor = store.createMcpCredential({
      clientId: 'cursor',
      label: 'Cursor',
      projectIds: [project.id],
    });
    const session = createContextSession(store, { projectId: project.id, ttlSeconds: 3600 });
    selectSessionClient(store, { sessionId: session.id, clientId: 'cursor' });
    reviewContext(store, { sessionId: session.id, mode: 'manual', messageIds: [message.id] });
    activateContextSession(store, session.id, true);
    const context = tool(store, cursor.token, 'get_project_context', { sessionId: session.id }) as {
      delivery: string;
      layered?: unknown;
      messages: { text?: string }[];
      byteLength: number;
    };
    expect(context.layered).toBeUndefined();
    expect(context.delivery).toContain('UNIQUE-COMPACT-MARKER');
    expect(context.delivery.split('UNIQUE-COMPACT-MARKER')).toHaveLength(2);
    expect(context.messages[0]?.text).toBeUndefined();
    expect(context.byteLength).toBe(Buffer.byteLength(context.delivery, 'utf8'));
  });

  it('keeps automatic drafts unapproved and refuses them under manual capture', () => {
    const store = ContextStore.open(tempDir());
    const project = store.createProject({ name: 'Capture policy' });
    const approved = rememberProjectResult(store, {
      projectId: project.id,
      clientId: 'cursor',
      role: 'assistant',
      text: 'Approved seed for capture policy.',
    });
    approveMessage(store, approved.id);
    const cursor = store.createMcpCredential({
      clientId: 'cursor',
      label: 'Cursor',
      projectIds: [project.id],
    });
    const session = createContextSession(store, { projectId: project.id, ttlSeconds: 3600 });
    selectSessionClient(store, { sessionId: session.id, clientId: 'cursor' });
    reviewContext(store, { sessionId: session.id, mode: 'manual', messageIds: [approved.id] });
    activateContextSession(store, session.id, true);
    const principal = store.authenticateMcp(cursor.token);
    if (!principal) throw new Error('missing principal');
    const draft = saveInteractionDraft(store, principal, {
      sessionId: session.id,
      role: 'assistant',
      text: 'POLICY-DRAFT-MARKER',
    });
    expect(draft.authorizationStatus).toBe('draft');
    const again = saveInteractionDraft(store, principal, {
      sessionId: session.id,
      role: 'assistant',
      text: 'POLICY-DRAFT-MARKER',
    });
    expect(again.id).toBe(draft.id);
    expect(recallProjectMemory(store, { projectId: project.id }).text).not.toContain('POLICY-DRAFT-MARKER');
    setCapturePolicy(store, project.id, 'manual');
    expect(() =>
      saveInteractionDraft(store, principal, {
        sessionId: session.id,
        role: 'assistant',
        text: 'MANUAL-POLICY-MARKER',
      }),
    ).toThrow(/manual capture/);
    expect(() =>
      rememberProjectResult(store, {
        projectId: project.id,
        clientId: 'cursor',
        role: 'assistant',
        text: 'MANUAL-REMEMBER-MARKER',
      }),
    ).toThrow(/manual capture/);
  });
});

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
