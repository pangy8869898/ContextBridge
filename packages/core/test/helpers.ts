import { mkdtempSync, mkdirSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

export function tempDir(): string {
  const base = path.join(repo, '.tmp');
  mkdirSync(base, { recursive: true });
  return realpathSync(mkdtempSync(path.join(base, 'case-')));
}
