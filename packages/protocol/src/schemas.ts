import { z } from 'zod';

import { CLIENT_IDS } from './clients.js';
import { isSafeRelativePath } from './paths.js';
import { SHA256_HEX } from './hash.js';

export const PACKET_SCHEMA = 'contextbridge.packet/1';
export const PACKET_MEDIA_TYPE = 'application/vnd.contextbridge.packet+json';
export const MANIFEST_SCHEMA = 'contextbridge.manifest/1';

export const MAX_PACKET_BYTES = 8 * 1024 * 1024;
export const MAX_ATTACHMENT_BYTES = 32 * 1024 * 1024;
export const MAX_MESSAGES = 500;

const uuid = z.string().uuid();
const isoTime = z.string().datetime({ offset: true });
const sha256 = z.string().regex(SHA256_HEX);

export const messageSchema = z
  .object({
    id: uuid,
    role: z.enum(['user', 'assistant', 'unknown']),
    text: z.string(),
    ordinal: z.number().int().nonnegative(),
    source_message_id: z.string(),
    captured_at: isoTime,
  })
  .strict();

export const artifactSchema = z
  .object({
    id: uuid,
    relative_path: z.string().refine(isSafeRelativePath, 'Artifact path must be a relative path.'),
    sha256,
    media_type: z.string().min(1).max(200),
    byte_length: z.number().int().nonnegative(),
  })
  .strict();

export const packetBodySchema = z
  .object({
    schema: z.literal(PACKET_SCHEMA),
    id: uuid,
    parent_id: uuid.nullable(),
    created_at: isoTime,
    source_client: z.enum(CLIENT_IDS),
    source_ref: z.string().min(1).max(2000),
    messages: z.array(messageSchema).min(1).max(MAX_MESSAGES),
    artifacts: z.array(artifactSchema).max(100),
    selection: z
      .object({
        message_ids: z.array(uuid),
        artifact_ids: z.array(uuid),
      })
      .strict(),
  })
  .strict()
  .superRefine((body, ctx) => {
    const messageIds = body.messages.map((message) => message.id);
    if (new Set(messageIds).size !== messageIds.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Message ids must be unique.',
        path: ['messages'],
      });
    }
    const ordinals = body.messages.map((message) => message.ordinal);
    if (new Set(ordinals).size !== ordinals.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Message ordinals must be unique.',
        path: ['messages'],
      });
    }
    for (let i = 1; i < body.messages.length; i += 1) {
      const previous = body.messages[i - 1];
      const current = body.messages[i];
      if (previous && current && current.ordinal < previous.ordinal) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Messages must be ordered by ascending ordinal.',
          path: ['messages', i, 'ordinal'],
        });
        break;
      }
    }
    if (body.selection.message_ids.join('\n') !== messageIds.join('\n')) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'selection.message_ids must equal the embedded message ids in order.',
        path: ['selection', 'message_ids'],
      });
    }
    const artifactIds = body.artifacts.map((artifact) => artifact.id);
    if (new Set(artifactIds).size !== artifactIds.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Artifact ids must be unique.',
        path: ['artifacts'],
      });
    }
    if (body.selection.artifact_ids.join('\n') !== artifactIds.join('\n')) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'selection.artifact_ids must equal the embedded artifact ids in order.',
        path: ['selection', 'artifact_ids'],
      });
    }
    if (body.parent_id === body.id) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'A packet cannot be its own parent.',
        path: ['parent_id'],
      });
    }
  });

export type PacketMessage = z.infer<typeof messageSchema>;
export type PacketArtifact = z.infer<typeof artifactSchema>;
export type PacketBody = z.infer<typeof packetBodySchema>;

export const envelopeSchema = z
  .object({
    schema: z.literal(PACKET_SCHEMA),
    canonical_sha256: sha256,
    body: z.unknown(),
  })
  .strict();

export type PacketEnvelope = {
  schema: typeof PACKET_SCHEMA;
  canonical_sha256: string;
  body: PacketBody;
};

export const manifestEntrySchema = z
  .object({
    packet_id: uuid,
    transfer_id: uuid,
    destination_client_id: z.enum(CLIENT_IDS),
    json_path: z.string().refine(isSafeRelativePath, 'Manifest paths must be relative.'),
    markdown_path: z.string().refine(isSafeRelativePath, 'Manifest paths must be relative.'),
    canonical_sha256: sha256,
    written_at: isoTime,
  })
  .strict();

export const manifestSchema = z
  .object({
    schema: z.literal(MANIFEST_SCHEMA),
    exports: z.array(manifestEntrySchema),
  })
  .strict();

export type ExchangeManifest = z.infer<typeof manifestSchema>;

export function emptyManifest(): ExchangeManifest {
  return { schema: MANIFEST_SCHEMA, exports: [] };
}
