#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { RECEIPT_MEANINGS, type ClientId, type ReceiptCheck } from '@contextbridge/protocol';

import { importChatGPT, previewChatGPT } from './chatgpt-import.js';
import { ContextBridgeError } from './errors.js';
import { PathGuardError, readNamedFile } from './paths.js';
import { resolveMcpToken, runMcpStdio } from './mcp-stdio.js';
import { localCredential, syncLaunchers } from './local-mcp.js';
import { installRuntime } from './runtime-install.js';
import { startServer } from './server.js';
import { ContextStore, defaultStorageRoot, type NewMessageInput } from './store.js';

interface Io {
  stdout: (line: string) => void;
  stderr: (line: string) => void;
}

const BOOLEANS = new Set([
  'json',
  'confirm',
  'acknowledge-findings',
  'acknowledge-child',
  'accept-git-risk',
]);

interface Parsed {
  storage: string;
  json: boolean;
  command: string[];
  flags: Map<string, string[]>;
  positionals: string[];
}

export function main(argv: string[], io: Io = defaultIo()): number {
  try {
    const parsed = parse(argv);
    if (parsed.command[0] === 'install-runtime' && parsed.command.length === 1) {
      const from = optional(parsed, 'from');
      const installed =
        from === undefined
          ? installRuntime({ storage: parsed.storage })
          : installRuntime({ storage: parsed.storage, from });
      if (parsed.json) {
        io.stdout(JSON.stringify(installed, null, 2));
      } else {
        io.stdout(`Installed the Core runtime at ${installed.cli}`);
        io.stdout('Point MCP launchers at that CLI. Tokens stay in the existing token files.');
        io.stdout('This command does not edit Claude Desktop, Cursor, or ChatGPT configuration.');
      }
      return 0;
    }
    if (parsed.command[0] === 'mcp-stdio' && parsed.command.length === 1) {
      const url = process.env.CONTEXTBRIDGE_MCP_URL ?? 'http://127.0.0.1:47321/mcp';
      const token = resolveMcpToken(process.env, optional(parsed, 'token-file'));
      if (token.length < 32) {
        io.stderr(
          'Set CONTEXTBRIDGE_MCP_TOKEN, or CONTEXTBRIDGE_MCP_TOKEN_FILE to a file that contains CONTEXTBRIDGE_MCP_TOKEN. Use the MCP client token, not config/auth-token.',
        );
        return 1;
      }
      void runMcpStdio({
        url,
        token,
        stdin: process.stdin,
        stdout: process.stdout,
        stderr: process.stderr,
      }).catch((error: unknown) => {
        io.stderr(error instanceof Error ? error.message : 'MCP stdio adapter failed.');
        process.exitCode = 1;
      });
      return 0;
    }
    if (parsed.command[0] === 'sync-launchers') {
      io.stdout(JSON.stringify(syncLaunchers(parsed.storage, flag(parsed, 'confirm'))));
      return 0;
    }
    const store = ContextStore.open(parsed.storage);
    if (parsed.command[0] === 'serve' && parsed.command.length === 1) {
      const portText = optional(parsed, 'port');
      const port = portText === undefined ? 47321 : Number(portText);
      if (!Number.isInteger(port) || port < 0 || port > 65535) {
        throw usage('--port must be an integer from 0 to 65535');
      }
      void startServer(store, { port, log: (line) => io.stderr(line) }).then(
        (running) => {
          io.stdout(`ContextBridge listening on http://127.0.0.1:${running.port}/`);
          io.stdout(
            'The dashboard sets an HttpOnly cookie. config/auth-token is mode 0600 and is not printed.',
          );
        },
        (error: unknown) => {
          io.stderr(error instanceof Error ? error.message : 'Serve failed.');
          process.exit(1);
        },
      );
      return 0;
    }
    try {
      execute(store, parsed, io);
    } finally {
      store.close();
    }
    return 0;
  } catch (error) {
    const code = errorCode(error);
    const message = error instanceof Error ? error.message : 'Unknown error';
    if (code === 'USAGE') {
      io.stderr(message);
      return 2;
    }
    io.stderr(`${code ?? 'ERROR'}: ${message}`);
    return 1;
  }
}

function execute(store: ContextStore, parsed: Parsed, io: Io): void {
  const [group, action, ...rest] = parsed.command;
  const emit = (value: unknown): void => {
    io.stdout(parsed.json ? JSON.stringify(value, null, 2) : textOf(value));
  };
  if (group === 'chatgpt' && (action === 'preview' || action === 'import')) {
    const project = required(parsed, 'project');
    const paths = parsed.flags.get('path') ?? [];
    const result = action === 'preview' ? previewChatGPT(store, project, paths)
      : importChatGPT(store, project, paths, required(parsed, 'preview'), parsed.flags.get('item') ?? [],
          flag(parsed, 'confirm'), flag(parsed, 'acknowledge-findings'));
    io.stdout(JSON.stringify(result, null, 2));
    return;
  }
  if (group === 'init' && !action) {
    emit({ storage: store.storageRoot, migration: store.migrationVersion() });
    return;
  }
  if (group === 'project' && action === 'create') {
    const name = required(parsed, 'name');
    const root = optional(parsed, 'root');
    emit(store.createProject(root === undefined ? { name } : { name, rootPath: root }));
    return;
  }
  if (group === 'project' && action === 'list') {
    emit(store.listProjects());
    return;
  }
  if (group === 'packet' && action === 'create') {
    const messages = readMessages(parsed);
    emit(
      store.createPacket({
        projectId: required(parsed, 'project'),
        sourceClient: required(parsed, 'client') as ClientId,
        sourceRef: required(parsed, 'ref'),
        title: required(parsed, 'title'),
        messages,
      }),
    );
    return;
  }
  if (group === 'packet' && action === 'list') {
    emit(store.listPackets(required(parsed, 'project')));
    return;
  }
  if (group === 'packet' && action === 'show') {
    const id = rest[0] ?? parsed.positionals[0];
    if (!id) throw usage('packet show <id>');
    const packet = store.getPacket(id);
    emit({
      id: packet.id,
      projectId: packet.projectId,
      parentPacketId: packet.parentPacketId,
      sha256: packet.sha256,
      sourceClient: packet.body.source_client,
      sourceRef: packet.body.source_ref,
      messages: packet.body.messages.map((message) => ({
        ordinal: message.ordinal,
        role: message.role,
        text: message.text,
        sourceMessageId: message.source_message_id,
      })),
      artifacts: packet.body.artifacts,
    });
    return;
  }
  if (group === 'packet' && action === 'import') {
    const bytes = readNamedFile(required(parsed, 'file'));
    emit(
      store.importPacket(bytes, {
        projectId: required(parsed, 'project'),
        sourcePath: required(parsed, 'file'),
      }),
    );
    return;
  }
  if (group === 'packet' && action === 'export') {
    const id = rest[0] ?? parsed.positionals[0];
    if (!id) throw usage('packet export <id> --root DIR --out RELATIVE');
    emit(
      store.exportPacketFile({
        packetId: id,
        root: required(parsed, 'root'),
        relativePath: required(parsed, 'out'),
        acceptGitRisk: flag(parsed, 'accept-git-risk'),
      }),
    );
    return;
  }
  if (group === 'privacy' && action === 'scan') {
    const id = rest[0] ?? parsed.positionals[0];
    if (!id) throw usage('privacy scan <packet-id>');
    emit(store.scanPacket(id));
    return;
  }
  if (group === 'privacy' && action === 'redact') {
    const id = rest[0] ?? parsed.positionals[0];
    if (!id) throw usage('privacy redact <packet-id> --finding ID');
    emit(store.redactToChild(id, parsed.flags.get('finding') ?? []));
    return;
  }
  if (group === 'transfer' && action === 'prepare') {
    const session = optional(parsed, 'session');
    emit(
      store.prepareTransfer({
        packetId: required(parsed, 'packet'),
        destinationClientId: required(parsed, 'destination'),
        destinationRoot: required(parsed, 'root'),
        ...(session === undefined ? {} : { destinationSessionId: session }),
      }),
    );
    return;
  }
  if (group === 'transfer' && action === 'confirm') {
    const id = rest[0] ?? parsed.positionals[0];
    if (!id) throw usage('transfer confirm <id> --confirm');
    emit(
      store.confirmTransfer(id, {
        confirm: flag(parsed, 'confirm'),
        acknowledgeFindings: flag(parsed, 'acknowledge-findings'),
        acknowledgeChild: flag(parsed, 'acknowledge-child'),
        acceptGitRisk: flag(parsed, 'accept-git-risk'),
      }),
    );
    return;
  }
  if (group === 'transfer' && action === 'export') {
    const id = rest[0] ?? parsed.positionals[0];
    if (!id) throw usage('transfer export <id>');
    const result = store.exportTransfer(id);
    emit(result);
    if (!parsed.json && result.paste) io.stdout(result.paste);
    return;
  }
  if (group === 'transfer' && action === 'mark-submitted') {
    const id = rest[0] ?? parsed.positionals[0];
    if (!id) throw usage('transfer mark-submitted <id>');
    emit(store.markSubmitted(id));
    return;
  }
  if (group === 'reply' && action === 'import') {
    const file = required(parsed, 'file');
    emit(store.importPacket(readNamedFile(file), { requireParent: true, sourcePath: file }));
    return;
  }
  if (group === 'recover' && !action) {
    emit(store.reconcile());
    return;
  }
  if (group === 'mcp-client' && (action === 'grant-project' || action === 'revoke-project')) {
    if (!flag(parsed, 'confirm')) throw usage('Explicit --confirm required.');
    const client = optional(parsed, 'client');
    if (parsed.positionals.length > 1 || (client && parsed.positionals.length)) throw usage('Choose credential ID or --client, not both.');
    const id = client ? localCredential(store, client)?.id : parsed.positionals[0];
    if (!id) throw usage('Provide a credential ID or configure a valid local --client cursor or chatgpt.');
    emit(store.setMcpProject(id, required(parsed, 'project'), action === 'grant-project'));
    return;
  }
  if (group === 'mcp-client' && action === 'create') {
    const projectIds = parsed.flags.get('project') ?? [];
    const created = store.createMcpCredential({
      clientId: required(parsed, 'client'),
      label: required(parsed, 'label'),
      projectIds,
    });
    emit(created);
    if (!parsed.json) {
      io.stdout('Save this token now. The database stores only its SHA-256.');
      io.stdout(
        'Do not commit it. An environment variable such as CONTEXTBRIDGE_CURSOR_TOKEN can hold it.',
      );
    }
    return;
  }
  if (group === 'mcp-client' && action === 'list') {
    emit(store.listMcpCredentials());
    return;
  }
  if (group === 'mcp-client' && action === 'revoke') {
    const id = rest[0] ?? parsed.positionals[0];
    if (!id) throw usage('mcp-client revoke ID');
    emit(store.revokeMcpCredential(id));
    return;
  }
  if (group === 'pair-extension') {
    const id = action && !action.startsWith('--') ? action : (rest[0] ?? parsed.positionals[0]);
    if (!id) throw usage('pair-extension EXTENSION_ID');
    emit(store.pairExtension(id));
    return;
  }
  if (group === 'history' && action === '--project') {
    throw usage('history --project ID');
  }
  if (group === 'history') {
    const project = required(parsed, 'project');
    const history = store.history(project);
    if (parsed.json) {
      emit(history);
      return;
    }
    io.stdout(`Packets (${history.packets.length})`);
    for (const packet of history.packets) {
      io.stdout(
        `${packet.id} parent=${packet.parentPacketId ?? ''} sha256=${packet.sha256} source=${packet.body.source_client}`,
      );
    }
    io.stdout(`Revisions (${history.revisions.length})`);
    for (const revision of history.revisions) {
      io.stdout(
        `${revision.fromPacketId ?? '(root)'} -> ${revision.toPacketId} ${revision.branchLabel}`,
      );
    }
    io.stdout(`Transfers (${history.transfers.length})`);
    for (const transfer of history.transfers) {
      io.stdout(
        `${transfer.id} packet=${transfer.packetId} destination=${transfer.destinationClientId} state=${transfer.state} kind=${transfer.kind}`,
      );
    }
    io.stdout(`Receipts (${history.receipts.length})`);
    for (const receipt of history.receipts) {
      const meaning = isReceipt(receipt.check) ? RECEIPT_MEANINGS[receipt.check] : undefined;
      io.stdout(`${receipt.check} ${receipt.result} transfer=${receipt.transferId}`);
      io.stdout(`  ${receipt.detail}`);
      if (meaning) io.stdout(`  does not mean: ${meaning.not}`);
    }
    return;
  }
  throw usage(HELP);
}

const HELP = `ContextBridge moves selected text. It does not call a model or press Send.

contextbridge init [--storage DIR]
contextbridge project create --name NAME [--root PATH]
contextbridge project list
contextbridge chatgpt preview --project ID --path FOLDER_OR_FILE [--path FILE]
contextbridge chatgpt import --project ID --path FOLDER_OR_FILE [--path FILE] --preview HASH --item ID [--item ID] --confirm [--acknowledge-findings]
contextbridge packet create --project ID --client ID --ref REF --title TITLE (--message ROLE:TEXT | --messages-json FILE)
contextbridge packet list --project ID
contextbridge packet show ID
contextbridge packet import --project ID --file PATH
contextbridge packet export ID --root DIR --out RELATIVE [--accept-git-risk]
contextbridge privacy scan ID
contextbridge privacy redact ID --finding ID
contextbridge transfer prepare --packet ID --destination ID --root DIR
contextbridge transfer confirm ID --confirm [--acknowledge-findings] [--acknowledge-child] [--accept-git-risk]
contextbridge transfer export ID
contextbridge transfer mark-submitted ID
contextbridge reply import --file PATH
contextbridge history --project ID
contextbridge recover
contextbridge pair-extension EXTENSION_ID
contextbridge mcp-client create --client ID --label TEXT --project ID [--project ID]
contextbridge sync-launchers [--confirm] (preview by default)
contextbridge mcp-client grant-project|revoke-project ID|--client cursor|chatgpt --project ID --confirm
contextbridge mcp-client list
contextbridge mcp-client revoke ID
contextbridge mcp-stdio [--token-file PATH]
contextbridge install-runtime [--from DIR]
contextbridge serve [--port PORT]

A verified file does not mean a coding agent has read it.
A verified composer does not mean the message was sent.`;

function parse(argv: string[]): Parsed {
  let storage: string | undefined;
  let json = false;
  const rest: string[] = [];
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--json') {
      json = true;
      continue;
    }
    if (arg === '--storage') {
      const value = argv[index + 1];
      if (value === undefined || value.startsWith('--')) throw usage('--storage needs a directory');
      storage = value;
      index += 1;
      continue;
    }
    rest.push(arg ?? '');
  }
  const command: string[] = [];
  const flags = new Map<string, string[]>();
  const positionals: string[] = [];
  for (let index = 0; index < rest.length; index += 1) {
    const arg = rest[index] ?? '';
    if (command.length < 2 && !arg.startsWith('--')) {
      command.push(arg);
      continue;
    }
    if (arg.startsWith('--')) {
      const key = arg.slice(2);
      if (BOOLEANS.has(key)) {
        flags.set(key, ['true']);
        if (key === 'json') json = true;
        continue;
      }
      const value = rest[index + 1];
      if (value === undefined || value.startsWith('--')) throw usage(`--${key} needs a value`);
      flags.set(key, [...(flags.get(key) ?? []), value]);
      index += 1;
      continue;
    }
    positionals.push(arg);
  }
  if (command.length === 0) throw usage(HELP);
  return { storage: storage ?? defaultStorageRoot(), json, command, flags, positionals };
}

function required(parsed: Parsed, key: string): string {
  const value = parsed.flags.get(key)?.[0];
  if (!value) throw usage(`--${key} is required`);
  return value;
}

function optional(parsed: Parsed, key: string): string | undefined {
  return parsed.flags.get(key)?.[0];
}

function flag(parsed: Parsed, key: string): boolean {
  return parsed.flags.get(key)?.[0] === 'true';
}

function readMessages(parsed: Parsed): NewMessageInput[] {
  const file = optional(parsed, 'messages-json');
  const inline = parsed.flags.get('message') ?? [];
  if (file && inline.length > 0) throw usage('Use either --message or --messages-json');
  if (file) {
    const absolute = path.resolve(file);
    const payload = JSON.parse(readFileSync(absolute, 'utf8')) as unknown;
    if (!Array.isArray(payload)) throw usage('--messages-json must be an array');
    return payload.map((item) => {
      if (typeof item !== 'object' || item === null) throw usage('Each message must be an object');
      const record = item as Record<string, unknown>;
      const role = record.role;
      const text = record.text;
      if (role !== 'user' && role !== 'assistant' && role !== 'unknown')
        throw usage('Invalid message role');
      if (typeof text !== 'string') throw usage('Message text must be a string');
      const source = record.source_message_id;
      const captured = record.captured_at;
      return {
        role,
        text,
        ...(typeof source === 'string' ? { sourceMessageId: source } : {}),
        ...(typeof captured === 'string' ? { capturedAt: captured } : {}),
      };
    });
  }
  if (inline.length === 0) throw usage('A packet needs at least one --message');
  return inline.map((value) => {
    const split = value.indexOf(':');
    if (split <= 0) throw usage('--message must look like role:text');
    const role = value.slice(0, split);
    const text = value.slice(split + 1);
    if (role !== 'user' && role !== 'assistant' && role !== 'unknown')
      throw usage('Invalid message role');
    return { role, text };
  });
}

function textOf(value: unknown): string {
  if (typeof value === 'string') return value;
  return JSON.stringify(value, null, 2);
}

function isReceipt(value: string): value is ReceiptCheck {
  return value in RECEIPT_MEANINGS;
}

function usage(message: string): ContextBridgeError {
  return new ContextBridgeError('USAGE', message);
}

function errorCode(error: unknown): string | undefined {
  if (error instanceof ContextBridgeError || error instanceof PathGuardError) return error.code;
  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof error.code === 'string'
  ) {
    return error.code;
  }
  return undefined;
}

function defaultIo(): Io {
  return {
    stdout: (line) => console.log(line),
    stderr: (line) => console.error(line),
  };
}

const entry = process.argv[1];
if (entry && import.meta.url === pathToFileURL(entry).href) {
  const argv = process.argv.slice(2);
  const code = main(argv);
  let hold = false;
  try {
    const command = parse(argv).command[0];
    hold = (command === 'serve' || command === 'mcp-stdio') && code === 0;
  } catch {
    hold = false;
  }
  if (!hold) process.exit(code);
}
