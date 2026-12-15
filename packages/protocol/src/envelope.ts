import { canonicalize } from './canonical.js';
import { ProtocolError } from './errors.js';
import { sha256Hex } from './hash.js';
import {
  MAX_PACKET_BYTES,
  PACKET_SCHEMA,
  envelopeSchema,
  packetBodySchema,
  type PacketBody,
  type PacketEnvelope,
} from './schemas.js';

export interface SealedPacket {
  body: PacketBody;
  canonical: string;
  sha256: string;
  envelope: PacketEnvelope;
  /** Canonical JSON of the envelope. This is the on-disk byte string, without a trailing newline. */
  envelopeCanonical: string;
}

export function sealPacket(body: PacketBody): SealedPacket {
  const parsed = packetBodySchema.parse(body);
  const canonical = canonicalize(parsed);
  const sha256 = sha256Hex(canonical);
  const envelope: PacketEnvelope = {
    schema: PACKET_SCHEMA,
    canonical_sha256: sha256,
    body: JSON.parse(canonical) as PacketBody,
  };
  return {
    body: parsed,
    canonical,
    sha256,
    envelope,
    envelopeCanonical: canonicalize(envelope),
  };
}

export function assertPacketByteLimit(byteLength: number): void {
  if (byteLength > MAX_PACKET_BYTES) {
    throw new ProtocolError(
      'PACKET_TOO_LARGE',
      `Packet envelope is ${byteLength} bytes; the limit is ${MAX_PACKET_BYTES}.`,
    );
  }
}

/**
 * Parse an envelope, hash the canonical form of `body`, and require an exact
 * match with `canonical_sha256`. The Core does not repair a mismatch.
 * The hash covers the body only. The envelope is a carrier.
 */
export function verifyEnvelopeBytes(bytes: Uint8Array): SealedPacket {
  assertPacketByteLimit(bytes.byteLength);
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(bytes).toString('utf8'));
  } catch {
    throw new ProtocolError('INVALID_JSON', 'Packet file is not JSON.');
  }
  const envelope = envelopeSchema.safeParse(parsed);
  if (!envelope.success) {
    throw new ProtocolError(
      'SCHEMA_INVALID',
      envelope.error.issues[0]?.message ?? 'Invalid envelope.',
    );
  }
  let canonical: string;
  try {
    canonical = canonicalize(envelope.data.body);
  } catch (error) {
    if (error instanceof ProtocolError) throw error;
    throw new ProtocolError('CANONICAL_TYPE', 'Packet body cannot be canonicalized.');
  }
  const actual = sha256Hex(canonical);
  if (actual !== envelope.data.canonical_sha256) {
    throw new ProtocolError(
      'HASH_MISMATCH',
      'canonical_sha256 does not match the canonical body. The file was not repaired.',
    );
  }
  const body = packetBodySchema.safeParse(JSON.parse(canonical));
  if (!body.success) {
    throw new ProtocolError(
      'SCHEMA_INVALID',
      body.error.issues[0]?.message ?? 'Invalid packet body.',
    );
  }
  return {
    body: body.data,
    canonical,
    sha256: actual,
    envelope: {
      schema: PACKET_SCHEMA,
      canonical_sha256: actual,
      body: body.data,
    },
    envelopeCanonical: canonicalize({
      schema: PACKET_SCHEMA,
      canonical_sha256: actual,
      body: JSON.parse(canonical) as PacketBody,
    }),
  };
}
