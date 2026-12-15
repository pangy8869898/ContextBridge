import { randomBytes, timingSafeEqual } from 'node:crypto';
import { chmodSync, lstatSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { ContextBridgeError } from './errors.js';

/** Local API token. Mode 0600. Never sent to a page's JavaScript world. */
export function ensureAuthToken(storageRoot: string): string {
  const file = path.join(storageRoot, 'config', 'auth-token');
  try {
    const stat = lstatSync(file);
    if (stat.isSymbolicLink() || !stat.isFile()) {
      throw new ContextBridgeError('TOKEN_FILE', 'The auth token path is not a regular file.');
    }
    const token = readFileSync(file, 'utf8').trim();
    if (token.length < 32) {
      throw new ContextBridgeError('TOKEN_FILE', 'The auth token file is too short.');
    }
    chmodSync(file, 0o600);
    return token;
  } catch (error) {
    if (error instanceof ContextBridgeError) throw error;
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  const token = randomBytes(32).toString('hex');
  writeFileSync(file, `${token}\n`, { mode: 0o600, flag: 'wx' });
  chmodSync(file, 0o600);
  return token;
}

export function tokenEquals(presented: string | undefined, expected: string): boolean {
  if (presented === undefined || presented.length !== expected.length || expected.length < 32) {
    return false;
  }
  return timingSafeEqual(Buffer.from(presented), Buffer.from(expected));
}
