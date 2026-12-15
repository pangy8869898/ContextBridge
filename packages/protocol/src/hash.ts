import { createHash } from 'node:crypto';

/** Lowercase hex SHA-256 of a canonical JSON string or of raw bytes. */
export function sha256Hex(data: string | Uint8Array): string {
  const hash = createHash('sha256');
  if (typeof data === 'string') hash.update(data, 'utf8');
  else hash.update(data);
  return hash.digest('hex');
}

export const SHA256_HEX = /^[0-9a-f]{64}$/;
