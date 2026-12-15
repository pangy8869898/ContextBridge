import type { PacketBody } from './schemas.js';

/**
 * Deterministic Markdown rendering.
 * The same packet and hash always produce the same string.
 * This file is a human-readable copy. It is not hashed and it is not authoritative.
 * No model is used to produce it.
 */
export function renderPacketMarkdown(body: PacketBody, sha256: string): string {
  const lines: string[] = [
    '# ContextBridge packet',
    '',
    'This Markdown is a human-readable copy. The JSON envelope is authoritative.',
    'A verified file hash does not mean a coding agent has read this file.',
    'A verified composer does not mean the message was sent.',
    '',
    `- schema: ${body.schema}`,
    `- id: ${body.id}`,
    `- parent_id: ${body.parent_id ?? ''}`,
    `- created_at: ${body.created_at}`,
    `- source_client: ${body.source_client}`,
    `- source_ref: ${body.source_ref}`,
    `- canonical_sha256: ${sha256}`,
    '',
    '## Messages',
    '',
  ];
  const messages = [...body.messages].sort((left, right) => {
    if (left.ordinal !== right.ordinal) return left.ordinal - right.ordinal;
    if (left.id < right.id) return -1;
    if (left.id > right.id) return 1;
    return 0;
  });
  for (const message of messages) {
    lines.push(`### ${message.ordinal}. ${message.role}`);
    lines.push('');
    lines.push(`- id: ${message.id}`);
    lines.push(`- source_message_id: ${message.source_message_id}`);
    lines.push(`- captured_at: ${message.captured_at}`);
    lines.push('');
    lines.push(message.text);
    lines.push('');
  }
  lines.push('## Artifacts');
  lines.push('');
  if (body.artifacts.length === 0) {
    lines.push('(none)');
    lines.push('');
  } else {
    for (const artifact of body.artifacts) {
      lines.push(
        `- ${artifact.relative_path} (${artifact.byte_length} bytes, sha256 ${artifact.sha256}, ${artifact.media_type})`,
      );
    }
    lines.push('');
  }
  return lines.join('\n');
}
