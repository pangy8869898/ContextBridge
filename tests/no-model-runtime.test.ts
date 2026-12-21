import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const forbiddenDependencies = [
  'openai',
  '@anthropic-ai/sdk',
  'ollama',
  'langchain',
  '@xenova/transformers',
  '@huggingface/transformers',
  'chromadb',
];

const forbiddenSource = [
  'api.openai.com',
  'api.anthropic.com',
  'api.x.ai',
  '/backend-api',
  'child_process',
  "from 'ollama'",
];

describe('runtime boundaries', () => {
  it('does not depend on a model, embedding, or provider SDK', () => {
    for (const file of packageJsons(root)) {
      const json = JSON.parse(readFileSync(file, 'utf8')) as {
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
      };
      const names = [
        ...Object.keys(json.dependencies ?? {}),
        ...Object.keys(json.devDependencies ?? {}),
      ];
      for (const forbidden of forbiddenDependencies) {
        expect(names, file).not.toContain(forbidden);
      }
    }
  });

  it('does not call a provider, spawn a vendor CLI, or read ChatGPT private APIs', () => {
    const files = sourceFiles(path.join(root, 'packages'))
      .concat(sourceFiles(path.join(root, 'experiments')))
      .concat(sourceFiles(path.join(root, 'apps')));
    expect(files.length).toBeGreaterThan(10);
    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      for (const needle of forbiddenSource) {
        expect(text, `${file} contains ${needle}`).not.toContain(needle);
      }
    }
  });
});

function packageJsons(dir: string): string[] {
  return walk(dir).filter(
    (file) => file.endsWith('package.json') && !file.includes(`${path.sep}node_modules${path.sep}`),
  );
}

function sourceFiles(dir: string): string[] {
  return walk(dir).filter(
    (file) =>
      (file.endsWith('.ts') || file.endsWith('.js')) &&
      !file.endsWith('.d.ts') &&
      !file.includes(`${path.sep}node_modules${path.sep}`) &&
      !file.includes(`${path.sep}dist${path.sep}`) &&
      (file.includes(`${path.sep}src${path.sep}`) || file.includes(`${path.sep}apps${path.sep}`)),
  );
}

function walk(dir: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry === 'dist' || entry === '.git' || entry === '.tmp') continue;
    const full = path.join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) found.push(...walk(full));
    else found.push(full);
  }
  return found;
}
