import { buildProjectContext, type BuiltContext } from './context-builder.js';
import { assertAutomaticDraftCapture } from './capture-policy.js';
import { captureMessage, type MemoryMessage } from './memory.js';
import { SqliteFtsProvider, toIndexRecord } from './memory-provider.js';
import { type ContextStore } from './store.js';

export interface MemoryFlowTiming {
  retrieveMs: number;
  buildMs: number;
  byteLength: number;
}

export function recallProjectMemory(
  store: ContextStore,
  input: { projectId: string; query?: string; evidenceIds?: string[] },
): BuiltContext & MemoryFlowTiming {
  const retrieveStart = Date.now();
  const provider = new SqliteFtsProvider(store);
  if (input.query) provider.search({ projectId: input.projectId, query: input.query, limit: 8 });
  const retrieveMs = Date.now() - retrieveStart;
  const buildStart = Date.now();
  const built = buildProjectContext(store, {
    projectId: input.projectId,
    provider,
    ...(input.query === undefined ? {} : { query: input.query }),
    ...(input.evidenceIds === undefined ? {} : { evidenceIds: input.evidenceIds }),
  });
  return { ...built, retrieveMs, buildMs: Date.now() - buildStart, byteLength: built.byteLength };
}

export function rememberProjectResult(
  store: ContextStore,
  input: {
    projectId: string;
    clientId: string;
    role: 'user' | 'assistant' | 'unknown';
    text: string;
    sourceModel?: string;
  },
): MemoryMessage {
  assertAutomaticDraftCapture(store, input.projectId);
  return captureMessage(store, {
    projectId: input.projectId,
    clientId: input.clientId,
    role: input.role,
    text: input.text,
    captureMethod: 'manual',
    confirm: false,
    ...(input.sourceModel === undefined ? {} : { sourceModel: input.sourceModel }),
  });
}

export function transferProjectMemory(
  store: ContextStore,
  input: { projectId: string; query?: string },
): BuiltContext & MemoryFlowTiming {
  return recallProjectMemory(store, input);
}

export function indexApprovedMemory(store: ContextStore, message: MemoryMessage): void {
  if (message.authorizationStatus !== 'approved') return;
  new SqliteFtsProvider(store).index(toIndexRecord(message));
}
