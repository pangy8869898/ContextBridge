import { readFileSync } from 'node:fs';
import http from 'node:http';
import readline from 'node:readline';

/**
 * Prefer CONTEXTBRIDGE_MCP_TOKEN. Otherwise read CONTEXTBRIDGE_MCP_TOKEN from a file.
 * `tokenFile` is the path passed on the command line. The Agents Window can pass args
 * and still drop envFile, so the path has to travel as an argument.
 */
export function resolveMcpToken(env: NodeJS.ProcessEnv, tokenFile?: string): string {
  const direct = env.CONTEXTBRIDGE_MCP_TOKEN ?? '';
  if (direct.length >= 32) return direct;
  const filePath = tokenFile && tokenFile.length > 0 ? tokenFile : env.CONTEXTBRIDGE_MCP_TOKEN_FILE;
  if (filePath === undefined || filePath.length === 0) return '';
  let text: string;
  try {
    text = readFileSync(filePath, 'utf8');
  } catch {
    return '';
  }
  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('CONTEXTBRIDGE_MCP_TOKEN=')) continue;
    return trimmed.slice('CONTEXTBRIDGE_MCP_TOKEN='.length).trim();
  }
  return '';
}

/**
 * Stdio proxy for clients that cannot open Streamable HTTP themselves.
 * It does not open the database. The Core process on loopback remains the
 * only place that reads or writes packets.
 */
export async function forwardMcpLine(input: {
  url: string;
  token: string;
  line: string;
}): Promise<string | undefined> {
  const line = input.line.trim();
  if (line.length === 0) return undefined;
  const endpoint = new URL(input.url);
  if (
    endpoint.protocol !== 'http:' ||
    (endpoint.hostname !== '127.0.0.1' && endpoint.hostname !== 'localhost')
  ) {
    throw new Error('The MCP stdio adapter only forwards to http://127.0.0.1 or http://localhost.');
  }
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    accept: 'application/json, text/event-stream',
    authorization: `Bearer ${input.token}`,
  };
  try {
    const message = JSON.parse(line) as { method?: unknown; params?: unknown };
    if (typeof message.method === 'string') headers['mcp-method'] = message.method;
    const params =
      typeof message.params === 'object' && message.params !== null
        ? (message.params as Record<string, unknown>)
        : undefined;
    const meta =
      params && typeof params._meta === 'object' && params._meta !== null
        ? (params._meta as Record<string, unknown>)
        : undefined;
    const version = meta?.['io.modelcontextprotocol/protocolVersion'] ?? params?.protocolVersion;
    if (typeof version === 'string') headers['mcp-protocol-version'] = version;
    if (message.method === 'tools/call' && params && typeof params.name === 'string') {
      headers['mcp-name'] = params.name;
    }
  } catch {
    // The Core returns the parse error. Forward the bytes unchanged.
  }
  let response: { status: number; body: string };
  try {
    response = await postWithRetry(endpoint, headers, line);
  } catch {
    return jsonRpcError(line, 'The ContextBridge Core is not reachable on loopback.') ?? undefined;
  }
  if (response.status === 202 || response.body.length === 0) return undefined;
  if (response.status === 401 || response.status === 403) {
    return jsonRpcRefusal(line, response.body) ?? response.body;
  }
  return response.body;
}

/** A revoked or missing credential is an HTTP 401. Stdio clients wait for JSON-RPC. */
function jsonRpcRefusal(line: string, body: string): string | undefined {
  let id: unknown;
  try {
    const request = JSON.parse(line) as { id?: unknown };
    if (request.id === undefined) return undefined;
    id = request.id;
  } catch {
    return undefined;
  }
  let message = 'The MCP request was refused.';
  try {
    const parsed = JSON.parse(body) as { error?: { message?: unknown } };
    if (typeof parsed.error?.message === 'string' && parsed.error.message.length > 0) {
      message = parsed.error.message;
    }
  } catch {
    // Keep the generic refusal. The HTTP body is not a JSON-RPC response.
  }
  return jsonRpcError(line, message);
}

function jsonRpcError(line: string, message: string): string | undefined {
  let id: unknown;
  try {
    const request = JSON.parse(line) as { id?: unknown };
    if (request.id === undefined) return undefined;
    id = request.id;
  } catch {
    return undefined;
  }
  return JSON.stringify({
    jsonrpc: '2.0',
    id,
    error: { code: -32001, message },
  });
}

export async function runMcpStdio(input: {
  url: string;
  token: string;
  stdin: NodeJS.ReadableStream;
  stdout: NodeJS.WritableStream;
  stderr: NodeJS.WritableStream;
}): Promise<void> {
  const lines = readline.createInterface({ input: input.stdin, crlfDelay: Infinity });
  for await (const line of lines) {
    try {
      const reply = await forwardMcpLine({ url: input.url, token: input.token, line });
      if (reply !== undefined) input.stdout.write(`${reply}\n`);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'MCP stdio adapter failed.';
      input.stderr.write(`${message}\n`);
    }
  }
}

const RETRY_DELAYS_MS = [40, 80, 160, 320, 640];

async function postWithRetry(
  endpoint: URL,
  headers: Record<string, string>,
  body: string,
): Promise<{ status: number; body: string }> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt += 1) {
    try {
      return await post(endpoint, headers, body);
    } catch (error) {
      lastError = error;
      const delay = RETRY_DELAYS_MS[attempt];
      if (delay === undefined) break;
      await sleep(delay);
    }
  }
  throw lastError instanceof Error ? lastError : new Error('The ContextBridge Core is not reachable on loopback.');
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function post(
  endpoint: URL,
  headers: Record<string, string>,
  body: string,
): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const req = http.request(
      endpoint,
      { method: 'POST', headers: { ...headers, 'content-length': Buffer.byteLength(body) } },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () =>
          resolve({
            status: res.statusCode ?? 0,
            body: Buffer.concat(chunks).toString('utf8'),
          }),
        );
      },
    );
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}
