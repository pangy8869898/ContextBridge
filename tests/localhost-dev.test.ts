import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

it('keeps the simulated demo separate from the live development workspace', () => {
  const pkg = JSON.parse(readFileSync(path.join(repo, 'package.json'), 'utf8')) as {
    scripts: { dev?: string };
  };
  const demo = readFileSync(path.join(repo, 'apps/showcase/src/Demo.tsx'), 'utf8');
  const live = readFileSync(path.join(repo, 'apps/showcase/src/live/Workspace.tsx'), 'utf8');
  const app = readFileSync(path.join(repo, 'apps/showcase/src/App.tsx'), 'utf8');
  const launcher = readFileSync(path.join(repo, 'scripts/dev.mjs'), 'utf8');
  const vite = readFileSync(path.join(repo, 'apps/showcase/vite.config.ts'), 'utf8');

  expect(pkg.scripts.dev).toBe('node scripts/dev.mjs');
  expect(demo).toContain('simulated');
  expect(demo).not.toContain('/api/v1/');
  expect(live).toContain('/api/v1/health');
  expect(live).toContain('Simulated demo records are not shown');
  expect(live).not.toContain('PLAN');
  expect(app).toContain('id="demo"');
  expect(app).toContain('id="develop"');
  expect(launcher).toContain('.tmp');
  expect(launcher).toContain('contextbridge-dev');
  expect(launcher).toContain('47322');
  expect(launcher).not.toContain('homedir');
  expect(vite).toContain('CONTEXTBRIDGE_DEV_CORE');
  expect(vite).toContain('auth-token');
});
