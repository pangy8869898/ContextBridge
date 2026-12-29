import { randomUUID } from 'node:crypto';
import { lstatSync, readdirSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { MAX_PACKET_BYTES } from '@contextbridge/protocol';
import { scanForSecrets } from '@contextbridge/privacy';
import { withTransaction } from './db.js';
import { digest } from './digest.js';
import { ContextBridgeError } from './errors.js';
import { captureMessage, requireOpenProject } from './memory.js';
import { confine, readNamedFile } from './paths.js';
import type { ContextStore } from './store.js';

function refuse(
  message = 'Incomplete or unsupported conversations.json. Supply text chats with a current branch.',
): never {
  throw new ContextBridgeError('SCHEMA_INVALID', message);
}

function object(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) refuse();
  return value as Record<string, unknown>;
}

type Part = { role: 'assistant' | 'user' | 'unknown'; text: string };
type Item = { kind: 'chat' | 'instructions' | 'file'; label: string; messages: Part[] };

function chats(text: string): Item[] {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    refuse('Invalid or truncated conversations.json.');
  }
  if (!Array.isArray(data) || !data.length) refuse();
  return data.map((raw) => {
    const { title, mapping, current_node } = object(raw);
    if (typeof title !== 'string' || !title.trim() || typeof current_node !== 'string') refuse();
    const nodes = object(mapping);
    const seen = new Set<string>();
    const messages: Part[] = [];
    let id: unknown = current_node;
    while (id !== null) {
      if (typeof id !== 'string' || seen.has(id) || !Object.hasOwn(nodes, id)) refuse();
      seen.add(id);
      const node = object(nodes[id]);
      id = node.parent;
      if (node.message === null && id === null) continue;
      const message = object(node.message);
      const role = object(message.author).role;
      if (role === 'system' || role === 'tool') continue;
      if (role !== 'assistant' && role !== 'user') refuse();
      const { content_type, parts } = object(message.content);
      if (content_type !== 'text' || !Array.isArray(parts) || !parts.length) refuse();
      for (const part of parts.slice().reverse()) {
        if (typeof part !== 'string' || !part.trim()) refuse();
        messages.push({ role, text: part });
      }
    }
    if (!messages.length) refuse();
    return { kind: 'chat', label: title, messages: messages.reverse() };
  });
}

const allowed = /\.(txt|md|py|r|sql|ts|js|swift|csv)$/i;
const privateName = /(cookie|token|session|credential|password|login|secret|auth|browser)/i;

export function previewChatGPT(store: ContextStore, projectId: string, paths: string[]) {
  requireOpenProject(store, projectId);
  if (!paths.length || paths.length > 500) refuse('Choose one folder or up to 500 files.');
  let remaining = MAX_PACKET_BYTES;
  let projectName: string | undefined;
  const raw: Item[] = [];
  function read(root: string, name: string) {
    const bytes = readNamedFile(confine(root, name), remaining);
    remaining -= bytes.length;
    let text: string;
    try {
      text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
    } catch {
      refuse('Choose UTF-8 text files.');
    }
    if (!text.trim() || text.includes('\0') || Buffer.from(text).toString() !== text)
      refuse('Empty or binary file.');
    if (name === 'conversations.json') {
      for (const chat of chats(text)) raw.push(chat);
    } else if (name === 'project-name.txt') {
      projectName = text.trim();
    } else {
      const kind = /^instructions\.(md|txt)$/i.test(name) ? 'instructions' : 'file';
      raw.push({ kind, label: name, messages: [{ role: 'unknown', text }] });
    }
  }
  for (const input of paths) {
    if (!input.trim() || input.includes('\\') || input.split('/').includes('..'))
      refuse('Unsafe path.');
    const full = path.resolve(input);
    if (privateName.test(path.basename(full)) && allowed.test(full))
      refuse('Private file refused.');
    if (
      /\/(?:\.(?:codex|claude|grok|cursor|contextbridge|ssh|config)|Library|AppData|(?:ChatGPT|Cursor|Codex)\.app)(?:\/|$)/i.test(
        full,
      ) ||
      full === '/' ||
      realpathSync(full) !== full
    )
      refuse('Private directory or symlink refused.');
    if (lstatSync(full).isDirectory()) {
      if (paths.length !== 1) refuse('Choose only one folder.');
      const names = readdirSync(full).sort();
      const exporting = names.includes('conversations.json');
      if (
        !exporting &&
        names.some((n) => /^(conversations.*\.json|chat\.html|user\.json)$/i.test(n))
      )
        refuse();
      const selected = names.filter(
        (n) =>
          n === 'conversations.json' ||
          (!n.startsWith('.') && !privateName.test(n) && allowed.test(n)),
      );
      if (selected.length > 500) refuse('Select fewer files.');
      for (const name of selected) read(full, name);
    } else {
      const name = path.basename(full);
      if (
        name !== 'conversations.json' &&
        (name.startsWith('.') || privateName.test(name) || !allowed.test(name))
      )
        refuse('Choose conversations.json, an extracted folder, or non-private text files.');
      read(path.dirname(full), name);
    }
  }
  if (!raw.length) refuse('No supported ChatGPT content. Extract the export or select text files.');
  if (raw.reduce((count, item) => count + item.messages.length, 0) > 5000)
    refuse('Select at most 5000 text records.');
  const items = raw.map((item, i) => {
    if (
      item.label.length > 200 ||
      item.label.includes('\0') ||
      Buffer.from(item.label).toString() !== item.label
    )
      refuse('Invalid label or title over 200 characters.');
    const findings = scanForSecrets(item.label);
    for (const { text } of item.messages) {
      if (text.includes('\0') || Buffer.from(text).toString() !== text) refuse();
      for (const finding of scanForSecrets(text)) findings.push(finding);
    }
    return { ...item, id: String(i + 1), findings: findings.map((f) => f.category) };
  });
  return {
    projectId,
    projectName,
    items,
    previewId: digest(JSON.stringify([projectId, projectName, items])),
  };
}

export function importChatGPT(
  store: ContextStore,
  projectId: string,
  paths: string[],
  previewId: string,
  ids: string[],
  confirm: boolean,
  acknowledge: boolean,
) {
  const preview = previewChatGPT(store, projectId, paths);
  const selected = preview.items.filter((item) => ids.includes(item.id));
  if (
    confirm !== true ||
    previewId !== preview.previewId ||
    !ids.length ||
    ids.length !== selected.length
  )
    refuse('Preview again and confirm a valid selection.');
  const credentials = new Set([
    'cookie',
    'jwt',
    'token',
    'authHeader',
    'apiKey',
    'privateKey',
    'password',
  ]);
  if (selected.some((item) => item.findings.some((category) => credentials.has(category))))
    refuse('Remove possible credentials, cookies or tokens from the selection and preview again.');
  if (acknowledge !== true && selected.some((item) => item.findings.length))
    throw new ContextBridgeError(
      'PRIVACY_REVIEW_REQUIRED',
      'Review and acknowledge the selected privacy findings.',
    );
  return withTransaction(store.database, () => ({
    messageIds: selected.flatMap((item) => {
      // Resolve lazily after deduplication so a repeat creates no empty session.
      const importSource = { title: item.label, externalRef: 'chatgpt_import:' + randomUUID() };
      return item.messages.map(
        ({ role, text }) =>
          captureMessage(store, {
            projectId,
            clientId: 'chatgpt',
            role,
            text,
            captureMethod: 'chatgpt_import',
            importSource,
            confirm: false,
          }).id,
      );
    }),
  }));
}
