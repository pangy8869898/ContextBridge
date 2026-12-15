# Local HTTP API

`contextbridge serve` listens on `127.0.0.1` only and serves this API and the dashboard from the same process. The default port is `47321`. The CLI and the API call the same store methods.

Base path: `/api/v1/`

## Authorization

`config/auth-token` is created on first use, mode `0600`, 32 random bytes as hex. The process does not print it.

| Caller                        | How it authenticates                                                                                                                                                                                     |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dashboard                     | `HttpOnly` `SameSite=Strict` cookie `contextbridge_session`, set when `http://127.0.0.1:<port>/` is loaded. The HTML does not contain the token.                                                         |
| curl or another local program | `Authorization: Bearer <token>` or `X-ContextBridge-Token`. No `Origin`, or `Origin: http://127.0.0.1:<port>`.                                                                                           |
| A paired extension            | `Origin: chrome-extension://<id>` and the bearer token. The id is registered with `contextbridge pair-extension <id>`. The token stays in the extension's own storage. It is not injected into the page. |

`GET /api/v1/health` and the dashboard files do not require the token. Every other `/api/v1/` route does.

`Host` must be `127.0.0.1:<port>` or `localhost:<port>`. A foreign `Origin`, including `null` and `https://…`, is rejected even when the bearer token is present. `Access-Control-Allow-Origin` is the dashboard origin, or a paired `chrome-extension://` origin. It is never `*`.

Request bodies are limited to 8 MiB plus 64 KiB (`MAX_HTTP_BODY`). Attachment bytes are still capped at 32 MiB by the store when a packet names a project file. Logs are `method path status` only.

Errors are `{ "error": { "code": "…", "message": "…" } }` with no stack. Codes include `UNAUTHORIZED` (401), `ORIGIN` and `PATH_REFUSED` (403), `HOST` (400), `PAYLOAD_TOO_LARGE` (413), `PRIVACY_REVIEW_REQUIRED`, `CONFIRMATION_REQUIRED`, `STALE_PACKET`, `GITIGNORE_REQUIRED`, and `HASH_MISMATCH` (409), and `PROJECT_MISSING`, `PACKET_MISSING`, `TRANSFER_MISSING` (404).

## Routes

| Method | Path                                | Body                                                                                  | Result                                          |
| ------ | ----------------------------------- | ------------------------------------------------------------------------------------- | ----------------------------------------------- |
| GET    | `/api/v1/health`                    |                                                                                       | `{ status, protocol, bind }`                    |
| GET    | `/api/v1/status`                    |                                                                                       | Projects, recent transfers, operations, clients |
| GET    | `/api/v1/clients`                   |                                                                                       | Static client list                              |
| GET    | `/api/v1/projects`                  |                                                                                       | Projects                                        |
| POST   | `/api/v1/projects`                  | `{ name, rootPath? }`                                                                 | Project                                         |
| GET    | `/api/v1/projects/:id`              |                                                                                       | Project                                         |
| GET    | `/api/v1/projects/:id/history`      |                                                                                       | Packets, revisions, transfers, receipts         |
| POST   | `/api/v1/packets`                   | `{ projectId, sourceClient, sourceRef, title, messages: [{ role, text }] }`           | Packet                                          |
| GET    | `/api/v1/packets/:id`               |                                                                                       | Packet                                          |
| GET    | `/api/v1/packets/:id/markdown`      |                                                                                       | Deterministic Markdown                          |
| POST   | `/api/v1/packets/:id/scan`          | `{}`                                                                                  | Findings and the scanner limitation             |
| POST   | `/api/v1/packets/import`            | `{ projectId?, requireParent?, envelope }`                                            | Import result                                   |
| POST   | `/api/v1/packets/:id/export`        | `{ root, relativePath, acceptGitRisk? }`                                              | Manual file export                              |
| POST   | `/api/v1/transfers`                 | `{ packetId, destinationClientId, destinationRoot }`                                  | Prepared transfer                               |
| GET    | `/api/v1/transfers/:id`             |                                                                                       | Transfer                                        |
| POST   | `/api/v1/transfers/:id/confirm`     | `{ confirm: true, acknowledgeFindings?, acknowledgeChild?, acceptGitRisk? }`          | Confirmed transfer                              |
| POST   | `/api/v1/transfers/:id/export`      | `{}`                                                                                  | File paths, state, paste sentence               |
| GET    | `/api/v1/transfers/:id/receipts`    |                                                                                       | Receipts                                        |
| POST   | `/api/v1/recovery`                  | `{}`                                                                                  | Reconciliation report                           |
| POST   | `/api/v1/privacy/preview`           | `{ text }`                                                                            | Findings for unsaved text                       |
| POST   | `/api/v1/client-reads`              | `{ packetId, destinationClientId, confirm, acknowledgeFindings?, acknowledgeChild? }` | Read grant. No file is written.                 |
| GET    | `/api/v1/mcp-clients`               |                                                                                       | Credentials without tokens                      |
| POST   | `/api/v1/mcp-clients`               | `{ clientId, label, projectIds }`                                                     | Credential plus the token, once                 |
| POST   | `/api/v1/mcp-clients/:id/revoke`    | `{}`                                                                                  | Revoked credential                              |
| GET    | `/api/v1/projects/:id/reply-drafts` |                                                                                       | Drafts, including unapproved text               |
| POST   | `/api/v1/reply-drafts/:id/approve`  | `{ acknowledgeFindings? }`                                                            | Child packet. Not granted to a client.          |
| POST   | `/api/v1/reply-drafts/:id/reject`   | `{}`                                                                                  | Rejected draft                                  |

`confirm` must be JSON `true`. A finding blocks confirm until `acknowledgeFindings` is true. That is the same rule as `contextbridge transfer confirm --confirm --acknowledge-findings`.

A scan response includes the matched text so the person can review it. The server does not write that response to the log.

## Recovery

`POST /api/v1/recovery` and `contextbridge recover` walk the `operations` table. They finish receipts and the manifest when the exchange file already matches the stored hash. They do not create a packet file that was never linked. A missing file stays `interrupted`. A bad hash stays `hash_mismatch` and the file is not replaced. A second call does not insert the same receipt again.

`evaluateLoopbackRequest` in `http-policy.ts` is the earlier pure check. The listener is stricter about a foreign `Origin` and looser about a missing `Origin` when the bearer token matches, so curl can call the API.

## MCP

`POST /mcp` is documented in `docs/mcp.md`. It does not accept the dashboard token. `GET /mcp` and `DELETE /mcp` return 405. The new `/api/v1` routes above still use the dashboard token.
