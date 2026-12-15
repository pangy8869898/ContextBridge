import { createHash } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import {
  ProtocolError,
  canonicalize,
  sealPacket,
  sha256Hex,
  verifyEnvelopeBytes,
} from '../src/index.js';
import type { PacketBody } from '../src/index.js';

describe('canonical JSON', () => {
  it('sorts keys and escapes newlines without changing unicode', () => {
    const canonical = canonicalize({ b: 'café\nline', a: 1 });
    expect(canonical).toBe('{"a":1,"b":"café\\nline"}');
    expect(sha256Hex(canonical)).toBe(
      'e80a8ffdb5bc8ba4fefae6f2a992932ceef5602db51535e8dc77d756859fb7cd',
    );
    expect(sha256Hex(canonical)).toBe(createHash('sha256').update(canonical, 'utf8').digest('hex'));
  });

  it('is stable across two calls and keeps array order', () => {
    const value = { z: { b: 1, a: 2 }, a: [1, { d: 1, c: 2 }] };
    expect(canonicalize(value)).toBe(canonicalize(value));
    expect(canonicalize(value)).toBe('{"a":[1,{"c":2,"d":1}],"z":{"a":2,"b":1}}');
    expect(sha256Hex(canonicalize(value))).toBe(
      'f0e61f2c66bdedd570fe525de89fa1922db3e09860c87990115ef4c583554d61',
    );
  });

  it('rejects floats, undefined, and non-plain objects', () => {
    expect(() => canonicalize(1.5)).toThrow(ProtocolError);
    expect(() => canonicalize({ a: undefined })).toThrow(ProtocolError);
    expect(() => canonicalize(new Date())).toThrow(ProtocolError);
  });

  it('changes the hash when one message character changes', () => {
    const first = sample('hello');
    const second = sample('hellp');
    expect(sealPacket(first).sha256).not.toBe(sealPacket(second).sha256);
  });

  it('round-trips an envelope and rejects a mismatched hash', () => {
    const sealed = sealPacket(sample('line one\nline two café'));
    const again = verifyEnvelopeBytes(Buffer.from(sealed.envelopeCanonical, 'utf8'));
    expect(again.sha256).toBe(sealed.sha256);
    expect(again.canonical).toBe(sealed.canonical);
    const broken = JSON.parse(sealed.envelopeCanonical) as { canonical_sha256: string };
    broken.canonical_sha256 = 'a'.repeat(64);
    expect(() => verifyEnvelopeBytes(Buffer.from(JSON.stringify(broken), 'utf8'))).toThrow(
      /does not match/,
    );
  });
});

function sample(text: string): PacketBody {
  return {
    schema: 'contextbridge.packet/1',
    id: '11111111-1111-4111-8111-111111111111',
    parent_id: null,
    created_at: '2026-12-15T19:00:00.000Z',
    source_client: 'chatgpt',
    source_ref: 'https://chatgpt.com/c/example',
    messages: [
      {
        id: '22222222-2222-4222-8222-222222222222',
        role: 'user',
        text,
        ordinal: 0,
        source_message_id: 'src-1',
        captured_at: '2026-12-15T19:00:00.000Z',
      },
    ],
    artifacts: [],
    selection: {
      message_ids: ['22222222-2222-4222-8222-222222222222'],
      artifact_ids: [],
    },
  };
}
