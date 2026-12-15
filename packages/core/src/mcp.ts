import { canonicalize } from '@contextbridge/protocol';

import { ContextBridgeError } from './errors.js';
import { ContextStore, type McpPrincipal, type ReplyDraft, type StoredPacket } from './store.js';

/** Current stateless revision. Clients that still send `initialize` use the legacy list. */
export const MCP_PROTOCOL_MODERN = '2026-07-28';
export const MCP_PROTOCOL_LEGACY = ['2025-03-26', '2025-06-18', '2025-11-25'] as const;

const SERVER_NAME = 'contextbridge';
const SERVER_VERSION = '0.1.0';
const INSTRUCTIONS =
  'ContextBridge returns only packets this credential was granted for its client and projects. save_reply_draft stores an unapproved draft. ContextBridge does not submit messages and does not start another application.';

const PROTOCOL_VERSION_META = 'io.modelcontextprotocol/protocolVersion';
const SERVER_INFO_META = 'io.modelcontextprotocol/serverInfo';

export const MCP_TOOLS = [
  {
    name: 'list_projects',
    description: 'List projects this credential may see. Other projects are omitted.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'list_approved_packets',
    description:
      'List packets the person approved for this credential’s client inside its projects.',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: {
          type: 'string',
          description: 'Optional project id inside this credential’s scope.',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_packet',
    description:
      'Return one approved packet. Refuses packets that were not approved for this client.',
    inputSchema: {
      type: 'object',
      properties: { packetId: { type: 'string' } },
      required: ['packetId'],
      additionalProperties: false,
    },
  },
  {
    name: 'get_packet_markdown',
    description: 'Return the deterministic Markdown rendering of one approved packet.',
    inputSchema: {
      type: 'object',
      properties: { packetId: { type: 'string' } },
      required: ['packetId'],
      additionalProperties: false,
    },
  },
  {
    name: 'get_inbox',
    description: 'List approved packets for which this credential has not yet saved a reply draft.',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: {
          type: 'string',
          description: 'Optional project id inside this credential’s scope.',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'save_reply_draft',
    description:
      'Store a reply draft under an approved parent packet. The draft is not approved and is not forwarded.',
    inputSchema: {
      type: 'object',
      properties: {
        parentPacketId: { type: 'string' },
        text: { type: 'string', description: 'Exact reply text, including Markdown and code.' },
      },
      required: ['parentPacketId', 'text'],
      additionalProperties: false,
    },
  },
] as const;

export interface McpDispatchResult {
  status: number;
  body?: unknown;
}

export function dispatchMcp(input: {
  store: ContextStore;
  principal: McpPrincipal;
  rawBody: string;
  headers: { protocolVersion?: string; method?: string; name?: string; accept?: string };
}): McpDispatchResult {
  if (!acceptsMcp(input.headers.accept)) {
    return {
      status: 406,
      body: rpcError(null, -32000, 'Accept must list application/json and text/event-stream.'),
    };
  }
  let message: unknown;
  try {
    message = JSON.parse(input.rawBody) as unknown;
  } catch {
    return { status: 400, body: rpcError(null, -32700, 'Parse error') };
  }
  if (typeof message !== 'object' || message === null || Array.isArray(message)) {
    return { status: 400, body: rpcError(null, -32600, 'Invalid Request') };
  }
  const record = message as Record<string, unknown>;
  if (record.jsonrpc !== '2.0' || typeof record.method !== 'string') {
    return { status: 400, body: rpcError(idOf(record.id) ?? null, -32600, 'Invalid Request') };
  }
  if (record.id === undefined) return { status: 202 };
  const id = idOf(record.id);
  if (typeof id !== 'string' && typeof id !== 'number') {
    return { status: 400, body: rpcError(null, -32600, 'Invalid Request') };
  }

  const headerVersion = input.headers.protocolVersion;
  const modern = headerVersion === MCP_PROTOCOL_MODERN;
  if (headerVersion !== undefined && !modern && !isLegacy(headerVersion)) {
    return {
      status: 400,
      body: rpcError(id, -32022, 'Unsupported protocol version.', {
        supported: [MCP_PROTOCOL_MODERN, ...MCP_PROTOCOL_LEGACY],
      }),
    };
  }
  if (modern) {
    const mismatch = headerMismatch(record, headerVersion, input.headers);
    if (mismatch) return { status: 400, body: rpcError(id, -32020, mismatch) };
  }

  try {
    if (record.method === 'initialize') return initialize(id, record.params);
    if (record.method === 'ping' && !modern) return { status: 200, body: rpcResult(id, {}, false) };
    if (record.method === 'server/discover') return discover(id);
    if (record.method === 'tools/list')
      return { status: 200, body: rpcResult(id, toolsList(), modern) };
    if (record.method === 'tools/call') {
      const payload = callTool(input.store, input.principal, record.params);
      return { status: 200, body: rpcResult(id, payload, modern) };
    }
    return {
      status: modern ? 404 : 200,
      body: rpcError(id, -32601, `Method not found: ${record.method}`),
    };
  } catch (error) {
    if (error instanceof ContextBridgeError && error.code === 'SCHEMA_INVALID') {
      return { status: 200, body: rpcError(id, -32602, error.message) };
    }
    const messageText = error instanceof Error ? error.message : 'Tool call failed.';
    return {
      status: 200,
      body: rpcResult(
        id,
        { content: [{ type: 'text', text: messageText }], isError: true },
        modern,
      ),
    };
  }
}

function initialize(id: string | number, params: unknown): McpDispatchResult {
  const requested = protocolRequested(params);
  const protocolVersion = requested !== undefined && isLegacy(requested) ? requested : '2025-11-25';
  if (requested !== undefined && !isLegacy(requested) && requested !== MCP_PROTOCOL_MODERN) {
    return {
      status: 400,
      body: rpcError(id, -32022, 'Unsupported protocol version.', {
        supported: [MCP_PROTOCOL_MODERN, ...MCP_PROTOCOL_LEGACY],
      }),
    };
  }
  return {
    status: 200,
    body: {
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: requested === MCP_PROTOCOL_MODERN ? MCP_PROTOCOL_MODERN : protocolVersion,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: SERVER_NAME, version: SERVER_VERSION },
        instructions: INSTRUCTIONS,
      },
    },
  };
}

function discover(id: string | number): McpDispatchResult {
  return {
    status: 200,
    body: rpcResult(
      id,
      {
        supportedVersions: [MCP_PROTOCOL_MODERN, ...MCP_PROTOCOL_LEGACY],
        capabilities: { tools: { listChanged: false } },
        instructions: INSTRUCTIONS,
        ttlMs: 300000,
        cacheScope: 'private',
      },
      true,
    ),
  };
}

function toolsList(): { tools: unknown[] } {
  return {
    tools: MCP_TOOLS.map((tool) => ({
      name: tool.name,
      description: tool.description,
      inputSchema: tool.inputSchema,
    })),
  };
}

function callTool(
  store: ContextStore,
  principal: McpPrincipal,
  params: unknown,
): { content: { type: 'text'; text: string }[]; isError: boolean } {
  const record = objectOf(params);
  const name = record.name;
  if (typeof name !== 'string') {
    throw new ContextBridgeError('SCHEMA_INVALID', 'tools/call requires params.name.');
  }
  const args = argumentsOf(record.arguments);
  const known = MCP_TOOLS.find((tool) => tool.name === name);
  if (!known) throw new ContextBridgeError('SCHEMA_INVALID', `Unknown tool ${name}.`);
  rejectUnknown(args, known.inputSchema);
  try {
    const value = runTool(store, principal, known.name, args);
    return { content: [{ type: 'text', text: canonicalize(value) }], isError: false };
  } catch (error) {
    if (error instanceof ContextBridgeError && error.code === 'SCHEMA_INVALID') throw error;
    const text =
      error instanceof ContextBridgeError ? `${error.code}: ${error.message}` : 'Tool call failed.';
    return { content: [{ type: 'text', text }], isError: true };
  }
}

function runTool(
  store: ContextStore,
  principal: McpPrincipal,
  name: (typeof MCP_TOOLS)[number]['name'],
  args: Record<string, unknown>,
): unknown {
  if (name === 'list_projects') {
    return {
      projects: store.listProjectsForClient(principal).map((project) => ({
        id: project.id,
        name: project.name,
      })),
    };
  }
  if (name === 'list_approved_packets') {
    return {
      packets: store
        .listApprovedPackets(principal, optionalArg(args, 'projectId'))
        .map(packetSummary),
    };
  }
  if (name === 'get_packet') {
    return packetDetail(store.packetForClient(principal, requiredArg(args, 'packetId')));
  }
  if (name === 'get_packet_markdown') {
    const packet = store.packetForClient(principal, requiredArg(args, 'packetId'));
    return {
      packetId: packet.id,
      sha256: packet.sha256,
      markdown: store.packetMarkdown(packet.id),
    };
  }
  if (name === 'get_inbox') {
    return {
      packets: store.inboxForClient(principal, optionalArg(args, 'projectId')).map(packetSummary),
    };
  }
  const draft = store.saveReplyDraft(principal, {
    parentPacketId: requiredArg(args, 'parentPacketId'),
    text: requiredArg(args, 'text'),
  });
  return draftSummary(draft);
}

function packetSummary(packet: StoredPacket): Record<string, unknown> {
  return {
    id: packet.id,
    projectId: packet.projectId,
    parentPacketId: packet.parentPacketId,
    sha256: packet.sha256,
    sourceClient: packet.body.source_client,
    createdAt: packet.createdAt,
  };
}

function packetDetail(packet: StoredPacket): Record<string, unknown> {
  return {
    ...packetSummary(packet),
    sourceRef: packet.body.source_ref,
    messages: packet.body.messages.map((message) => ({
      ordinal: message.ordinal,
      role: message.role,
      text: message.text,
    })),
  };
}

function draftSummary(draft: ReplyDraft): Record<string, unknown> {
  return {
    id: draft.id,
    parentPacketId: draft.parentPacketId,
    projectId: draft.projectId,
    sourceClient: draft.sourceClientId,
    status: draft.status,
    createdAt: draft.createdAt,
    note: 'This draft is not approved and has not been forwarded.',
  };
}

function headerMismatch(
  record: Record<string, unknown>,
  headerVersion: string,
  headers: { method?: string; name?: string },
): string | undefined {
  if (headers.method === undefined) return 'Mcp-Method header is required.';
  if (headers.method !== record.method) return 'Mcp-Method header does not match the body.';
  const meta = metaOf(record.params);
  const metaVersion = meta?.[PROTOCOL_VERSION_META];
  if (metaVersion !== headerVersion) {
    return 'MCP-Protocol-Version header does not match _meta.';
  }
  if (record.method === 'tools/call') {
    const params = objectOf(record.params);
    const name = typeof params.name === 'string' ? params.name : '';
    if (headers.name === undefined) return 'Mcp-Name header is required.';
    if (decodeHeader(headers.name) !== name) return 'Mcp-Name header does not match the body.';
  }
  return undefined;
}

function metaOf(params: unknown): Record<string, unknown> | undefined {
  if (typeof params !== 'object' || params === null || Array.isArray(params)) return undefined;
  const meta = (params as Record<string, unknown>)._meta;
  if (typeof meta !== 'object' || meta === null || Array.isArray(meta)) return undefined;
  return meta as Record<string, unknown>;
}

function protocolRequested(params: unknown): string | undefined {
  if (typeof params !== 'object' || params === null || Array.isArray(params)) return undefined;
  const version = (params as Record<string, unknown>).protocolVersion;
  return typeof version === 'string' ? version : undefined;
}

function acceptsMcp(accept: string | undefined): boolean {
  if (accept === undefined) return false;
  const parts = accept.split(',').map((part) => part.split(';')[0]?.trim().toLowerCase());
  return parts.includes('application/json') && parts.includes('text/event-stream');
}

function isLegacy(version: string): boolean {
  return (MCP_PROTOCOL_LEGACY as readonly string[]).includes(version);
}

function objectOf(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new ContextBridgeError('SCHEMA_INVALID', 'Expected an object.');
  }
  return value as Record<string, unknown>;
}

function argumentsOf(value: unknown): Record<string, unknown> {
  if (value === undefined) return {};
  return objectOf(value);
}

function requiredArg(args: Record<string, unknown>, key: string): string {
  const value = args[key];
  if (typeof value !== 'string' || value.length === 0) {
    throw new ContextBridgeError('SCHEMA_INVALID', `${key} must be a non-empty string.`);
  }
  return value;
}

function optionalArg(args: Record<string, unknown>, key: string): string | undefined {
  if (args[key] === undefined) return undefined;
  return requiredArg(args, key);
}

function rejectUnknown(
  args: Record<string, unknown>,
  schema: { properties: Record<string, unknown> },
): void {
  for (const key of Object.keys(args)) {
    if (!(key in schema.properties)) {
      throw new ContextBridgeError('SCHEMA_INVALID', `Unexpected argument ${key}.`);
    }
  }
}

function decodeHeader(value: string): string {
  if (value.startsWith('=?base64?') && value.endsWith('?=')) {
    const encoded = value.slice('=?base64?'.length, -'?='.length);
    return Buffer.from(encoded, 'base64').toString('utf8');
  }
  return value;
}

function idOf(value: unknown): string | number | undefined | null {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value === 'string' || typeof value === 'number') return value;
  return null;
}

function rpcResult(id: string | number, result: Record<string, unknown>, modern: boolean): unknown {
  const body = modern
    ? {
        resultType: 'complete',
        ttlMs: 0,
        cacheScope: 'private',
        ...result,
        _meta: { [SERVER_INFO_META]: { name: SERVER_NAME, version: SERVER_VERSION } },
      }
    : result;
  if (!modern) {
    delete (body as { ttlMs?: number }).ttlMs;
    delete (body as { cacheScope?: string }).cacheScope;
  }
  return { jsonrpc: '2.0', id, result: body };
}

function rpcError(
  id: string | number | null,
  code: number,
  message: string,
  data?: unknown,
): unknown {
  return {
    jsonrpc: '2.0',
    id,
    error: data === undefined ? { code, message } : { code, message, data },
  };
}
