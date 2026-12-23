import { describe, expect, it } from 'vitest';

import { buildProjectContext } from '../src/context-builder.js';
import { approveMessage, captureMessage, deleteMessage, listMemory } from '../src/memory.js';
import { authorizedHit, SqliteFtsProvider } from '../src/memory-provider.js';
import { ContextStore } from '../src/index.js';
import { tempDir } from './helpers.js';

describe('memory provider and layered context', () => {
  it('searches approved project memory and refuses drafts and other projects', () => {
    const store = ContextStore.open(tempDir());
    const alpha = store.createProject({ name: 'Alpha memory' });
    const beta = store.createProject({ name: 'Beta memory' });
    const approved = captureMessage(store, {
      projectId: alpha.id,
      clientId: 'cursor',
      role: 'assistant',
      text: 'Use SQLite as the authoritative memory store.',
      captureMethod: 'manual',
      confirm: true,
    });
    captureMessage(store, {
      projectId: alpha.id,
      clientId: 'cursor',
      role: 'assistant',
      text: 'Draft note about a private token rotation.',
      captureMethod: 'manual',
      confirm: false,
    });
    captureMessage(store, {
      projectId: beta.id,
      clientId: 'claude-desktop',
      role: 'assistant',
      text: 'Use SQLite as the authoritative memory store for Beta only.',
      captureMethod: 'manual',
      confirm: true,
    });
    const provider = new SqliteFtsProvider(store);
    expect(provider.health().ok).toBe(true);
    const hits = provider.search({ projectId: alpha.id, query: 'authoritative memory', limit: 5 });
    expect(hits.map((hit) => hit.id)).toEqual([approved.id]);
    expect(hits.every((hit) => hit.projectId === alpha.id)).toBe(true);
    const draftHits = provider.search({
      projectId: alpha.id,
      query: 'private token',
      status: 'draft',
      limit: 5,
    });
    expect(draftHits).toHaveLength(1);
    expect(provider.search({ projectId: alpha.id, query: 'private token', limit: 5 })).toHaveLength(0);
  });

  it('builds layered context without injecting the full history', () => {
    const store = ContextStore.open(tempDir());
    const project = store.createProject({ name: 'Layered project' });
    const first = captureMessage(store, {
      projectId: project.id,
      clientId: 'chatgpt',
      role: 'user',
      text: 'Keep project memory local.',
      captureMethod: 'manual',
      confirm: true,
    });
    captureMessage(store, {
      projectId: project.id,
      clientId: 'cursor',
      role: 'assistant',
      text: 'Implemented the local store.',
      captureMethod: 'manual',
      confirm: true,
    });
    const draft = captureMessage(store, {
      projectId: project.id,
      clientId: 'cursor',
      role: 'assistant',
      text: 'Unapproved draft must stay out of delivery.',
      captureMethod: 'manual',
      confirm: false,
    });
    approveMessage(store, first.id);
    const built = buildProjectContext(store, {
      projectId: project.id,
      query: 'local store',
      evidenceIds: [first.id],
      provider: new SqliteFtsProvider(store),
      budget: { l2Bytes: 400, l3Bytes: 400 },
    });
    expect(built.layers.map((layer) => layer.level)).toEqual(['L0', 'L1', 'L2', 'L3']);
    expect(built.text).toContain('Project: Layered project');
    expect(built.text).toContain('Keep project memory local.');
    expect(built.text).not.toContain(draft.text);
    expect(built.text).not.toContain('Unapproved draft');
    expect(built.text).toContain('## L3 Original evidence');
  });

  it('drops deleted and unapproved records from provider search', () => {
    const store = ContextStore.open(tempDir());
    const project = store.createProject({ name: 'Delete memory' });
    const kept = captureMessage(store, {
      projectId: project.id,
      clientId: 'cursor',
      role: 'assistant',
      text: 'Keep the approved SQLite record.',
      captureMethod: 'manual',
      confirm: true,
    });
    const removed = captureMessage(store, {
      projectId: project.id,
      clientId: 'cursor',
      role: 'assistant',
      text: 'Delete this approved SQLite record.',
      captureMethod: 'manual',
      confirm: true,
    });
    const provider = new SqliteFtsProvider(store);
    expect(provider.search({ projectId: project.id, query: 'approved SQLite', limit: 5 }).map((hit) => hit.id).sort()).toEqual(
      [kept.id, removed.id].sort(),
    );
    deleteMessage(store, removed.id);
    expect(provider.search({ projectId: project.id, query: 'Delete this approved', limit: 5 })).toHaveLength(0);
    expect(listMemory(store, { projectId: project.id }).map((item) => item.id)).toEqual([kept.id]);
    expect(
      authorizedHit(
        store,
        {
          id: removed.id,
          projectId: project.id,
          score: 1,
          text: removed.text,
          sourceClient: 'cursor',
          memoryType: 'report',
          capturedAt: removed.capturedAt,
        },
        project.id,
      ),
    ).toBeUndefined();
    provider.rebuild();
    expect(provider.health().ok).toBe(true);
    expect(provider.get(kept.id)?.authorizationStatus).toBe('approved');
  });
});
