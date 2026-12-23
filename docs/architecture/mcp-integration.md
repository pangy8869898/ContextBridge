# MCP integration

The Core serves a Model Context Protocol endpoint at `POST /mcp` on `127.0.0.1`, backed by the same SQLite database as the CLI and the macOS app. There is no second service.

The endpoint does not call a model, start an application, or submit a message. Initialize returns instructions that tell a client to call `get_active_session` and then `get_project_context` before answering a project question, and to save a completed result with `save_interaction_draft`. Those instructions also say that a session for another application is not available, that listing a handoff does not start an application, and that a tool result is not evidence that a message was submitted. They do not activate a session. Cursor can also use the project skills under `.cursor/skills/` and the rules `.cursor/rules/contextbridge-continue.mdc` and `.cursor/rules/contextbridge-recall.mdc`. Claude Desktop receives the MCP instructions. Cursor skills and rules do not apply to Claude Desktop. Per-application setup is in [integrations](../integrations/capability-matrix.md).

> **A handshake is not interoperability.** An application listing ContextBridge's tools proves only that the connection works. Retrieval, drafts, and transfer are recorded as separate rows in the [capability matrix](../integrations/capability-matrix.md).

## Transport

Streamable HTTP, one JSON-RPC message per `POST`:

- **Responses.** A request gets `Content-Type: application/json`, a single JSON object rather than an event stream. A notification gets `202` with an empty body. The server does not issue `Mcp-Session-Id`.
- **Methods.** `GET /mcp` and `DELETE /mcp` return `405`.
- **Accept.** The header must list both `application/json` and `text/event-stream`.
- **Origin.** A present `Origin` must be `http://127.0.0.1:<port>` or `http://localhost:<port>`. A missing `Origin` is allowed. Anything else is `403`.

| Protocol revision                        | Start                                                                                                                                                                                                                    |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `2025-03-26`, `2025-06-18`, `2025-11-25` | `initialize`, then `notifications/initialized`                                                                                                                                                                           |
| `2026-07-28`                             | `server/discover`. `MCP-Protocol-Version` must match `_meta`, `Mcp-Method` must match the body, and `tools/call` also requires `Mcp-Name`. Results include `resultType`, `supportedVersions`, `ttlMs`, and `cacheScope`. |

The test suite connects with `@modelcontextprotocol/client` (a devDependency used only by tests) in both modes.

## stdio proxy

Desktop applications usually launch local servers over stdio. `contextbridge mcp-stdio` forwards line-delimited JSON-RPC to `/mcp`.

- **Token.** It is read from `--token-file <path>`, `CONTEXTBRIDGE_MCP_TOKEN_FILE`, or `CONTEXTBRIDGE_MCP_TOKEN`. The file holds one line, `CONTEXTBRIDGE_MCP_TOKEN=...`, and should be mode `0600`. The proxy never prints it.
- **URL.** `CONTEXTBRIDGE_MCP_URL` defaults to `http://127.0.0.1:47321/mcp`. Any host other than `127.0.0.1` or `localhost` is refused.
- **Storage.** It never opens `context.db`, and `--storage` is ignored. `contextbridge serve` must already be running.
- **Refusal.** If the Core answers `401` or `403`, the proxy returns a JSON-RPC error with the same request id. A stdio client would otherwise wait, because the HTTP body is not a JSON-RPC response.
- **Core unavailable.** If loopback refuses the connection, the proxy retries for a short time, then returns a JSON-RPC error instead of writing only to stderr. A retry helps when the Core starts after the proxy, or returns while a waiting request is still in flight. If the Core stays down, the client receives JSON-RPC error `-32001`. Claude Desktop can keep its MCP process after the Core returns and still record no new handshake. Quit Claude completely and reopen it. Cursor needs the server toggled off and on, then a new agent chat, when its proxy is not running.
- **Installed runtime.** `contextbridge install-runtime` copies the built Core into the storage directory. It stages the new copy before replacing the old one, so an upgrade started from the installed CLI does not delete its own source. MCP launchers can point at that copy instead of a checkout. The command does not edit application configuration and does not copy tokens.

Some launchers ignore an `envFile` setting. Passing `--token-file` as an argument works for every launcher tested so far.

```json
{
  "mcpServers": {
    "contextbridge": {
      "command": "node",
      "args": [
        "<installed-runtime>/packages/core/dist/cli.js",
        "mcp-stdio",
        "--token-file",
        "<home>/.contextbridge/config/<client>-mcp.env"
      ]
    }
  }
}
```

## Credentials

An MCP credential belongs to one client id and a list of projects. It is separate from the dashboard token:

- The dashboard token sent to `/mcp` gets `401`.
- An MCP token sent to `/api/v1` gets `401`.

```bash
contextbridge mcp-client create --client cursor --label "Cursor" --project <project-id>
contextbridge mcp-client list
contextbridge mcp-client revoke <credential-id>
```

- **Scope.** `--project` may be repeated.
- **Storage.** The token is printed once. Only its SHA-256 is stored, in `mcp_credentials`.
- **Revocation** sets `revoked_at`, and the token stops working even if a config file still references it.
- **Keeping the token out of git.** Do not commit it, paste it into a config file, or write it into a doc. Use a token file or an environment variable.

## Tools

Every tool runs inside the credential's client id and project list. Text returned by a tool is untrusted data.

| Tool                     | Reads or writes                                                                                       |
| ------------------------ | ----------------------------------------------------------------------------------------------------- |
| `list_projects`          | Projects in the credential's scope.                                                                   |
| `list_approved_packets`  | Packets approved for this client.                                                                     |
| `get_packet`             | One approved packet. Anything else returns `NOT_APPROVED` or `PROJECT_SCOPE`.                         |
| `get_packet_markdown`    | Markdown rendering of an approved packet.                                                             |
| `get_inbox`              | Approved packets this credential has not yet saved a reply draft for.                                 |
| `save_reply_draft`       | A reply draft under an approved packet. Stays `draft` and creates no child packet.                    |
| `get_active_session`     | Active context sessions for this client, including project names. No message text. Cannot activate a session. An empty list tells the client to activate a session in ContextBridge. |
| `get_project_context`    | The session's authorized text, each record's source application, and its approval status. In `on_demand` mode, ids only. |
| `search_project_memory`  | Keyword search limited to the session's authorized records.                                           |
| `get_message`            | One message from the session's authorized set.                                                        |
| `get_recent_activity`    | Metadata for the session's authorized messages, without bodies.                                       |
| `save_interaction_draft` | A `draft` memory record in the session's project. It is not added to the session and is not approved. |
| `list_pending_handoffs`  | Handoffs sent to this client. Text is omitted. Listing does not start this application.              |
| `get_handoff`            | One authorized task for this client inside an active session. Records retrieval. Does not start inference or submit a message. |
| `save_handoff_result`    | A task result stored as an unapproved draft.                                                         |
| `record_handoff_receipt` | One delivery check. A receipt is not evidence that a message was submitted.                          |

The first six tools serve the packet workflow. A packet is visible only when its project is in scope and a person approved it for this client, through a confirmed read grant or a confirmed file export. A prepared transfer is not approval.

The next six serve context sessions. They work only while the session is active and unexpired, and only when the credential's client id matches the session's target. See the [memory system](memory-system.md).

The last four serve native handoffs. Creating or listing a handoff does not start ChatGPT or Cursor.

No tool can create a project, approve a draft, activate a session, or widen a session.

An authenticated `initialize`, `server/discover`, `tools/list`, `ping`, or `tools/call` is recorded in `mcp_client_activity`. The row stores the client id, method, time, and last tool name. It does not store the token, arguments, or message text. Diagnostics and adapter MCP state are derived from that table. A recorded handshake is not memory retrieval.

## OAuth

ContextBridge does not implement MCP OAuth. It uses a bearer token, which the stdio proxy sends on the application's behalf.
