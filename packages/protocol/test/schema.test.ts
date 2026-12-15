import { describe, expect, it } from 'vitest';

import {
  renderPacketMarkdown,
  packetBodySchema,
  verifyEnvelopeBytes,
  sealPacket,
} from '../src/index.js';
import type { PacketBody } from '../src/index.js';

const base: PacketBody = {
  schema: 'contextbridge.packet/1',
  id: '11111111-1111-4111-8111-111111111111',
  parent_id: null,
  created_at: '2026-12-15T19:00:00.000Z',
  source_client: 'chatgpt',
  source_ref: 'note',
  messages: [
    {
      id: '22222222-2222-4222-8222-222222222222',
      role: 'user',
      text: 'one',
      ordinal: 0,
      source_message_id: '',
      captured_at: '2026-12-15T19:00:00.000Z',
    },
  ],
  artifacts: [],
  selection: { message_ids: ['22222222-2222-4222-8222-222222222222'], artifact_ids: [] },
};

describe('packet schema', () => {
  it('rejects an empty message list, a reversed ordinal, and an extra key', () => {
    expect(
      packetBodySchema.safeParse({
        ...base,
        messages: [],
        selection: { message_ids: [], artifact_ids: [] },
      }).success,
    ).toBe(false);
    const reversed: PacketBody = {
      ...base,
      messages: [
        { ...base.messages[0], ordinal: 2 },
        {
          id: '33333333-3333-4333-8333-333333333333',
          role: 'assistant',
          text: 'two',
          ordinal: 1,
          source_message_id: '',
          captured_at: '2026-12-15T19:00:00.000Z',
        },
      ],
      selection: {
        message_ids: [
          '22222222-2222-4222-8222-222222222222',
          '33333333-3333-4333-8333-333333333333',
        ],
        artifact_ids: [],
      },
    };
    expect(packetBodySchema.safeParse(reversed).success).toBe(false);
    expect(packetBodySchema.safeParse({ ...base, extra: true }).success).toBe(false);
  });

  it('renders markdown deterministically and says the JSON is authoritative', () => {
    const sealed = sealPacket(base);
    const markdown = renderPacketMarkdown(sealed.body, sealed.sha256);
    expect(markdown).toBe(renderPacketMarkdown(sealed.body, sealed.sha256));
    expect(markdown).toContain('JSON envelope is authoritative');
    expect(markdown).toContain('does not mean a coding agent has read this file');
    expect(markdown).toContain('one');
    const parsed = verifyEnvelopeBytes(Buffer.from(sealed.envelopeCanonical));
    expect(parsed.body.messages[0]?.text).toBe('one');
  });
});
