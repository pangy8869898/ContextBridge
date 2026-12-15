import { createHash, randomBytes } from 'node:crypto';
import {
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  DIGEST_CHUNK,
  atomicCreateExclusive,
  atomicReplace,
  confine,
  fileDigest,
} from '../src/index.js';
import { tempDir } from './helpers.js';

describe('path confinement and atomic writes', () => {
  it('rejects parent traversal, absolute paths, and symlink escapes', () => {
    const dir = tempDir();
    const root = path.join(dir, 'project');
    const outside = path.join(dir, 'outside');
    mkdirSync(root);
    mkdirSync(outside);
    writeFileSync(path.join(outside, 'secret'), 'nope');
    symlinkSync(outside, path.join(root, 'link'));
    symlinkSync(path.join(outside, 'secret'), path.join(root, 'escape'));
    expect(() => confine(root, '../outside/secret')).toThrow(/parent traversal/);
    expect(() => confine(root, '/etc/passwd')).toThrow(/parent traversal/);
    expect(() => confine(root, 'link')).toThrow(/symlink/);
    expect(() => confine(root, 'link/secret')).toThrow(/symlink/);
    expect(() => confine(root, 'escape')).toThrow(/symlink/);
  });

  it('hashes files in chunks, including an empty file', () => {
    const dir = tempDir();
    const data = Buffer.concat([randomBytes(300_000), Buffer.from('tail')]);
    const file = path.join(dir, 'big.bin');
    writeFileSync(file, data);
    expect(fileDigest(file, 4096)).toBe(createHash('sha256').update(data).digest('hex'));
    const empty = path.join(dir, 'empty.bin');
    writeFileSync(empty, Buffer.alloc(0));
    expect(fileDigest(empty)).toBe(createHash('sha256').update('').digest('hex'));
    const source = readFileSync(new URL('../src/digest.ts', import.meta.url), 'utf8');
    expect(source.includes('readFileSync')).toBe(false);
    expect(source.includes('readFile(')).toBe(false);
    expect(DIGEST_CHUNK).toBeGreaterThan(4096);
  });

  it('refuses to overwrite and leaves the existing bytes in place', () => {
    const dir = tempDir();
    const file = path.join(dir, 'packet.json');
    writeFileSync(file, 'original');
    expect(() => atomicCreateExclusive(file, Buffer.from('new'))).toThrow(/overwrite/);
    expect(readFileSync(file, 'utf8')).toBe('original');
    expect(readdirSync(dir).filter((name) => name.includes('.tmp'))).toEqual([]);
  });

  it('removes the temp file when the commit fails', () => {
    const dir = tempDir();
    const file = path.join(dir, 'live.txt');
    writeFileSync(file, 'before');
    const before = readFileSync(file);
    expect(() =>
      atomicReplace(file, Buffer.from('after'), {
        commit() {
          throw new Error('simulated interruption');
        },
      }),
    ).toThrow(/simulated interruption/);
    expect(readFileSync(file)).toEqual(before);
    expect(readdirSync(dir)).toEqual(['live.txt']);
    expect(lstatSync(file).isSymbolicLink()).toBe(false);
  });
});
