import { randomBytes } from 'node:crypto';
import {
  closeSync,
  constants,
  fsyncSync,
  linkSync,
  lstatSync,
  mkdirSync,
  openSync,
  readFileSync,
  realpathSync,
  renameSync,
  unlinkSync,
  writeSync,
  type Stats,
} from 'node:fs';
import path from 'node:path';

import { MAX_PACKET_BYTES, isSafeRelativePath } from '@contextbridge/protocol';

import { ContextBridgeError } from './errors.js';

/**
 * Path confinement, exclusive create, and atomic replace.
 *
 * The checks follow cross-agent-handoff `handoff.py` `local` and `atomic`
 * (kristianrolando/cross-agent-handoff @ 8c8d870fc521ccf2f7f43821ed4faf3d55e4529b),
 * copyright (c) 2026 Kristian Rolando Limantara, MIT License.
 * The full permission notice is in digest.ts and THIRD_PARTY_NOTICES.md.
 *
 * Modifications: every path component is refused if it is a symlink, not only
 * the final component. Packet files are created with link(2) so an existing
 * destination fails and is left unchanged. `atomicReplace` is reserved for
 * the exchange manifest, which is an index rather than a packet. A failed
 * commit unlinks the temp file and leaves the destination bytes in place.
 * This is not a power-loss guarantee.
 */

export class PathGuardError extends Error {
  readonly code = 'PATH_REFUSED';

  constructor(message: string) {
    super(message);
    this.name = 'PathGuardError';
  }
}

export function resolveProjectRoot(input: string): string {
  const abs = path.resolve(input);
  let stat: Stats;
  try {
    stat = lstatSync(abs);
  } catch {
    throw new PathGuardError('Project root does not exist.');
  }
  if (stat.isSymbolicLink()) throw new PathGuardError('Project root must not be a symlink.');
  if (!stat.isDirectory()) throw new PathGuardError('Project root must be a directory.');
  const real = realpathSync(abs);
  if (real !== abs) throw new PathGuardError('Project root must not be reached through a symlink.');
  return real;
}

function inside(root: string, candidate: string): boolean {
  const relative = path.relative(root, candidate);
  return (
    relative !== '' &&
    !relative.startsWith(`..${path.sep}`) &&
    relative !== '..' &&
    !path.isAbsolute(relative)
  );
}

/**
 * Resolve `relativeName` inside `root`.
 * Rejects absolute paths, `..`, `.`, empty segments, and any symlink component.
 * The final component may be missing (a new file). Intermediate components must exist.
 */
export function confine(root: string, relativeName: string): string {
  if (!isSafeRelativePath(relativeName)) {
    throw new PathGuardError('Use a project-relative path without parent traversal.');
  }
  const realRoot = resolveProjectRoot(root);
  const parts = relativeName.split('/');
  let current = realRoot;
  for (let index = 0; index < parts.length; index += 1) {
    const part = parts[index];
    if (part === undefined)
      throw new PathGuardError('Use a project-relative path without parent traversal.');
    const next = path.join(current, part);
    let stat: Stats;
    try {
      stat = lstatSync(next);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code !== 'ENOENT') throw error;
      if (index !== parts.length - 1) {
        throw new PathGuardError('Path must resolve inside the project and not be a symlink.');
      }
      if (!inside(realRoot, next)) {
        throw new PathGuardError('Path must resolve inside the project and not be a symlink.');
      }
      return next;
    }
    if (stat.isSymbolicLink()) {
      throw new PathGuardError('Path must resolve inside the project and not be a symlink.');
    }
    current = next;
  }
  const real = realpathSync(current);
  if (!inside(realRoot, real)) {
    throw new PathGuardError('Path must resolve inside the project and not be a symlink.');
  }
  return real;
}

export function ensureDirInside(root: string, relativeDir: string): string {
  if (!isSafeRelativePath(relativeDir)) {
    throw new PathGuardError('Use a project-relative path without parent traversal.');
  }
  const realRoot = resolveProjectRoot(root);
  let current = realRoot;
  for (const part of relativeDir.split('/')) {
    const next = path.join(current, part);
    let stat: Stats | undefined;
    try {
      stat = lstatSync(next);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      mkdirSync(next, { mode: 0o755 });
      current = next;
      continue;
    }
    if (stat.isSymbolicLink() || !stat.isDirectory()) {
      throw new PathGuardError('Path must resolve inside the project and not be a symlink.');
    }
    current = next;
  }
  if (!inside(realRoot, current) && current !== realRoot) {
    throw new PathGuardError('Path must resolve inside the project and not be a symlink.');
  }
  return current;
}

export interface WriteHooks {
  /** Test seam. Runs after the temp file is durable and before it is published. */
  beforeCommit?: () => void;
}

function writeTemp(dest: string, data: Buffer): string {
  const dir = path.dirname(dest);
  const tmp = path.join(dir, `.${path.basename(dest)}.${randomBytes(8).toString('hex')}.tmp`);
  const fd = openSync(tmp, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL, 0o644);
  try {
    let offset = 0;
    while (offset < data.length) {
      offset += writeSync(fd, data, offset);
    }
    fsyncSync(fd);
  } catch (error) {
    closeSync(fd);
    unlinkQuiet(tmp);
    throw error;
  }
  closeSync(fd);
  return tmp;
}

function unlinkQuiet(file: string): void {
  try {
    unlinkSync(file);
  } catch {
    // The temp name is already gone.
  }
}

/** Create `dest` only if it does not exist. An existing file, including a symlink, is left unchanged. */
export function atomicCreateExclusive(dest: string, data: Buffer, hooks?: WriteHooks): void {
  const tmp = writeTemp(dest, data);
  try {
    try {
      lstatSync(dest);
      throw new PathGuardError('Refusing to overwrite an existing file.');
    } catch (error) {
      if (error instanceof PathGuardError) throw error;
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
    hooks?.beforeCommit?.();
    linkSync(tmp, dest);
  } catch (error) {
    unlinkQuiet(tmp);
    throw error;
  }
  unlinkQuiet(tmp);
}

/**
 * Replace or create `dest`. Used for the manifest index only.
 * If `commit` throws, the previous destination bytes remain and the temp file is removed.
 */
export function atomicReplace(
  dest: string,
  data: Buffer,
  hooks?: WriteHooks & { commit?: (tmp: string, dest: string) => void },
): void {
  const tmp = writeTemp(dest, data);
  try {
    hooks?.beforeCommit?.();
    const commit = hooks?.commit ?? ((from: string, to: string) => renameSync(from, to));
    commit(tmp, dest);
  } catch (error) {
    unlinkQuiet(tmp);
    throw error;
  }
  unlinkQuiet(tmp);
}

const GITIGNORE_ENTRIES = new Set([
  '.contextbridge',
  '.contextbridge/',
  '/.contextbridge',
  '/.contextbridge/',
  '.contextbridge/**',
  '**/.contextbridge/',
  '**/.contextbridge/**',
]);

export function gitignoreStatus(root: string): { git: boolean; ignored: boolean } {
  const realRoot = resolveProjectRoot(root);
  let git = false;
  try {
    lstatSync(path.join(realRoot, '.git'));
    git = true;
  } catch {
    git = false;
  }
  if (!git) return { git: false, ignored: false };
  const ignorePath = path.join(realRoot, '.gitignore');
  let stat: Stats;
  try {
    stat = lstatSync(ignorePath);
  } catch {
    return { git: true, ignored: false };
  }
  if (stat.isSymbolicLink()) throw new PathGuardError('Refusing to read a symlinked .gitignore.');
  const text = readFileSync(ignorePath, 'utf8');
  const ignored = text.split(/\r?\n/).some((line) => GITIGNORE_ENTRIES.has(line.trim()));
  return { git: true, ignored };
}

/** Read a file the person named. Symlinks are refused. The bytes are data, never executed. */
export function readNamedFile(filePath: string, maxBytes = MAX_PACKET_BYTES): Buffer {
  const abs = path.resolve(filePath);
  let stat: Stats;
  try {
    stat = lstatSync(abs);
  } catch {
    throw new ContextBridgeError('FILE_MISSING', `File does not exist: ${abs}`);
  }
  if (stat.isSymbolicLink()) {
    throw new PathGuardError('Refusing to read a symlink. Pass the real file path.');
  }
  if (!stat.isFile()) throw new ContextBridgeError('FILE_NOT_REGULAR', 'Expected a regular file.');
  if (stat.size > maxBytes) {
    throw new ContextBridgeError(
      'PACKET_TOO_LARGE',
      `File is ${stat.size} bytes; the limit is ${maxBytes}.`,
    );
  }
  return readFileSync(abs);
}
