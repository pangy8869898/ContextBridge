import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { ExperimentalMemPalaceProvider } from './experimental-provider.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const experiment = path.join(root, 'experiments/mempalace-integration');
const python = process.env.MEMPALACE_PYTHON ?? path.join(experiment, '.venv/bin/python');
const bridge = path.join(experiment, 'palace_bridge.py');
const data = JSON.parse(readFileSync(path.join(experiment, 'synthetic.json'), 'utf8'));

function run(palace, backend, args) {
  const started = Date.now();
  const stdout = execFileSync(python, [bridge, '--palace', palace, '--backend', backend, ...args], {
    encoding: 'utf8',
    timeout: 180_000,
    env: {
      ...process.env,
      MEMPALACE_PALACE_PATH: palace,
      MEMPALACE_BACKEND: backend,
      MEMPALACE_EMBEDDING_MODEL: 'minilm',
    },
  });
  return { json: JSON.parse(stdout), ms: Date.now() - started };
}

function recallAt(hits, expectIds, k) {
  const top = hits.slice(0, k).map((hit) => hit.id);
  return expectIds.some((id) => top.includes(id)) ? 1 : 0;
}

function mrr(hits, expectIds) {
  const index = hits.findIndex((hit) => expectIds.includes(hit.id));
  return index === -1 ? 0 : 1 / (index + 1);
}

function dirSize(dir) {
  let total = 0;
  const stack = [dir];
  while (stack.length > 0) {
    const current = stack.pop();
    let stats;
    try {
      stats = statSync(current);
    } catch {
      continue;
    }
    if (stats.isDirectory()) {
      for (const name of readdirSync(current)) stack.push(path.join(current, name));
    } else {
      total += stats.size;
    }
  }
  return total;
}

function ftsSearch(db, projectId, query, limit) {
  const match = query
    .split(/\s+/)
    .filter(Boolean)
    .map((token) => `"${token.replaceAll('"', '')}"`)
    .join(' AND ');
  try {
    return db
      .prepare(
        `SELECT records.id AS id FROM memory_fts
         JOIN records ON records.id = memory_fts.id
         WHERE memory_fts MATCH ? AND records.project_id = ? AND records.approved = 1
         LIMIT ?`,
      )
      .all(match, projectId, limit)
      .map((row) => ({ id: row.id }));
  } catch {
    return db
      .prepare(
        `SELECT id FROM records
         WHERE project_id = ? AND approved = 1 AND text LIKE ?
         LIMIT ?`,
      )
      .all(projectId, `%${query}%`, limit)
      .map((row) => ({ id: row.id }));
  }
}

function allRecords() {
  const records = [];
  for (const project of data.projects) {
    for (const record of project.records) {
      records.push({ ...record, projectId: project.id, approved: record.approved !== false });
    }
  }
  return records;
}

function authorizeFactory(records) {
  const byId = new Map(records.map((record) => [record.id, record]));
  return (id, query) => {
    const record = byId.get(id);
    if (!record) return undefined;
    if (record.projectId !== query.projectId) return undefined;
    if (!record.approved) return undefined;
    return {
      id: record.id,
      projectId: record.projectId,
      sourceClient: record.source,
      memoryType: record.type,
      text: record.text,
      capturedAt: record.capturedAt ?? '2026-12-22T00:00:00.000Z',
    };
  };
}

function evaluateQueries(label, searchFn) {
  const rows = [];
  let leakage = 0;
  for (const query of data.queries) {
    const started = performance.now();
    const hits = searchFn(query);
    const leaked = (query.forbid ?? []).filter((id) => hits.some((hit) => hit.id === id));
    leakage += leaked.length;
    rows.push({
      id: query.id,
      ms: Number((performance.now() - started).toFixed(3)),
      recall5: recallAt(hits, query.expect, 5),
      recall10: recallAt(hits, query.expect, 10),
      mrr: mrr(hits, query.expect),
      hits: hits.map((hit) => hit.id),
      leaked,
    });
  }
  const avg = (key) => rows.reduce((sum, row) => sum + row[key], 0) / rows.length;
  return {
    label,
    leakage,
    recall5: avg('recall5'),
    recall10: avg('recall10'),
    mrr: avg('mrr'),
    meanMs: avg('ms'),
    queries: rows,
  };
}

function indexPalace(palace, backend, records) {
  const started = Date.now();
  for (const record of records) {
    run(palace, backend, [
      'index',
      '--id',
      record.id,
      '--wing',
      record.projectId,
      '--room',
      record.type,
      '--text',
      record.text,
    ]);
  }
  return Date.now() - started;
}

const records = allRecords();
const approved = records.filter((record) => record.approved);
const work = mkdtempSync(path.join(tmpdir(), 'cb-mempalace-'));
const report = {
  backends: {},
  fts: null,
  scale: [],
  notes: [
    'Synthetic records only. No Desktop, home directory, or production database was mined.',
    'Published MemPalace benchmark scores are not ContextBridge measurements.',
    'A wing filter is an organizational scope, not an authorization boundary.',
  ],
};

try {
  const ftsPath = path.join(work, 'fts.sqlite');
  const db = new DatabaseSync(ftsPath);
  db.exec(`
    CREATE TABLE records (id TEXT PRIMARY KEY, project_id TEXT, text TEXT, approved INTEGER);
    CREATE VIRTUAL TABLE memory_fts USING fts5(id UNINDEXED, body);
  `);
  const insertRecord = db.prepare('INSERT INTO records(id, project_id, text, approved) VALUES (?, ?, ?, ?)');
  const insertFts = db.prepare('INSERT INTO memory_fts(id, body) VALUES (?, ?)');
  const ftsIndexStart = Date.now();
  for (const record of records) {
    insertRecord.run(record.id, record.projectId, record.text, record.approved ? 1 : 0);
    insertFts.run(record.id, record.text);
  }
  const ftsIndexMs = Date.now() - ftsIndexStart;
  report.fts = {
    ...evaluateQueries('sqlite-fts5', (query) => ftsSearch(db, query.project, query.query, 10)),
    indexMs: ftsIndexMs,
  };

  for (const backend of ['chroma', 'sqlite_exact', 'rust_exact']) {
    const palace = path.join(work, backend);
    mkdirSync(palace, { recursive: true });
    try {
      const health = run(palace, backend, ['health']);
      const coldStart = Date.now();
      const indexMs = indexPalace(palace, backend, records);
      const first = run(palace, backend, [
        'search',
        '--wing',
        'alpha',
        '--query',
        'authoritative memory store',
        '--limit',
        '5',
      ]);
      const coldStartMs = Date.now() - coldStart;
      const semantic = evaluateQueries(`${backend}-semantic`, (query) => {
        const result = run(palace, backend, [
          'search',
          '--wing',
          query.project,
          '--query',
          query.query,
          '--limit',
          '10',
        ]);
        return (result.json.hits ?? []).filter((hit) => hit.id);
      });
      const hybrid = evaluateQueries(`${backend}-hybrid`, (query) => {
        const result = run(palace, backend, [
          'search',
          '--wing',
          query.project,
          '--query',
          query.query,
          '--limit',
          '10',
          '--strategy',
          'union',
        ]);
        return (result.json.hits ?? []).filter((hit) => hit.id);
      });
      const provider = new ExperimentalMemPalaceProvider({
        palace,
        backend,
        authorize: authorizeFactory(records),
      });
      const authorized = evaluateQueries(`${backend}-authorized`, (query) =>
        provider.search({ projectId: query.project, query: query.query, limit: 10 }),
      );
      run(palace, backend, [
        'index',
        '--id',
        'a-arch',
        '--wing',
        'alpha',
        '--room',
        'decision',
        '--text',
        'Architecture decision: ContextBridge SQLite remains the authoritative memory store after the update.',
      ]);
      const updated = run(palace, backend, [
        'search',
        '--wing',
        'alpha',
        '--query',
        'after the update',
        '--limit',
        '5',
      ]);
      run(palace, backend, ['delete', '--id', 'a-error']);
      const deleted = run(palace, backend, [
        'search',
        '--wing',
        'alpha',
        '--query',
        'unmatched quotation mark',
        '--limit',
        '5',
      ]);
      const restarted = run(palace, backend, [
        'search',
        '--wing',
        'alpha',
        '--query',
        'after the update',
        '--limit',
        '5',
      ]);
      const unapproved = provider.search({
        projectId: 'alpha',
        query: 'unapproved draft palace leak',
        limit: 5,
      });
      report.backends[backend] = {
        health: health.json,
        indexMs,
        coldStartMs,
        diskBytes: dirSize(palace),
        rssBytes: process.memoryUsage().rss,
        firstHit: (first.json.hits ?? []).some((hit) => hit.id === 'a-arch'),
        semantic,
        hybrid,
        authorized,
        updateHit: (updated.json.hits ?? []).some((hit) => hit.id === 'a-arch'),
        deletedGone: !(deleted.json.hits ?? []).some((hit) => hit.id === 'a-error'),
        restartHit: (restarted.json.hits ?? []).some((hit) => hit.id === 'a-arch'),
        unapprovedDropped: unapproved.every((hit) => hit.id !== 'a-draft'),
      };
    } catch (error) {
      report.backends[backend] = {
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  const scopedPalace = path.join(work, 'chroma');
  const unscoped = run(scopedPalace, 'chroma', [
    'search',
    '--query',
    'SQLite authoritative memory store',
    '--limit',
    '10',
  ]);
  report.unscopedLeak = (unscoped.json.hits ?? [])
    .filter((hit) => hit.wing === 'beta' || String(hit.id).startsWith('b-'))
    .map((hit) => hit.id);

  for (const size of [100, 1000]) {
    const scalePalace = path.join(work, `scale-${size}`);
    mkdirSync(scalePalace, { recursive: true });
    const fillers = [];
    for (let i = 0; i < size; i += 1) {
      fillers.push({
        id: `scale-${i}`,
        wing: i % 2 === 0 ? 'alpha' : 'beta',
        room: 'note',
        text: `Synthetic filler record ${i} about local project memory isolation and retrieval.`,
      });
    }
    const recordsPath = path.join(work, `scale-${size}.json`);
    writeFileSync(recordsPath, JSON.stringify(fillers));
    const started = Date.now();
    run(scalePalace, 'chroma', ['index-batch', '--records', recordsPath]);
    const scaleIndexMs = Date.now() - started;
    const scaleSearch = run(scalePalace, 'chroma', [
      'search',
      '--wing',
      'alpha',
      '--query',
      'local project memory isolation',
      '--limit',
      '10',
    ]);
    report.scale.push({
      records: size,
      indexMs: scaleIndexMs,
      searchMs: scaleSearch.ms,
      hits: (scaleSearch.json.hits ?? []).map((hit) => hit.id),
      leaked: (scaleSearch.json.hits ?? []).filter((hit) => hit.wing === 'beta').map((hit) => hit.id),
    });
  }
  report.scale.push({
    records: 10000,
    skipped: true,
    reason: 'A 10,000-record MiniLM index was not run in this pass. 100 and 1,000 were measured.',
  });
} finally {
  rmSync(work, { recursive: true, force: true });
}

const out = path.join(experiment, 'last-run.json');
writeFileSync(out, `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify(report, null, 2));
