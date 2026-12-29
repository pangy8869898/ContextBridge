import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { SCANNER_LIMITATION, scanForSecrets } from '@contextbridge/privacy';
import { CLIENTS, MAX_PACKET_BYTES, type ClientId } from '@contextbridge/protocol';

import { importChatGPT, previewChatGPT } from './chatgpt-import.js';
import { ContextBridgeError } from './errors.js';
import { LOOPBACK_HOST } from './http-policy.js';
import { clearCorePid, writeCorePid } from './lifecycle.js';
import { localCredential } from './local-mcp.js';
import { dispatchMcp } from './mcp.js';
import { PathGuardError } from './paths.js';
import { ensureAuthToken, tokenEquals } from './token.js';
import {
  autoShare, setAutoShare, saveProjectNote,
  activateContextSession,
  approveMessage,
  deleteMessage,
  archiveProject,
  attachSessionBinding,
  captureFile,
  captureMessage,
  closeContextSession,
  confirmBinding,
  createBinding,
  markBindingStale,
  createContextSession,
  createConversation,
  createWorkspace,
  listWorkspaces,
  replaceWorkspace,
  diagnostics,
  getContextSession,
  listBindings,
  listContextSessions,
  listConversations,
  listMemory,
  listMcpActivity,
  listSessionEvents,
  recordDelivery,
  recordSessionCapture,
  removeBinding,
  renameProject,
  restoreProject,
  reviewContext,
  revokeContextSession,
  selectSessionClient,
  sessionPreview,
  setPinned,
  setSessionCapture,
  updateBinding,
  type MemoryRole,
  type RetrievalMode,
} from './memory.js';
import {
  approveHandoffResult,
  cancelHandoff,
  createHandoff,
  failHandoff,
  getHandoff,
  listHandoffReceipts,
  listHandoffs,
  recordConversationCheck,
  recordHandoffDelivery,
  recordResultReturned,
  saveLocalHandoffResult,
} from './handoff.js';
import { adapterReports } from './adapters.js';
import { buildProjectContext } from './context-builder.js';
import { getCapturePolicy, setCapturePolicy } from './capture-policy.js';
import { recallProjectMemory, rememberProjectResult, transferProjectMemory } from './memory-flow.js';
import { SqliteFtsProvider } from './memory-provider.js';
import { ContextStore, type NewMessageInput } from './store.js';

/** Envelope limit plus a small JSON wrapper for project id and flags. */
export const MAX_HTTP_BODY = MAX_PACKET_BYTES + 64 * 1024;

const STATIC_FILES = new Map([
  ['/', 'index.html'],
  ['/index.html', 'index.html'],
  ['/app.js', 'app.js'],
  ['/app.css', 'app.css'],
]);

const STATIC_TYPES = new Map([
  ['index.html', 'text/html; charset=utf-8'],
  ['app.js', 'text/javascript; charset=utf-8'],
  ['app.css', 'text/css; charset=utf-8'],
]);

export interface RunningServer {
  port: number;
  address: string;
  token: string;
  close: () => Promise<void>;
}

export function startServer(
  store: ContextStore,
  options?: { port?: number; log?: (line: string) => void },
): Promise<RunningServer> {
  const token = ensureAuthToken(store.storageRoot);
  const log = options?.log ?? ((line: string) => console.error(line));
  const server = createServer((req, res) => {
    void handle(store, token, req, res, log).catch((error) => {
      if (!res.headersSent) sendJson(res, 500, internalError(token, error));
      else res.destroy();
    });
  });
  const port = options?.port ?? 47321;
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, LOOPBACK_HOST, () => {
      const address = server.address();
      if (address === null || typeof address === 'string' || address.address !== LOOPBACK_HOST) {
        reject(new ContextBridgeError('BIND', 'The server did not bind 127.0.0.1.'));
        return;
      }
      const pidFile = path.join(store.storageRoot, 'core.pid');
      writeCorePid(pidFile, process.pid, address.port);
      resolve({
        port: address.port,
        address: address.address,
        token,
        close: () =>
          new Promise((done, fail) => {
            server.close((error) => {
              if (error) {
                fail(error);
                return;
              }
              clearCorePid(pidFile, process.pid);
              done();
            });
          }),
      });
    });
  });
}

async function handle(
  store: ContextStore,
  token: string,
  req: IncomingMessage,
  res: ServerResponse,
  log: (line: string) => void,
): Promise<void> {
  const method = req.method ?? 'GET';
  const url = new URL(req.url ?? '/', 'http://127.0.0.1');
  const pathname = url.pathname;
  const host = header(req, 'host');
  const origin = header(req, 'origin');
  let status = 500;
  try {
    const bound = req.socket.localAddress;
    if (bound !== LOOPBACK_HOST && bound !== '::ffff:127.0.0.1') {
      status = 403;
      sendJson(res, status, {
        error: { code: 'BIND', message: 'Refusing a non-loopback socket.' },
      });
      return;
    }
    const port = req.socket.localPort;
    if (!port || !hostAllowed(host, port)) {
      status = 400;
      sendJson(res, status, {
        error: { code: 'HOST', message: 'Host is not this loopback port.' },
      });
      return;
    }
    const dashboardOrigin = `http://127.0.0.1:${port}`;
    const paired = store.pairedExtensionIds();
    if (originAllowed(origin, dashboardOrigin, paired)) {
      res.setHeader('Access-Control-Allow-Origin', origin as string);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Authorization, Content-Type, X-ContextBridge-Token',
      );
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    }
    if (method === 'OPTIONS') {
      status = originAllowed(origin, dashboardOrigin, paired) ? 204 : 403;
      res.writeHead(status, { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
      res.end();
      return;
    }
    const declared = contentLength(req);
    if (declared !== undefined && declared > MAX_HTTP_BODY) {
      status = 413;
      sendJson(res, status, {
        error: { code: 'PAYLOAD_TOO_LARGE', message: `Body limit is ${MAX_HTTP_BODY} bytes.` },
      });
      req.resume();
      return;
    }
    if (pathname === '/mcp') {
      status = await serveMcp(store, token, req, res, port, origin);
      return;
    }
    if (method === 'GET' && STATIC_FILES.has(pathname)) {
      status = serveStatic(res, pathname, token, dashboardOrigin, origin);
      return;
    }
    if (method === 'GET' && pathname === '/api/v1/health') {
      status = 200;
      sendJson(res, status, {
        status: 'ok',
        protocol: 'contextbridge.packet/1',
        bind: LOOPBACK_HOST,
        migration: store.migrationVersion(),
        runtime: '0.1.0',
      });
      return;
    }
    if (!authorized(req, token, origin, dashboardOrigin, paired)) {
      status = origin && !originAllowed(origin, dashboardOrigin, paired) ? 403 : 401;
      sendJson(res, status, {
        error: {
          code: status === 403 ? 'ORIGIN' : 'UNAUTHORIZED',
          message: status === 403 ? 'Origin is not allowed.' : 'Authentication is required.',
        },
      });
      return;
    }
    status = await route(store, method, url, req, res);
  } catch (error) {
    const pub = publicError(token, error);
    status = pub.status;
    if (!res.headersSent) sendJson(res, status, pub.body);
    req.resume();
  } finally {
    log(`${method} ${pathname} ${status}`);
  }
}

async function route(
  store: ContextStore,
  method: string,
  url: URL,
  req: IncomingMessage,
  res: ServerResponse,
): Promise<number> {
  const pathname = url.pathname;
  if (method === 'GET' && pathname === '/api/v1/status') {
    sendJson(res, 200, store.overview());
    return 200;
  }
  if (method === 'GET' && pathname === '/api/v1/clients') {
    sendJson(res, 200, CLIENTS);
    return 200;
  }
  if (method === 'GET' && pathname === '/api/v1/projects') {
    sendJson(res, 200, store.listProjects());
    return 200;
  }
  if (method === 'POST' && pathname === '/api/v1/projects') {
    const body = await readJson(req);
    const name = requiredString(body, 'name');
    const rootPath = optionalString(body, 'rootPath');
    sendJson(res, 201, store.createProject(rootPath === undefined ? { name } : { name, rootPath }));
    return 201;
  }
  const project = match(pathname, /^\/api\/v1\/projects\/([^/]+)$/);
  if (project && method === 'GET') {
    sendJson(res, 200, store.getProject(decodeURIComponent(project[1] ?? '')));
    return 200;
  }
  const history = match(pathname, /^\/api\/v1\/projects\/([^/]+)\/history$/);
  if (history && method === 'GET') {
    sendJson(res, 200, store.history(decodeURIComponent(history[1] ?? '')));
    return 200;
  }
  if (method === 'POST' && pathname === '/api/v1/packets') {
    const body = await readJson(req);
    const messages = readMessages(body);
    const artifacts = readArtifacts(body);
    const parentPacketId = optionalString(body, 'parentPacketId');
    sendJson(
      res,
      201,
      store.createPacket({
        projectId: requiredString(body, 'projectId'),
        sourceClient: requiredString(body, 'sourceClient') as ClientId,
        sourceRef: requiredString(body, 'sourceRef'),
        title: requiredString(body, 'title'),
        messages,
        ...(artifacts === undefined ? {} : { artifacts }),
        ...(parentPacketId === undefined ? {} : { parentPacketId }),
      }),
    );
    return 201;
  }
  if (method === 'POST' && pathname === '/api/v1/packets/import') {
    const body = await readJson(req);
    const envelope = body.envelope;
    if (envelope === undefined) {
      throw new ContextBridgeError('SCHEMA_INVALID', 'Import requires an envelope.');
    }
    const projectId = optionalString(body, 'projectId');
    sendJson(
      res,
      201,
      store.importPacket(Buffer.from(JSON.stringify(envelope)), {
        requireParent: body.requireParent === true,
        ...(projectId === undefined ? {} : { projectId }),
      }),
    );
    return 201;
  }
  const packet = match(pathname, /^\/api\/v1\/packets\/([^/]+)$/);
  if (packet && method === 'GET') {
    sendJson(res, 200, store.getPacket(decodeURIComponent(packet[1] ?? '')));
    return 200;
  }
  const markdown = match(pathname, /^\/api\/v1\/packets\/([^/]+)\/markdown$/);
  if (markdown && method === 'GET') {
    const text = store.packetMarkdown(decodeURIComponent(markdown[1] ?? ''));
    res.writeHead(200, {
      'content-type': 'text/markdown; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    });
    res.end(text);
    return 200;
  }
  const scan = match(pathname, /^\/api\/v1\/packets\/([^/]+)\/scan$/);
  if (scan && method === 'POST') {
    sendJson(res, 200, store.scanPacket(decodeURIComponent(scan[1] ?? '')));
    return 200;
  }
  const packetExport = match(pathname, /^\/api\/v1\/packets\/([^/]+)\/export$/);
  if (packetExport && method === 'POST') {
    const body = await readJson(req);
    sendJson(
      res,
      201,
      store.exportPacketFile({
        packetId: decodeURIComponent(packetExport[1] ?? ''),
        root: requiredString(body, 'root'),
        relativePath: requiredString(body, 'relativePath'),
        acceptGitRisk: body.acceptGitRisk === true,
      }),
    );
    return 201;
  }
  if (method === 'POST' && pathname === '/api/v1/transfers') {
    const body = await readJson(req);
    const session = optionalString(body, 'destinationSessionId');
    sendJson(
      res,
      201,
      store.prepareTransfer({
        packetId: requiredString(body, 'packetId'),
        destinationClientId: requiredString(body, 'destinationClientId'),
        destinationRoot: requiredString(body, 'destinationRoot'),
        ...(session === undefined ? {} : { destinationSessionId: session }),
      }),
    );
    return 201;
  }
  const transfer = match(pathname, /^\/api\/v1\/transfers\/([^/]+)$/);
  if (transfer && method === 'GET') {
    sendJson(res, 200, store.getTransfer(decodeURIComponent(transfer[1] ?? '')));
    return 200;
  }
  const confirm = match(pathname, /^\/api\/v1\/transfers\/([^/]+)\/confirm$/);
  if (confirm && method === 'POST') {
    const body = await readJson(req);
    sendJson(
      res,
      200,
      store.confirmTransfer(decodeURIComponent(confirm[1] ?? ''), {
        confirm: body.confirm === true,
        acknowledgeFindings: body.acknowledgeFindings === true,
        acknowledgeChild: body.acknowledgeChild === true,
        acceptGitRisk: body.acceptGitRisk === true,
      }),
    );
    return 200;
  }
  const transferExport = match(pathname, /^\/api\/v1\/transfers\/([^/]+)\/export$/);
  if (transferExport && method === 'POST') {
    sendJson(res, 201, store.exportTransfer(decodeURIComponent(transferExport[1] ?? '')));
    return 201;
  }
  const receipts = match(pathname, /^\/api\/v1\/transfers\/([^/]+)\/receipts$/);
  if (receipts && method === 'GET') {
    sendJson(res, 200, store.listReceipts(decodeURIComponent(receipts[1] ?? '')));
    return 200;
  }
  if (method === 'POST' && pathname === '/api/v1/recovery') {
    sendJson(res, 200, store.reconcile());
    return 200;
  }
  if (method === 'POST' && pathname === '/api/v1/privacy/preview') {
    const body = await readJson(req);
    const text = requiredString(body, 'text');
    if (Buffer.byteLength(text, 'utf8') > MAX_PACKET_BYTES) {
      throw new ContextBridgeError(
        'PAYLOAD_TOO_LARGE',
        'The preview exceeds the packet byte limit.',
      );
    }
    sendJson(res, 200, { findings: scanForSecrets(text), limitation: SCANNER_LIMITATION });
    return 200;
  }
  if (method === 'POST' && pathname === '/api/v1/client-reads') {
    const body = await readJson(req);
    sendJson(
      res,
      201,
      store.approveClientRead({
        packetId: requiredString(body, 'packetId'),
        destinationClientId: requiredString(body, 'destinationClientId'),
        confirm: body.confirm === true,
        acknowledgeFindings: body.acknowledgeFindings === true,
        acknowledgeChild: body.acknowledgeChild === true,
      }),
    );
    return 201;
  }
  if (method === 'GET' && pathname === '/api/v1/mcp-clients') {
    sendJson(res, 200, store.listMcpCredentials());
    return 200;
  }
  if (method === 'POST' && pathname === '/api/v1/mcp-clients') {
    const body = await readJson(req);
    const projectIds = readProjectIds(body);
    sendJson(
      res,
      201,
      store.createMcpCredential({
        clientId: requiredString(body, 'clientId'),
        label: requiredString(body, 'label'),
        projectIds,
      }),
    );
    return 201;
  }
  if (method === 'GET' && pathname === '/api/v1/local-mcp') {
    sendJson(res, 200, ['cursor', 'chatgpt'].map(client => localCredential(store, client)).filter(Boolean));
    return 200;
  }
  const scope = match(pathname, /^\/api\/v1\/mcp-clients\/([^/]+)\/(grant-project|revoke-project)$/);
  if (method === 'POST' && scope) {
    const body = await readJson(req);
    if (body.confirm !== true) throw new ContextBridgeError('CONFIRMATION_REQUIRED', 'Confirm project access change.');
    const id = decodeURIComponent(scope[1] ?? '');
    if (body.localClient !== undefined && localCredential(store, requiredString(body, 'localClient'))?.id !== id)
      throw new ContextBridgeError('INVALID_STATE', 'Local credential changed. Refresh before confirming.');
    sendJson(res, 200, store.setMcpProject(id, requiredString(body, 'projectId'), scope[2] === 'grant-project'));
    return 200;
  }
  const revokeCredential = match(pathname, /^\/api\/v1\/mcp-clients\/([^/]+)\/revoke$/);
  if (revokeCredential && method === 'POST') {
    sendJson(res, 200, store.revokeMcpCredential(decodeURIComponent(revokeCredential[1] ?? '')));
    return 200;
  }
  const drafts = match(pathname, /^\/api\/v1\/projects\/([^/]+)\/reply-drafts$/);
  if (drafts && method === 'GET') {
    sendJson(res, 200, store.listReplyDrafts(decodeURIComponent(drafts[1] ?? '')));
    return 200;
  }
  const approveDraft = match(pathname, /^\/api\/v1\/reply-drafts\/([^/]+)\/approve$/);
  if (approveDraft && method === 'POST') {
    const body = await readJson(req);
    sendJson(
      res,
      200,
      store.approveReplyDraft(decodeURIComponent(approveDraft[1] ?? ''), {
        acknowledgeFindings: body.acknowledgeFindings === true,
      }),
    );
    return 200;
  }
  const rejectDraft = match(pathname, /^\/api\/v1\/reply-drafts\/([^/]+)\/reject$/);
  if (rejectDraft && method === 'POST') {
    sendJson(res, 200, store.rejectReplyDraft(decodeURIComponent(rejectDraft[1] ?? '')));
    return 200;
  }
  if (method === 'GET' && pathname === '/api/v1/adapters') {
    sendJson(res, 200, adapterReports(listMcpActivity(store)));
    return 200;
  }
  if (method === 'GET' && pathname === '/api/v1/diagnostics') {
    sendJson(res, 200, diagnostics(store));
    return 200;
  }
  const rename = match(pathname, /^\/api\/v1\/projects\/([^/]+)\/rename$/);
  if (rename && method === 'POST') {
    const body = await readJson(req);
    const id = decodeURIComponent(rename[1] ?? '');
    renameProject(store, id, requiredString(body, 'name'));
    sendJson(res, 200, store.getProject(id));
    return 200;
  }
  const archive = match(pathname, /^\/api\/v1\/projects\/([^/]+)\/archive$/);
  if (archive && method === 'POST') {
    const id = decodeURIComponent(archive[1] ?? '');
    archiveProject(store, id);
    sendJson(res, 200, store.getProject(id));
    return 200;
  }
  const restore = match(pathname, /^\/api\/v1\/projects\/([^/]+)\/restore$/);
  if (restore && method === 'POST') {
    const id = decodeURIComponent(restore[1] ?? '');
    restoreProject(store, id);
    sendJson(res, 200, store.getProject(id));
    return 200;
  }
  const memory = match(pathname, /^\/api\/v1\/projects\/([^/]+)\/memory$/);
  if (memory && method === 'GET') {
    const limit = optionalInteger(url.searchParams.get('limit'));
    const status = memoryStatus(url.searchParams.get('status'));
    sendJson(
      res,
      200,
      listMemory(store, {
        projectId: decodeURIComponent(memory[1] ?? ''),
        ...(url.searchParams.get('clientId')
          ? { clientId: url.searchParams.get('clientId') as string }
          : {}),
        ...(url.searchParams.get('q') ? { query: url.searchParams.get('q') as string } : {}),
        ...(status === undefined ? {} : { status }),
        ...(limit === undefined ? {} : { limit }),
      }),
    );
    return 200;
  }
  const bindings = match(pathname, /^\/api\/v1\/projects\/([^/]+)\/bindings$/);
  if (bindings && method === 'GET') {
    sendJson(res, 200, listBindings(store, decodeURIComponent(bindings[1] ?? '')));
    return 200;
  }
  const conversations = match(pathname, /^\/api\/v1\/projects\/([^/]+)\/conversations$/);
  if (conversations && method === 'GET') {
    sendJson(res, 200, listConversations(store, decodeURIComponent(conversations[1] ?? '')));
    return 200;
  }
  const workspaces = match(pathname, /^\/api\/v1\/projects\/([^/]+)\/workspaces$/);
  if (workspaces && method === 'GET') {
    sendJson(res, 200, listWorkspaces(store, decodeURIComponent(workspaces[1] ?? '')));
    return 200;
  }
  const projectSessions = match(pathname, /^\/api\/v1\/projects\/([^/]+)\/context-sessions$/);
  if (projectSessions && method === 'GET') {
    sendJson(res, 200, listContextSessions(store, decodeURIComponent(projectSessions[1] ?? '')));
    return 200;
  }
  if (method === 'POST' && pathname === '/api/v1/workspaces') {
    const body = await readJson(req);
    const input = {
      projectId: requiredString(body, 'projectId'),
      clientId: requiredString(body, 'clientId'),
      externalRef: requiredString(body, 'externalRef'),
      title: requiredString(body, 'title'),
    };
    sendJson(res, 201, body.replace === true ? replaceWorkspace(store, input) : createWorkspace(store, input));
    return 201;
  }
  if (method === 'POST' && pathname === '/api/v1/conversations') {
    const body = await readJson(req);
    const externalRef = optionalString(body, 'externalRef');
    const workspaceId = optionalString(body, 'workspaceId');
    sendJson(
      res,
      201,
      createConversation(store, {
        projectId: requiredString(body, 'projectId'),
        clientId: requiredString(body, 'clientId'),
        title: requiredString(body, 'title'),
        ...(externalRef === undefined ? {} : { externalRef }),
        ...(workspaceId === undefined ? {} : { workspaceId }),
      }),
    );
    return 201;
  }
  if (method === 'POST' && (pathname === '/api/v1/chatgpt/preview' || pathname === '/api/v1/chatgpt/import')) {
    if (header(req, 'origin') !== undefined || !bearerToken(req)) {
      sendJson(res, 403, { error: { code: 'ORIGIN', message: 'Local token required.' } });
      return 403;
    }
    const body = await readJson(req);
    const project = requiredString(body, 'projectId');
    const paths = Array.isArray(body.paths) ? stringList(body.paths) : [];
    const result = pathname.endsWith('/preview') ? previewChatGPT(store, project, paths)
      : importChatGPT(store, project, paths, requiredString(body, 'previewId'),
          Array.isArray(body.itemIds) ? stringList(body.itemIds) : [],
          body.confirm === true, body.acknowledgeFindings === true);
    sendJson(res, 200, result);
    return 200;
  }
  if (method === 'POST' && pathname === '/api/v1/memory/messages') {
    const body = await readJson(req);
    const methodName = requiredString(body, 'captureMethod');
    if (methodName !== 'clipboard' && methodName !== 'manual') {
      throw new ContextBridgeError('SCHEMA_INVALID', 'captureMethod must be clipboard or manual.');
    }
    sendJson(
      res,
      201,
      captureMessage(store, {
        projectId: requiredString(body, 'projectId'),
        clientId: requiredString(body, 'clientId'),
        role: requiredRole(body),
        text: requiredString(body, 'text'),
        captureMethod: methodName,
        confirm: body.confirm === true,
        ...(optionalString(body, 'sourceModel') === undefined
          ? {}
          : { sourceModel: optionalString(body, 'sourceModel') }),
        ...(optionalString(body, 'conversationId') === undefined
          ? {}
          : { conversationId: optionalString(body, 'conversationId') }),
      }),
    );
    return 201;
  }
  if (method === 'POST' && pathname === '/api/v1/memory/files') {
    const body = await readJson(req);
    sendJson(
      res,
      201,
      captureFile(store, {
        projectId: requiredString(body, 'projectId'),
        name: requiredString(body, 'name'),
        text: requiredString(body, 'text'),
        confirm: body.confirm === true,
        ...(optionalString(body, 'conversationId') === undefined
          ? {}
          : { conversationId: optionalString(body, 'conversationId') }),
      }),
    );
    return 201;
  }
  const approveMemory = match(pathname, /^\/api\/v1\/memory\/messages\/([^/]+)\/approve$/);
  if (approveMemory && method === 'POST') {
    sendJson(res, 200, approveMessage(store, decodeURIComponent(approveMemory[1] ?? '')));
    return 200;
  }
  const pin = match(pathname, /^\/api\/v1\/memory\/messages\/([^/]+)\/pin$/);
  if (pin && method === 'POST') {
    const body = await readJson(req);
    sendJson(res, 200, setPinned(store, decodeURIComponent(pin[1] ?? ''), body.pinned === true));
    return 200;
  }
  const deleteMemory = match(pathname, /^\/api\/v1\/memory\/messages\/([^/]+)\/delete$/);
  if (deleteMemory && method === 'POST') {
    const body = await readJson(req);
    if (body.confirm !== true) {
      throw new ContextBridgeError('CONFIRMATION_REQUIRED', 'Deleting a memory record requires confirm true.');
    }
    sendJson(res, 200, deleteMessage(store, decodeURIComponent(deleteMemory[1] ?? '')));
    return 200;
  }
  const activity = match(pathname, /^\/api\/v1\/projects\/([^/]+)\/mcp-activity$/);
  if (method === 'GET' && activity) {
    const project = store.getProject(decodeURIComponent(activity[1] ?? ''));
    sendJson(res, 200, store.database.prepare(
      `SELECT client_id AS clientId, last_read_at AS lastReadAt, last_write_at AS lastWriteAt
       FROM project_mcp_activity WHERE project_id = ? ORDER BY client_id`,
    ).all(project.id));
    return 200;
  }
  const sharing = match(pathname, /^\/api\/v1\/projects\/([^/]+)\/(shared-memory|notes)$/);
  if (sharing) {
    const projectId = decodeURIComponent(sharing[1]!);
    if (method === 'GET' && sharing[2] === 'shared-memory') {
      sendJson(res, 200, { autoShare: autoShare(store, projectId) });
      return 200;
    }
    if (method === 'POST') {
      const body = await readJson(req);
      if (body.confirm !== true) throw new ContextBridgeError('CONFIRMATION_REQUIRED', 'Confirm this change.');
      if (sharing[2] === 'notes') {
        const clientId = requiredString(body, 'clientId');
        if (!['cursor', 'chatgpt'].includes(clientId)) throw new ContextBridgeError('SCHEMA_INVALID', 'Choose a local client.');
        sendJson(res, 201, saveProjectNote(store, { projectId, clientId, role: 'user',
          text: requiredString(body, 'text'), captureMethod: 'manual', sourceModel: 'ContextBridge note' }));
        return 201;
      }
      if (typeof body.autoShare !== 'boolean') throw new ContextBridgeError('SCHEMA_INVALID', 'Expected autoShare boolean.');
      sendJson(res, 200, setAutoShare(store, projectId, body.autoShare));
      return 200;
    }
  }
  const capturePolicy = match(pathname, /^\/api\/v1\/projects\/([^/]+)\/capture-policy$/);
  if (capturePolicy && method === 'GET') {
    sendJson(res, 200, { policy: getCapturePolicy(store, decodeURIComponent(capturePolicy[1] ?? '')) });
    return 200;
  }
  if (capturePolicy && method === 'POST') {
    const body = await readJson(req);
    const policy = requiredString(body, 'policy');
    if (policy !== 'manual' && policy !== 'automatic_draft') {
      throw new ContextBridgeError('SCHEMA_INVALID', 'Capture policy must be manual or automatic_draft.');
    }
    sendJson(res, 200, {
      policy: setCapturePolicy(store, decodeURIComponent(capturePolicy[1] ?? ''), policy),
    });
    return 200;
  }
  const recall = match(pathname, /^\/api\/v1\/projects\/([^/]+)\/recall$/);
  if (recall && method === 'POST') {
    const body = await readJson(req);
    sendJson(
      res,
      200,
      recallProjectMemory(store, {
        projectId: decodeURIComponent(recall[1] ?? ''),
        ...(typeof body.query === 'string' ? { query: body.query } : {}),
      }),
    );
    return 200;
  }
  const remember = match(pathname, /^\/api\/v1\/projects\/([^/]+)\/remember$/);
  if (remember && method === 'POST') {
    const body = await readJson(req);
    const role = requiredString(body, 'role');
    if (role !== 'user' && role !== 'assistant' && role !== 'unknown') {
      throw new ContextBridgeError('SCHEMA_INVALID', 'Invalid message role.');
    }
    sendJson(
      res,
      201,
      rememberProjectResult(store, {
        projectId: decodeURIComponent(remember[1] ?? ''),
        clientId: requiredString(body, 'clientId'),
        role,
        text: requiredString(body, 'text'),
        ...(typeof body.sourceModel === 'string' ? { sourceModel: body.sourceModel } : {}),
      }),
    );
    return 201;
  }
  const transferPreview = match(pathname, /^\/api\/v1\/projects\/([^/]+)\/transfer-preview$/);
  if (transferPreview && method === 'POST') {
    const body = await readJson(req);
    sendJson(
      res,
      200,
      transferProjectMemory(store, {
        projectId: decodeURIComponent(transferPreview[1] ?? ''),
        ...(typeof body.query === 'string' ? { query: body.query } : {}),
      }),
    );
    return 200;
  }
  const contextPreview = match(pathname, /^\/api\/v1\/projects\/([^/]+)\/context-preview$/);
  if (contextPreview && method === 'POST') {
    const body = await readJson(req);
    const evidenceIds = Array.isArray(body.evidenceIds)
      ? body.evidenceIds.filter((id): id is string => typeof id === 'string')
      : undefined;
    sendJson(
      res,
      200,
      buildProjectContext(store, {
        projectId: decodeURIComponent(contextPreview[1] ?? ''),
        provider: new SqliteFtsProvider(store),
        ...(typeof body.query === 'string' ? { query: body.query } : {}),
        ...(evidenceIds === undefined ? {} : { evidenceIds }),
      }),
    );
    return 200;
  }
  if (method === 'POST' && pathname === '/api/v1/bindings') {
    const body = await readJson(req);
    sendJson(
      res,
      201,
      createBinding(store, {
        projectId: requiredString(body, 'projectId'),
        clientId: requiredString(body, 'clientId'),
        label: requiredString(body, 'label'),
        ...(optionalString(body, 'externalRef') === undefined
          ? {}
          : { externalRef: optionalString(body, 'externalRef') }),
        ...(optionalString(body, 'workspaceRef') === undefined
          ? {}
          : { workspaceRef: optionalString(body, 'workspaceRef') }),
        ...(optionalString(body, 'conversationId') === undefined
          ? {}
          : { conversationId: optionalString(body, 'conversationId') }),
      }),
    );
    return 201;
  }
  const bindingUpdate = match(pathname, /^\/api\/v1\/bindings\/([^/]+)\/update$/);
  if (bindingUpdate && method === 'POST') {
    const body = await readJson(req);
    sendJson(
      res,
      200,
      updateBinding(store, decodeURIComponent(bindingUpdate[1] ?? ''), {
        ...(optionalString(body, 'label') === undefined ? {} : { label: optionalString(body, 'label') }),
        ...(optionalString(body, 'externalRef') === undefined
          ? {}
          : { externalRef: optionalString(body, 'externalRef') }),
        ...(optionalString(body, 'workspaceRef') === undefined
          ? {}
          : { workspaceRef: optionalString(body, 'workspaceRef') }),
      }),
    );
    return 200;
  }
  const bindingConfirm = match(pathname, /^\/api\/v1\/bindings\/([^/]+)\/confirm$/);
  if (bindingConfirm && method === 'POST') {
    sendJson(res, 200, confirmBinding(store, decodeURIComponent(bindingConfirm[1] ?? '')));
    return 200;
  }
  const bindingRemove = match(pathname, /^\/api\/v1\/bindings\/([^/]+)\/remove$/);
  if (bindingRemove && method === 'POST') {
    sendJson(res, 200, removeBinding(store, decodeURIComponent(bindingRemove[1] ?? '')));
    return 200;
  }
  const bindingStale = match(pathname, /^\/api\/v1\/bindings\/([^/]+)\/stale$/);
  if (bindingStale && method === 'POST') {
    sendJson(res, 200, markBindingStale(store, decodeURIComponent(bindingStale[1] ?? '')));
    return 200;
  }
  if (method === 'POST' && pathname === '/api/v1/context-sessions') {
    const body = await readJson(req);
    const ttl = optionalInteger(typeof body.ttlSeconds === 'number' ? String(body.ttlSeconds) : undefined);
    sendJson(
      res,
      201,
      createContextSession(store, {
        projectId: requiredString(body, 'projectId'),
        ...(ttl === undefined ? {} : { ttlSeconds: ttl }),
      }),
    );
    return 201;
  }
  const sessionClient = match(pathname, /^\/api\/v1\/context-sessions\/([^/]+)\/client$/);
  if (sessionClient && method === 'POST') {
    const body = await readJson(req);
    sendJson(
      res,
      200,
      selectSessionClient(store, {
        sessionId: decodeURIComponent(sessionClient[1] ?? ''),
        clientId: requiredString(body, 'clientId'),
        ...(optionalString(body, 'targetModel') === undefined
          ? {}
          : { targetModel: optionalString(body, 'targetModel') }),
      }),
    );
    return 200;
  }
  const sessionReview = match(pathname, /^\/api\/v1\/context-sessions\/([^/]+)\/review$/);
  if (sessionReview && method === 'POST') {
    const body = await readJson(req);
    sendJson(
      res,
      200,
      reviewContext(store, {
        sessionId: decodeURIComponent(sessionReview[1] ?? ''),
        mode: requiredMode(body),
        ...(Array.isArray(body.messageIds) ? { messageIds: stringList(body.messageIds) } : {}),
        ...(Array.isArray(body.fileIds) ? { fileIds: stringList(body.fileIds) } : {}),
        ...(typeof body.recentCount === 'number' ? { recentCount: body.recentCount } : {}),
        ...(optionalString(body, 'sourceClientId') === undefined
          ? {}
          : { sourceClientId: optionalString(body, 'sourceClientId') }),
        ...(optionalString(body, 'since') === undefined ? {} : { since: optionalString(body, 'since') }),
        ...(typeof body.byteLimit === 'number' ? { byteLimit: body.byteLimit } : {}),
        acknowledgeFindings: body.acknowledgeFindings === true,
        ...(optionalString(body, 'conversationId') === undefined
          ? {}
          : { conversationId: optionalString(body, 'conversationId') }),
        ...(optionalString(body, 'workspaceId') === undefined
          ? {}
          : { workspaceId: optionalString(body, 'workspaceId') }),
        captureClipboard: body.captureClipboard !== false,
      }),
    );
    return 200;
  }
  const sessionActivate = match(pathname, /^\/api\/v1\/context-sessions\/([^/]+)\/activate$/);
  if (sessionActivate && method === 'POST') {
    const body = await readJson(req);
    sendJson(
      res,
      200,
      activateContextSession(store, decodeURIComponent(sessionActivate[1] ?? ''), body.confirm === true),
    );
    return 200;
  }
  const sessionBinding = match(pathname, /^\/api\/v1\/context-sessions\/([^/]+)\/binding$/);
  if (sessionBinding && method === 'POST') {
    const body = await readJson(req);
    sendJson(
      res,
      200,
      attachSessionBinding(
        store,
        decodeURIComponent(sessionBinding[1] ?? ''),
        requiredString(body, 'bindingId'),
      ),
    );
    return 200;
  }
  const sessionCaptureFlag = match(pathname, /^\/api\/v1\/context-sessions\/([^/]+)\/capture$/);
  if (sessionCaptureFlag && method === 'POST') {
    const body = await readJson(req);
    sendJson(
      res,
      200,
      setSessionCapture(store, decodeURIComponent(sessionCaptureFlag[1] ?? ''), body.enabled === true),
    );
    return 200;
  }
  const sessionCapture = match(pathname, /^\/api\/v1\/context-sessions\/([^/]+)\/capture-message$/);
  if (sessionCapture && method === 'POST') {
    const body = await readJson(req);
    sendJson(
      res,
      201,
      recordSessionCapture(store, {
        sessionId: decodeURIComponent(sessionCapture[1] ?? ''),
        bindingId: requiredString(body, 'bindingId'),
        role: requiredRole(body),
        text: requiredString(body, 'text'),
        complete: body.complete === true,
        ...(optionalString(body, 'sourceModel') === undefined
          ? {}
          : { sourceModel: optionalString(body, 'sourceModel') }),
      }),
    );
    return 201;
  }
  const sessionDelivery = match(pathname, /^\/api\/v1\/context-sessions\/([^/]+)\/delivery$/);
  if (sessionDelivery && method === 'POST') {
    const body = await readJson(req);
    sendJson(
      res,
      200,
      recordDelivery(store, {
        sessionId: decodeURIComponent(sessionDelivery[1] ?? ''),
        mechanism: requiredString(body, 'mechanism'),
        destinationClientId: requiredString(body, 'destinationClientId'),
      }),
    );
    return 200;
  }
  const sessionClose = match(pathname, /^\/api\/v1\/context-sessions\/([^/]+)\/close$/);
  if (sessionClose && method === 'POST') {
    sendJson(res, 200, closeContextSession(store, decodeURIComponent(sessionClose[1] ?? '')));
    return 200;
  }
  const sessionRevoke = match(pathname, /^\/api\/v1\/context-sessions\/([^/]+)\/revoke$/);
  if (sessionRevoke && method === 'POST') {
    sendJson(res, 200, revokeContextSession(store, decodeURIComponent(sessionRevoke[1] ?? '')));
    return 200;
  }
  if (method === 'POST' && pathname === '/api/v1/handoffs') {
    const body = await readJson(req);
    sendJson(
      res,
      201,
      createHandoff(store, {
        projectId: requiredString(body, 'projectId'),
        sourceClient: requiredString(body, 'sourceClient'),
        destinationClient: requiredString(body, 'destinationClient'),
        text: requiredString(body, 'text'),
        confirm: body.confirm === true,
        ...(optionalString(body, 'conversationId') === undefined
          ? {}
          : { conversationId: optionalString(body, 'conversationId') }),
        ...(optionalString(body, 'bindingId') === undefined ? {} : { bindingId: optionalString(body, 'bindingId') }),
      }),
    );
    return 201;
  }
  const projectHandoffs = match(pathname, /^\/api\/v1\/projects\/([^/]+)\/handoffs$/);
  if (projectHandoffs && method === 'GET') {
    sendJson(res, 200, listHandoffs(store, decodeURIComponent(projectHandoffs[1] ?? '')));
    return 200;
  }
  const handoffRoute = match(pathname, /^\/api\/v1\/handoffs\/([^/]+)$/);
  if (handoffRoute && method === 'GET') {
    sendJson(res, 200, getHandoff(store, decodeURIComponent(handoffRoute[1] ?? '')));
    return 200;
  }
  const handoffDelivery = match(pathname, /^\/api\/v1\/handoffs\/([^/]+)\/delivery$/);
  if (handoffDelivery && method === 'POST') {
    const body = await readJson(req);
    sendJson(
      res,
      200,
      recordHandoffDelivery(store, {
        handoffId: decodeURIComponent(handoffDelivery[1] ?? ''),
        status: requiredString(body, 'status'),
        mechanism: requiredString(body, 'mechanism'),
      }),
    );
    return 200;
  }
  const handoffReceipts = match(pathname, /^\/api\/v1\/handoffs\/([^/]+)\/receipts$/);
  if (handoffReceipts && method === 'GET') {
    sendJson(res, 200, listHandoffReceipts(store, decodeURIComponent(handoffReceipts[1] ?? '')));
    return 200;
  }
  const handoffResult = match(pathname, /^\/api\/v1\/handoffs\/([^/]+)\/result$/);
  if (handoffResult && method === 'POST') {
    const body = await readJson(req);
    sendJson(
      res,
      200,
      saveLocalHandoffResult(store, {
        handoffId: decodeURIComponent(handoffResult[1] ?? ''),
        text: requiredString(body, 'text'),
        confirm: body.confirm === true,
      }),
    );
    return 200;
  }
  const handoffConversation = match(pathname, /^\/api\/v1\/handoffs\/([^/]+)\/conversation$/);
  if (handoffConversation && method === 'POST') {
    const body = await readJson(req);
    sendJson(
      res,
      200,
      recordConversationCheck(store, {
        handoffId: decodeURIComponent(handoffConversation[1] ?? ''),
        conversationCheck: requiredString(body, 'conversationCheck'),
        ...(optionalString(body, 'conversationId') === undefined
          ? {}
          : { conversationId: optionalString(body, 'conversationId') }),
      }),
    );
    return 200;
  }
  const handoffReturn = match(pathname, /^\/api\/v1\/handoffs\/([^/]+)\/result\/delivery$/);
  if (handoffReturn && method === 'POST') {
    const body = await readJson(req);
    sendJson(
      res,
      200,
      recordResultReturned(store, {
        handoffId: decodeURIComponent(handoffReturn[1] ?? ''),
        status: requiredString(body, 'status'),
        mechanism: requiredString(body, 'mechanism'),
      }),
    );
    return 200;
  }
  const handoffFail = match(pathname, /^\/api\/v1\/handoffs\/([^/]+)\/fail$/);
  if (handoffFail && method === 'POST') {
    const body = await readJson(req);
    sendJson(
      res,
      200,
      failHandoff(store, {
        handoffId: decodeURIComponent(handoffFail[1] ?? ''),
        detail: requiredString(body, 'detail'),
      }),
    );
    return 200;
  }
  const handoffCancel = match(pathname, /^\/api\/v1\/handoffs\/([^/]+)\/cancel$/);
  if (handoffCancel && method === 'POST') {
    sendJson(res, 200, cancelHandoff(store, decodeURIComponent(handoffCancel[1] ?? '')));
    return 200;
  }
  const handoffApprove = match(pathname, /^\/api\/v1\/handoffs\/([^/]+)\/result\/approve$/);
  if (handoffApprove && method === 'POST') {
    sendJson(res, 200, approveHandoffResult(store, decodeURIComponent(handoffApprove[1] ?? '')));
    return 200;
  }
  const sessionPreviewRoute = match(pathname, /^\/api\/v1\/context-sessions\/([^/]+)\/preview$/);
  if (sessionPreviewRoute && method === 'GET') {
    sendJson(res, 200, sessionPreview(store, decodeURIComponent(sessionPreviewRoute[1] ?? '')));
    return 200;
  }
  const sessionEvents = match(pathname, /^\/api\/v1\/context-sessions\/([^/]+)\/events$/);
  if (sessionEvents && method === 'GET') {
    sendJson(res, 200, listSessionEvents(store, decodeURIComponent(sessionEvents[1] ?? '')));
    return 200;
  }
  const sessionOne = match(pathname, /^\/api\/v1\/context-sessions\/([^/]+)$/);
  if (sessionOne && method === 'GET') {
    sendJson(res, 200, getContextSession(store, decodeURIComponent(sessionOne[1] ?? '')));
    return 200;
  }
  sendJson(res, 404, { error: { code: 'NOT_FOUND', message: 'No such API route.' } });
  return 404;
}

function serveStatic(
  res: ServerResponse,
  pathname: string,
  token: string,
  dashboardOrigin: string,
  origin: string | undefined,
): number {
  const name = STATIC_FILES.get(pathname);
  if (!name) return 404;
  const root = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '../../../apps/dashboard',
  );
  const file = path.join(root, name);
  if (!file.startsWith(`${root}${path.sep}`) && file !== path.join(root, name)) {
    sendJson(res, 404, { error: { code: 'NOT_FOUND', message: 'No such file.' } });
    return 404;
  }
  const bytes = readFileSync(file);
  const headers: Record<string, string> = {
    'content-type': STATIC_TYPES.get(name) ?? 'application/octet-stream',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'content-security-policy':
      "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
    'referrer-policy': 'no-referrer',
  };
  if (name === 'index.html' && (origin === undefined || origin === dashboardOrigin)) {
    headers['set-cookie'] = `contextbridge_session=${token}; HttpOnly; SameSite=Strict; Path=/`;
    headers['content-security-policy'] += `; form-action ${dashboardOrigin}`;
  }
  res.writeHead(200, headers);
  res.end(bytes);
  return 200;
}

function authorized(
  req: IncomingMessage,
  token: string,
  origin: string | undefined,
  dashboardOrigin: string,
  paired: readonly string[],
): boolean {
  const bearer = bearerToken(req);
  const cookie = cookieToken(req);
  const presented = bearer ?? cookie;
  const matches = tokenEquals(presented, token);
  if (origin?.startsWith('chrome-extension://')) {
    const id = origin.slice('chrome-extension://'.length);
    return paired.includes(id) && bearer !== undefined && tokenEquals(bearer, token);
  }
  if (origin !== undefined && origin !== dashboardOrigin) return false;
  return matches;
}

function originAllowed(
  origin: string | undefined,
  dashboardOrigin: string,
  paired: readonly string[],
): boolean {
  if (origin === dashboardOrigin) return true;
  if (!origin?.startsWith('chrome-extension://')) return false;
  return paired.includes(origin.slice('chrome-extension://'.length));
}

function hostAllowed(host: string | undefined, port: number): boolean {
  return host === `127.0.0.1:${port}` || host === `localhost:${port}`;
}

function bearerToken(req: IncomingMessage): string | undefined {
  const authorization = header(req, 'authorization');
  if (authorization?.toLowerCase().startsWith('bearer ')) return authorization.slice(7).trim();
  return header(req, 'x-contextbridge-token');
}

function cookieToken(req: IncomingMessage): string | undefined {
  const cookie = header(req, 'cookie');
  if (!cookie) return undefined;
  for (const part of cookie.split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name === 'contextbridge_session') return rest.join('=');
  }
  return undefined;
}

function header(req: IncomingMessage, name: string): string | undefined {
  const value = req.headers[name];
  if (Array.isArray(value)) return value[0];
  return value;
}

function contentLength(req: IncomingMessage): number | undefined {
  const value = header(req, 'content-length');
  if (value === undefined) return undefined;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 0) {
    throw new ContextBridgeError('SCHEMA_INVALID', 'Content-Length is not a size.');
  }
  return parsed;
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  const bytes = await readBody(req);
  try {
    const parsed = JSON.parse(bytes.toString('utf8')) as unknown;
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      throw new ContextBridgeError('SCHEMA_INVALID', 'JSON body must be an object.');
    }
    return parsed as Record<string, unknown>;
  } catch (error) {
    if (error instanceof ContextBridgeError) throw error;
    throw new ContextBridgeError('INVALID_JSON', 'Request body is not JSON.');
  }
}

function readBody(req: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_HTTP_BODY) {
        req.pause();
        reject(
          new ContextBridgeError('PAYLOAD_TOO_LARGE', `Body limit is ${MAX_HTTP_BODY} bytes.`),
        );
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function requiredString(body: Record<string, unknown>, key: string): string {
  const value = body[key];
  if (typeof value !== 'string' || value.length === 0) {
    throw new ContextBridgeError('SCHEMA_INVALID', `${key} must be a non-empty string.`);
  }
  return value;
}

function requiredRole(body: Record<string, unknown>): MemoryRole {
  const role = body.role;
  if (role !== 'user' && role !== 'assistant' && role !== 'unknown') {
    throw new ContextBridgeError('SCHEMA_INVALID', 'Invalid message role.');
  }
  return role;
}

function requiredMode(body: Record<string, unknown>): RetrievalMode {
  const mode = body.mode;
  if (mode !== 'manual' && mode !== 'recent' && mode !== 'on_demand') {
    throw new ContextBridgeError('SCHEMA_INVALID', 'Unknown retrieval mode.');
  }
  return mode;
}

function stringList(value: unknown[]): string[] {
  return value.map((item) => {
    if (typeof item !== 'string' || item.length === 0) {
      throw new ContextBridgeError('SCHEMA_INVALID', 'Each id must be a string.');
    }
    return item;
  });
}

function memoryStatus(value: string | null): 'approved' | 'draft' | undefined {
  if (value === null || value.length === 0) return undefined;
  if (value === 'approved' || value === 'draft') return value;
  throw new ContextBridgeError('SCHEMA_INVALID', 'status must be approved or draft.');
}

function optionalInteger(value: string | undefined | null): number | undefined {
  if (value === undefined || value === null || value.length === 0) return undefined;
  const parsed = Number(value);
  if (!Number.isInteger(parsed)) {
    throw new ContextBridgeError('SCHEMA_INVALID', 'Expected an integer.');
  }
  return parsed;
}

function optionalString(body: Record<string, unknown>, key: string): string | undefined {
  const value = body[key];
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string') {
    throw new ContextBridgeError('SCHEMA_INVALID', `${key} must be a string.`);
  }
  return value;
}

function readMessages(body: Record<string, unknown>): NewMessageInput[] {
  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    throw new ContextBridgeError('PACKET_EMPTY', 'A packet needs at least one message.');
  }
  return body.messages.map((item) => {
    if (typeof item !== 'object' || item === null) {
      throw new ContextBridgeError('SCHEMA_INVALID', 'Each message must be an object.');
    }
    const record = item as Record<string, unknown>;
    const role = record.role;
    if (role !== 'user' && role !== 'assistant' && role !== 'unknown') {
      throw new ContextBridgeError('SCHEMA_INVALID', 'Invalid message role.');
    }
    if (typeof record.text !== 'string') {
      throw new ContextBridgeError('SCHEMA_INVALID', 'Message text must be a string.');
    }
    return { role, text: record.text };
  });
}

function readArtifacts(body: Record<string, unknown>): { relativePath: string }[] | undefined {
  if (body.artifacts === undefined) return undefined;
  if (!Array.isArray(body.artifacts)) {
    throw new ContextBridgeError('SCHEMA_INVALID', 'artifacts must be an array.');
  }
  return body.artifacts.map((item) => {
    if (typeof item !== 'object' || item === null) {
      throw new ContextBridgeError('SCHEMA_INVALID', 'Each artifact must be an object.');
    }
    const relativePath = (item as { relativePath?: unknown }).relativePath;
    if (typeof relativePath !== 'string') {
      throw new ContextBridgeError('SCHEMA_INVALID', 'Artifact relativePath must be a string.');
    }
    return { relativePath };
  });
}

function match(pathname: string, pattern: RegExp): RegExpMatchArray | null {
  return pathname.match(pattern);
}

function sendJson(res: ServerResponse, status: number, value: unknown): void {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  });
  res.end(JSON.stringify(value));
}

function publicError(
  token: string,
  error: unknown,
): { status: number; body: { error: { code: string; message: string } } } {
  if (error instanceof ContextBridgeError || error instanceof PathGuardError) {
    return {
      status: statusFor(error.code),
      body: { error: { code: error.code, message: scrub(error.message, token) } },
    };
  }
  return { status: 500, body: internalError(token, error) };
}

function internalError(
  token: string,
  error: unknown,
): { error: { code: string; message: string } } {
  const message = error instanceof Error ? error.message : 'The request failed.';
  return { error: { code: 'INTERNAL', message: scrub(message, token) } };
}

function scrub(message: string, token: string): string {
  return message.split(token).join('[redacted]').slice(0, 500);
}

function readProjectIds(body: Record<string, unknown>): string[] {
  if (!Array.isArray(body.projectIds) || body.projectIds.length === 0) {
    throw new ContextBridgeError('PROJECT_REQUIRED', 'projectIds must list at least one project.');
  }
  return body.projectIds.map((item) => {
    if (typeof item !== 'string' || item.length === 0) {
      throw new ContextBridgeError('SCHEMA_INVALID', 'Each project id must be a string.');
    }
    return item;
  });
}

async function serveMcp(
  store: ContextStore,
  dashboardToken: string,
  req: IncomingMessage,
  res: ServerResponse,
  port: number,
  origin: string | undefined,
): Promise<number> {
  const method = req.method ?? 'GET';
  if (method === 'GET' || method === 'DELETE') {
    res.writeHead(405, { allow: 'POST', 'cache-control': 'no-store' });
    res.end();
    return 405;
  }
  if (method !== 'POST') {
    sendJson(res, 405, { error: { code: 'METHOD', message: 'MCP accepts POST.' } });
    return 405;
  }
  const loopbackOrigin =
    origin === `http://127.0.0.1:${port}` || origin === `http://localhost:${port}`;
  if (origin !== undefined && !loopbackOrigin) {
    sendJson(res, 403, { error: { code: 'ORIGIN', message: 'Origin is not allowed.' } });
    return 403;
  }
  const bearer = bearerToken(req);
  if (!bearer || tokenEquals(bearer, dashboardToken)) {
    sendJson(res, 401, {
      error: { code: 'UNAUTHORIZED', message: 'An MCP client credential is required.' },
    });
    return 401;
  }
  const principal = store.authenticateMcp(bearer);
  if (!principal) {
    sendJson(res, 401, {
      error: { code: 'UNAUTHORIZED', message: 'An MCP client credential is required.' },
    });
    return 401;
  }
  const raw = (await readBody(req)).toString('utf8');
  const accept = header(req, 'accept');
  const protocolVersion = header(req, 'mcp-protocol-version');
  const mcpMethod = header(req, 'mcp-method');
  const mcpName = header(req, 'mcp-name');
  // A scope or credential can be revoked while the request body is arriving.
  const current = store.authenticateMcp(bearer);
  if (!current) {
    sendJson(res, 401, { error: { code: 'UNAUTHORIZED', message: 'An MCP client credential is required.' } });
    return 401;
  }
  const result = dispatchMcp({
    store,
    principal: current,
    rawBody: raw,
    headers: {
      ...(accept === undefined ? {} : { accept }),
      ...(protocolVersion === undefined ? {} : { protocolVersion }),
      ...(mcpMethod === undefined ? {} : { method: mcpMethod }),
      ...(mcpName === undefined ? {} : { name: mcpName }),
    },
  });
  if (result.body === undefined) {
    res.writeHead(result.status, { 'cache-control': 'no-store' });
    res.end();
    return result.status;
  }
  sendJson(res, result.status, result.body);
  return result.status;
}

function statusFor(code: string): number {
  if (code === 'PAYLOAD_TOO_LARGE' || code === 'PACKET_TOO_LARGE' || code === 'CONTEXT_TOO_LARGE') {
    return 413;
  }
  if (
    code === 'PROJECT_MISSING' ||
    code === 'PACKET_MISSING' ||
    code === 'TRANSFER_MISSING' ||
    code === 'CREDENTIAL_MISSING' ||
    code === 'DRAFT_MISSING' ||
    code === 'MESSAGE_MISSING' ||
    code === 'FILE_MISSING' ||
    code === 'SESSION_MISSING' ||
    code === 'BINDING_MISSING'
  ) {
    return 404;
  }
  if (
    code === 'NOT_APPROVED' ||
    code === 'PROJECT_SCOPE' ||
    code === 'SESSION_INACTIVE' ||
    code === 'SESSION_EXPIRED' ||
    code === 'SESSION_CLIENT' ||
    code === 'BINDING_STALE'
  ) {
    return 403;
  }
  if (
    code === 'PRIVACY_REVIEW_REQUIRED' ||
    code === 'STALE_PACKET' ||
    code === 'INVALID_STATE' ||
    code === 'GITIGNORE_REQUIRED' ||
    code === 'HASH_MISMATCH' ||
    code === 'CONFIRMATION_REQUIRED' ||
    code === 'PROJECT_ARCHIVED' ||
    code === 'BINDING_MISMATCH' ||
    code === 'BINDING_DUPLICATE' ||
    code === 'WORKSPACE_IN_USE' ||
    code === 'DESTINATION_MISMATCH' ||
    code === 'STREAM_INCOMPLETE' ||
    code === 'UNSUPPORTED_DELIVERY'
  ) {
    return 409;
  }
  if (code === 'PATH_REFUSED' || code === 'ORIGIN' || code === 'BIND') return 403;
  return 400;
}
