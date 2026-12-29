# Local HTTP API

`contextbridge serve` listens on `127.0.0.1` only. One process serves this API, the dashboard, and `POST /mcp`. The default port is `47321`. The CLI and the API call the same store functions. Routes are in `packages/core/src/server.ts`.

Base path: `/api/v1/`

## Authorization

`config/auth-token` is created on first use: 32 random bytes as hex, mode `0600`. The process never prints it.

| Caller                         | How it authenticates                                                                                                                                             |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dashboard                      | `HttpOnly`, `SameSite=Strict` cookie `contextbridge_session`, set when `http://127.0.0.1:<port>/` loads. The HTML does not contain the token.                    |
| macOS app, curl, local program | `Authorization: Bearer <token>` or `X-ContextBridge-Token`. Either no `Origin` header, or `Origin: http://127.0.0.1:<port>`.                                     |
| Paired extension               | `Origin: chrome-extension://<id>` plus the bearer token. The id is registered with `contextbridge pair-extension <id>`. The token is never injected into a page. |

`GET /api/v1/health` and the dashboard files need no token. Every other `/api/v1/` route does.

- **Host.** `Host` must be `127.0.0.1:<port>` or `localhost:<port>`.
- **Origin.** A foreign `Origin`, including `null` and any `https://` origin, is rejected even with a valid token.
- **CORS.** `Access-Control-Allow-Origin` is never `*`.
- **Body size.** Request bodies are limited to 8 MiB plus 64 KiB.
- **Logs.** Only `method path status` is logged.

Errors look like `{ "error": { "code": "…", "message": "…" } }`, with no stack trace. Codes include:

| Status | Codes                                                                                                                                                                                      |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 400    | `HOST`, `SCHEMA_INVALID`                                                                                                                                                                   |
| 401    | `UNAUTHORIZED`                                                                                                                                                                             |
| 403    | `ORIGIN`, `PATH_REFUSED`, `NOT_APPROVED`, `PROJECT_SCOPE`, `SESSION_INACTIVE`, `SESSION_EXPIRED`, `SESSION_CLIENT`, `BINDING_STALE`                                                         |
| 404    | `NOT_FOUND` and every `*_MISSING` code (project, packet, transfer, credential, draft, message, file, session, binding)                                                                     |
| 409    | `PRIVACY_REVIEW_REQUIRED`, `CONFIRMATION_REQUIRED`, `STALE_PACKET`, `GITIGNORE_REQUIRED`, `HASH_MISMATCH`, `INVALID_STATE`, `PROJECT_ARCHIVED`, `BINDING_MISMATCH`, `BINDING_DUPLICATE`, `DESTINATION_MISMATCH` |
| 413    | `PAYLOAD_TOO_LARGE`, `PACKET_TOO_LARGE`, `CONTEXT_TOO_LARGE`                                                                                                                               |

`confirm` must be JSON `true`. A privacy finding blocks confirmation until `acknowledgeFindings` is true.

## Core, projects, and packets

| Method | Path                           | Body                                                                                   | Result                                          |
| ------ | ------------------------------ | -------------------------------------------------------------------------------------- | ----------------------------------------------- |
| GET    | `/api/v1/health`               |                                                                                        | `{ status, protocol, bind, migration, runtime }` |
| GET    | `/api/v1/status`               |                                                                                        | Projects, recent transfers, operations, clients |
| GET    | `/api/v1/clients`              |                                                                                        | Static client list                              |
| GET    | `/api/v1/adapters`             |                                                                                        | Declared capability states per application      |
| GET    | `/api/v1/diagnostics`          |                                                                                        | Store diagnostics, recorded MCP activity, and per-client credential, session, and retrieval checks |
| GET    | `/api/v1/projects`             |                                                                                        | Projects                                        |
| POST   | `/api/v1/projects`             | `{ name, rootPath? }`                                                                  | Project                                         |
| GET    | `/api/v1/projects/:id`         |                                                                                        | Project                                         |
| POST   | `/api/v1/projects/:id/rename`  | `{ name }`                                                                             | Project                                         |
| POST   | `/api/v1/projects/:id/archive` | `{}`                                                                                   | Project                                         |
| POST   | `/api/v1/projects/:id/restore` | `{}`                                                                                   | Project                                         |
| GET    | `/api/v1/projects/:id/history` |                                                                                        | Packets, revisions, transfers, receipts         |
| POST   | `/api/v1/packets`              | `{ projectId, sourceClient, sourceRef, title, messages, artifacts?, parentPacketId? }` | Packet                                          |
| POST   | `/api/v1/packets/import`       | `{ projectId?, requireParent?, envelope }`                                             | Import result                                   |
| GET    | `/api/v1/packets/:id`          |                                                                                        | Packet                                          |
| GET    | `/api/v1/packets/:id/markdown` |                                                                                        | Deterministic Markdown                          |
| POST   | `/api/v1/packets/:id/scan`     | `{}`                                                                                   | Findings and the scanner limitation             |
| POST   | `/api/v1/packets/:id/export`   | `{ root, relativePath, acceptGitRisk? }`                                               | Manual file export                              |
| POST   | `/api/v1/privacy/preview`      | `{ text }`                                                                             | Findings for unsaved text                       |

## Transfers, read grants, and reply drafts

| Method | Path                                | Body                                                                                  | Result                                 |
| ------ | ----------------------------------- | ------------------------------------------------------------------------------------- | -------------------------------------- |
| POST   | `/api/v1/transfers`                 | `{ packetId, destinationClientId, destinationRoot, destinationSessionId? }`           | Prepared transfer                      |
| GET    | `/api/v1/transfers/:id`             |                                                                                       | Transfer                               |
| POST   | `/api/v1/transfers/:id/confirm`     | `{ confirm: true, acknowledgeFindings?, acknowledgeChild?, acceptGitRisk? }`          | Confirmed transfer                     |
| POST   | `/api/v1/transfers/:id/export`      | `{}`                                                                                  | File paths, state, paste sentence      |
| GET    | `/api/v1/transfers/:id/receipts`    |                                                                                       | Receipts                               |
| POST   | `/api/v1/recovery`                  | `{}`                                                                                  | Reconciliation report                  |
| POST   | `/api/v1/client-reads`              | `{ packetId, destinationClientId, confirm, acknowledgeFindings?, acknowledgeChild? }` | Packet read grant. No file is written. |
| GET    | `/api/v1/projects/:id/reply-drafts` |                                                                                       | Reply drafts                           |
| POST   | `/api/v1/reply-drafts/:id/approve`  | `{ acknowledgeFindings? }`                                                            | Child packet, not granted to a client  |
| POST   | `/api/v1/reply-drafts/:id/reject`   | `{}`                                                                                  | Rejected draft                         |

## MCP credentials

| Method | Path                             | Body                              | Result                                |
| ------ | -------------------------------- | --------------------------------- | ------------------------------------- |
| GET    | `/api/v1/mcp-clients`            |                                   | Credentials, without tokens           |
| POST   | `/api/v1/mcp-clients`            | `{ clientId, label, projectIds }` | Credential plus the token, shown once |
| POST   | `/api/v1/mcp-clients/:id/revoke` | `{}`                              | Revoked credential                    |

## Memory, conversations, and bindings

| Method | Path                                  | Body                                                                                                              | Result                     |
| ------ | ------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | -------------------------- |
| GET    | `/api/v1/projects/:id/memory`         | Query: `clientId?`, `q?`, `limit?`, `status?` (`approved` or `draft`; default `approved`)                         | Memory records             |
| POST   | `/api/v1/memory/messages`             | `{ projectId, clientId, role, text, captureMethod: clipboard or manual, confirm, sourceModel?, conversationId? }` | Memory record              |
| POST   | `/api/v1/memory/messages/:id/approve` | `{}`                                                                                                              | Approved record            |
| POST   | `/api/v1/memory/messages/:id/pin`     | `{ pinned }`                                                                                                      | Record                     |
| POST   | `/api/v1/memory/messages/:id/delete`  | `{ confirm: true }`                                                                                               | Deleted record             |
| POST   | `/api/v1/projects/:id/context-preview` | `{ query?, evidenceIds? }`                                                                                       | Layered context preview    |
| GET    | `/api/v1/projects/:id/capture-policy` |                                                                                                                   | `{ policy }`               |
| POST   | `/api/v1/projects/:id/capture-policy` | `{ policy }` (`manual` or `automatic_draft`)                                                                      | `{ policy }`               |
| POST   | `/api/v1/projects/:id/recall`         | `{ query? }`                                                                                                      | Compact recall package     |
| POST   | `/api/v1/projects/:id/remember`       | `{ clientId, role, text, sourceModel? }`                                                                          | Memory draft               |
| POST   | `/api/v1/projects/:id/transfer-preview` | `{ query? }`                                                                                                    | Compact transfer package   |
| POST   | `/api/v1/memory/files`                | `{ projectId, name, text, confirm, conversationId? }`                                                             | Project file               |
| GET    | `/api/v1/projects/:id/conversations`  |                                                                                                                   | Conversations              |
| POST   | `/api/v1/conversations`               | `{ projectId, clientId, title, externalRef?, workspaceId? }`                                                      | Conversation               |
| GET    | `/api/v1/projects/:id/workspaces`     |                                                                                                                   | Workspaces                 |
| POST   | `/api/v1/workspaces`                  | `{ projectId, clientId, externalRef, title, replace? }`                                                           | Workspace                  |
| GET    | `/api/v1/projects/:id/bindings`       |                                                                                                                   | Bindings                   |
| POST   | `/api/v1/bindings`                    | `{ projectId, clientId, label, externalRef?, workspaceRef?, conversationId? }`                                    | Binding (`unverified`)     |
| POST   | `/api/v1/bindings/:id/update`         | `{ label?, externalRef?, workspaceRef? }`                                                                         | Binding                    |
| POST   | `/api/v1/bindings/:id/confirm`        | `{}`                                                                                                              | Binding (`user_confirmed`) |
| POST   | `/api/v1/bindings/:id/stale`          | `{}`                                                                                                              | Binding marked stale       |
| POST   | `/api/v1/bindings/:id/remove`         | `{}`                                                                                                              | Removed binding            |

## Context sessions

| Method | Path                                           | Body                                                                                                                                                         | Result             |
| ------ | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------ |
| GET    | `/api/v1/projects/:id/context-sessions`        |                                                                                                                                                              | Sessions           |
| POST   | `/api/v1/context-sessions`                     | `{ projectId, ttlSeconds? }`                                                                                                                                 | `project_selected` |
| GET    | `/api/v1/context-sessions/:id`                 |                                                                                                                                                              | Session, including whether retrieval was recorded |
| POST   | `/api/v1/context-sessions/:id/client`          | `{ clientId, targetModel? }`                                                                                                                                 | `client_selected`  |
| POST   | `/api/v1/context-sessions/:id/review`          | `{ mode, messageIds?, fileIds?, recentCount?, sourceClientId?, since?, byteLimit?, acknowledgeFindings?, conversationId?, workspaceId?, captureClipboard? }` | `context_reviewed` |
| GET    | `/api/v1/context-sessions/:id/preview`         |                                                                                                                                                              | Delivery text      |
| POST   | `/api/v1/context-sessions/:id/activate`        | `{ confirm: true }`                                                                                                                                          | `active`           |
| POST   | `/api/v1/context-sessions/:id/delivery`        | `{ mechanism: "clipboard", destinationClientId }`                                                                                                            | Delivery event     |
| POST   | `/api/v1/context-sessions/:id/binding`         | `{ bindingId }`                                                                                                                                              | Session            |
| POST   | `/api/v1/context-sessions/:id/capture`         | `{ enabled }`                                                                                                                                                | Session            |
| POST   | `/api/v1/context-sessions/:id/capture-message` | `{ bindingId, role, text, complete, sourceModel? }`                                                                                                          | Draft record       |
| POST   | `/api/v1/context-sessions/:id/close`           | `{}`                                                                                                                                                         | `closed`           |
| POST   | `/api/v1/context-sessions/:id/revoke`          | `{}`                                                                                                                                                         | `revoked`          |
| GET    | `/api/v1/context-sessions/:id/events`          |                                                                                                                                                              | Session events     |

Behavior is described in the [memory system](memory-system.md).

## Native handoffs

A handoff is selected text saved for one project and one destination. Saving it does not start an application. ContextBridge never records `submitted`. Each handoff has a task id, optional conversation and binding ids, a result status of `none`, `draft`, or `approved`, and a lifecycle of `created`, `delivered`, `awaiting_execution`, `result_captured`, `result_returned`, `completed`, `failed`, or `cancelled`. Lifecycle moves only when the corresponding evidence is recorded. Copied is not delivered. A result draft is not approved project memory.

| Method | Path                                         | Body                                                                 | Result                                      |
| ------ | -------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------- |
| POST   | `/api/v1/handoffs`                           | `{ projectId, sourceClient, destinationClient, text, confirm: true, conversationId?, bindingId? }` | Handoff (`saved`)                           |
| GET    | `/api/v1/projects/:id/handoffs`              |                                                                      | Handoffs for that project                   |
| GET    | `/api/v1/handoffs/:id`                       |                                                                      | Handoff                                     |
| POST   | `/api/v1/handoffs/:id/delivery`              | `{ status, mechanism }`                                              | Delivery update. `submitted` is refused.    |
| POST   | `/api/v1/handoffs/:id/conversation`          | `{ conversationCheck, conversationId? }`                             | `thread_id` or `content_fallback`           |
| POST   | `/api/v1/handoffs/:id/result`                | `{ text, confirm: true }`                                            | Stores a draft execution report             |
| POST   | `/api/v1/handoffs/:id/result/delivery`       | `{ status, mechanism }`                                              | Result delivery. Inserted completes the task. |
| POST   | `/api/v1/handoffs/:id/fail`                  | `{ detail }`                                                         | Marks the task failed                       |
| POST   | `/api/v1/handoffs/:id/cancel`                |                                                                      | Marks the task cancelled                    |
| POST   | `/api/v1/handoffs/:id/result/approve`        |                                                                      | Approves a draft task result.               |
| GET    | `/api/v1/handoffs/:id/receipts`              |                                                                      | Receipts                                    |

## Recovery

`POST /api/v1/recovery` and `contextbridge recover` walk the `operations` table.

- They finish receipts and the manifest when the exchange file already matches the stored hash.
- They never create a packet file that was not linked.
- A missing file stays `interrupted`.
- A bad hash stays `hash_mismatch`, and the file is not replaced.
- Repeating the call does not insert a duplicate receipt.

## MCP

`POST /mcp` is described in [MCP integration](mcp-integration.md). It does not accept the dashboard token. `GET /mcp` and `DELETE /mcp` return 405.

## Local ChatGPT import

Both routes require a local Core token (use Bearer authorization) and reject requests with an Origin header. They accept JSON and return HTTP 200 on success. Paths refer to the Core host. Use absolute paths for the selected inputs. No paths from export content are opened.

- POST `/api/v1/chatgpt/preview` accepts `projectId` and `paths` (one folder or a list of files). Returns `projectId`, optional `projectName`, `previewId` and `items` with string id, kind, label, messages (role and text) and finding categories. No records are written.
- POST `/api/v1/chatgpt/import` repeats those inputs with `previewId`, nonempty `itemIds`, `confirm: true` and optional `acknowledgeFindings: true`. Core recomputes the preview, checks project and selection, and saves drafts atomically. Returns `messageIds` including unchanged duplicates. See [input limits and privacy rules](../integrations/chatgpt.md#local-project-import).
