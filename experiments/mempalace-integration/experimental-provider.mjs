import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const experiment = path.dirname(fileURLToPath(import.meta.url));
const python = process.env.MEMPALACE_PYTHON ?? path.join(experiment, '.venv/bin/python');
const bridge = path.join(experiment, 'palace_bridge.py');

/**
 * Derived MemPalace index. Callers must re-check ContextBridge authorization
 * before returning a hit. A wing is not a security boundary.
 */
export class ExperimentalMemPalaceProvider {
  constructor({ palace, backend = 'chroma', strategy = 'vector', authorize }) {
    this.id = 'mempalace-experimental';
    this.palace = palace;
    this.backend = backend;
    this.strategy = strategy;
    this.authorize = authorize;
    this.records = new Map();
  }

  index(record) {
    this.records.set(record.id, record);
    this.#run([
      'index',
      '--id',
      record.id,
      '--wing',
      record.projectId,
      '--room',
      record.memoryType ?? 'memory',
      '--text',
      record.text,
    ]);
  }

  update(record) {
    this.index(record);
  }

  remove(id) {
    this.records.delete(id);
    this.#run(['delete', '--id', id]);
  }

  search(query) {
    const raw = this.#run([
      'search',
      '--wing',
      query.projectId,
      '--query',
      query.query,
      '--limit',
      String(query.limit ?? 10),
      '--strategy',
      this.strategy,
    ]);
    const hits = [];
    for (const hit of raw.hits ?? []) {
      const record = this.authorize(hit.id, query);
      if (!record) continue;
      if (query.sourceClient && record.sourceClient !== query.sourceClient) continue;
      if (query.memoryType && record.memoryType !== query.memoryType) continue;
      if (query.since && record.capturedAt < query.since) continue;
      if (query.before && record.capturedAt >= query.before) continue;
      hits.push({
        id: record.id,
        projectId: record.projectId,
        score: typeof hit.similarity === 'number' ? hit.similarity : 0,
        text: record.text,
        sourceClient: record.sourceClient,
        memoryType: record.memoryType,
        capturedAt: record.capturedAt,
      });
    }
    return hits;
  }

  get(id) {
    return this.records.get(id);
  }

  rebuild() {
    for (const record of this.records.values()) this.index(record);
  }

  health() {
    try {
      const result = this.#run(['health']);
      return { provider: this.id, ok: result.ok === true, detail: `MemPalace ${this.backend}` };
    } catch (error) {
      return {
        provider: this.id,
        ok: false,
        detail: error instanceof Error ? error.message : 'MemPalace health check failed.',
      };
    }
  }

  #run(args) {
    const stdout = execFileSync(python, [bridge, '--palace', this.palace, '--backend', this.backend, ...args], {
      encoding: 'utf8',
      timeout: 120_000,
      env: {
        ...process.env,
        MEMPALACE_PALACE_PATH: this.palace,
        MEMPALACE_BACKEND: this.backend,
        MEMPALACE_EMBEDDING_MODEL: process.env.MEMPALACE_EMBEDDING_MODEL ?? 'minilm',
      },
    });
    return JSON.parse(stdout);
  }
}
