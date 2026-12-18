# MCP and clipboard

The Core process serves a Model Context Protocol endpoint at `POST /mcp` on `127.0.0.1`. It uses the same SQLite database as the CLI and the dashboard. There is no second service and no second database.

The endpoint does not call a model, start Cursor, Claude Code, Codex, or Grok, or submit a message.

## What an automated client verified

`@modelcontextprotocol/client` 2.5.0 is a devDependency of `@contextbridge/core`, used only by tests. The server source does not import it.

On 2026-12-15 that client connected to this server in two modes:

- `versionNegotiation: { mode: 'auto' }` negotiated protocol `2026-07-28` through `server/discover`.
- The client’s default mode negotiated protocol `2025-11-25` through `initialize` and `notifications/initialized`.

That is not a live Cursor, Claude Code, or Codex session. Those applications were not started.

## Transports

Streamable HTTP is the transport to configure. The server accepts one JSON-RPC message per `POST`. A request gets `Content-Type: application/json`. A notification gets `202` and an empty body. `GET` and `DELETE` return `405`. The server does not mint `Mcp-Session-Id`.

`Accept` must list both `application/json` and `text/event-stream`. The response is a single JSON object, not an event stream.

Supported protocol revisions:

| Revision                                 | How a client starts                                                                                                                                                                                                      |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `2025-03-26`, `2025-06-18`, `2025-11-25` | `initialize`, then `notifications/initialized`                                                                                                                                                                           |
| `2026-07-28`                             | `server/discover`. Results include `resultType`, `supportedVersions`, `ttlMs`, and `cacheScope`. `MCP-Protocol-Version` must match `_meta`, and `Mcp-Method` must match the body. `tools/call` also requires `Mcp-Name`. |

A present `Origin` must be `http://127.0.0.1:<port>` or `http://localhost:<port>`. A missing `Origin` is allowed, which is what a local HTTP client sends. Any other origin is `403`.

`contextbridge mcp-stdio` is a line-delimited proxy for a client that only speaks stdio. It reads the token from `CONTEXTBRIDGE_MCP_TOKEN` and posts to `CONTEXTBRIDGE_MCP_URL` (default `http://127.0.0.1:47321/mcp`). It refuses any host other than `127.0.0.1` or `localhost`. It does not open `context.db`.

## Credentials

An MCP credential is not `config/auth-token` and not the dashboard cookie. Presenting the dashboard token to `/mcp` is `401`. Presenting an MCP token to `/api/v1` is `401`.

```bash
node packages/core/dist/cli.js --storage "$HOME/.contextbridge" mcp-client create \
  --client cursor --label "Cursor on this Mac" --project PROJECT_ID
node packages/core/dist/cli.js --storage "$HOME/.contextbridge" mcp-client list
node packages/core/dist/cli.js --storage "$HOME/.contextbridge" mcp-client revoke CREDENTIAL_ID
```

`--project` may be repeated. The command prints the bearer token once. The database stores SHA-256 of that token in `mcp_credentials` inside `context.db` (mode `0600`). Revocation sets `revoked_at`. A revoked token cannot call tools. The same OS user can read the database, which does not contain the token after the command’s output is gone.

Do not commit the token. Put it in an environment variable and refer to that variable from the client config.

## Tools

Tools run in the credential’s client and project scope. They are listed in this order: `list_projects`, `list_approved_packets`, `get_packet`, `get_packet_markdown`, `get_inbox`, `save_reply_draft`.

A packet is visible only when both are true:

- Its project is one of the credential’s projects.
- A person has approved that packet for that client. Approval is `client_read_approved` on a confirmed read grant, or an existing confirmed or verified file export to the same client. A prepared transfer is not approval.

`get_packet` on any other packet returns a tool error `NOT_APPROVED` or `PROJECT_SCOPE`. It does not return the packet. `save_reply_draft` stores text under an approved parent and leaves `status` at `draft`. It does not create a child packet and does not approve the reply for another client.

The dashboard approves a draft into a child packet after a privacy scan. The child is not granted to a destination. The person copies the text.

## Clipboard

The dashboard Clipboard view is a manual paste box. It does not call `clipboard.read` and it does not watch the system clipboard. Preview runs the same scanner as confirm and does not store the text. Create packet stores one user message with the textarea’s exact bytes, including newlines, Chinese text, and code fences. Approve sharing calls the same privacy and stale-child checks as transfer confirm, and it does not write an exchange file.

File export is unchanged. Claude Code can still receive `.contextbridge/outbox/claude-code/<packet-id>.json`.

## Client configuration

These examples are the shapes documented by each product. They were not loaded into a running Cursor, Claude Code, or Codex in this session. Replace the port if `serve` did not use `47321`.

### Cursor

Source: [Cursor MCP](https://cursor.com/docs/context/mcp), fetched 2026-12-15. Project config is `.cursor/mcp.json`. Global config is `~/.cursor/mcp.json`. A remote server uses `url` and `headers`. Values may use `${env:NAME}`. `envFile` works for a stdio server and does not work for a remote URL.

Do not edit `~/.cursor/mcp.json` from this repository. Copy `handoffs/cursor/mcp.json.example` into the demo project only when you open that folder yourself. On macOS, a Cursor app opened from the Dock does not see a shell variable, so an HTTP `Authorization` header of `${env:CONTEXTBRIDGE_CURSOR_TOKEN}` is empty. `docs/macos.md` uses stdio and `envFile` for that app.

```json
{
  "mcpServers": {
    "contextbridge": {
      "url": "http://127.0.0.1:47321/mcp",
      "headers": {
        "Authorization": "Bearer ${env:CONTEXTBRIDGE_CURSOR_TOKEN}"
      }
    }
  }
}
```

Connect: start `contextbridge serve`, export `CONTEXTBRIDGE_CURSOR_TOKEN` to the token from `mcp-client create`, open the demo folder, and enable the server in Cursor’s MCP settings. Cursor asks before a tool runs. A successful connection lists the six tools above.

Remove: delete the `contextbridge` entry, or run `mcp-client revoke` on the credential id. Revocation is enough even if the JSON file remains, because the token stops working.

ContextBridge does not implement MCP OAuth. The Cursor page also documents OAuth for servers that publish it. This server uses the bearer header shown above.

### Claude Code

Source: [Connect Claude Code to tools via MCP](https://code.claude.com/docs/en/mcp), fetched 2026-12-15. HTTP is the documented remote transport. `streamable-http` is an alias of `http` in `.mcp.json`. A URL without `type` is treated as stdio and skipped. Headers accept `Authorization: Bearer ${CONTEXTBRIDGE_CLAUDE_TOKEN}`.

```json
{
  "mcpServers": {
    "contextbridge": {
      "type": "http",
      "url": "http://127.0.0.1:47321/mcp",
      "headers": {
        "Authorization": "Bearer ${CONTEXTBRIDGE_CLAUDE_TOKEN}"
      }
    }
  }
}
```

Put that in the project `.mcp.json` only if the token stays in the environment. Claude Code’s local scope (`~/.claude.json`) keeps the entry off the repo. This repository does not run `claude mcp add`.

### Codex

Source: [Codex configuration reference](https://learn.chatgpt.com/docs/config-file/config-reference), fetched 2026-12-15. Streamable HTTP is `mcp_servers.<id>.url`. `bearer_token_env_var` sends `Authorization: Bearer` from that environment variable. Stdio is `command` and `args`.

```toml
[mcp_servers.contextbridge]
url = "http://127.0.0.1:47321/mcp"
bearer_token_env_var = "CONTEXTBRIDGE_CODEX_TOKEN"
```

User config is `~/.codex/config.toml`. A project `.codex/config.toml` loads only for a trusted project. The CLI does not write either file. The ChatGPT Mac app shares the user file with Codex and can start the stdio adapter; `docs/macos.md` is that local setup. chatgpt.com cannot open `127.0.0.1`.

### Stdio, if a client has no HTTP transport

```json
{
  "mcpServers": {
    "contextbridge": {
      "command": "node",
      "args": ["packages/core/dist/cli.js", "--storage", "/absolute/path/to/store", "mcp-stdio"],
      "env": {
        "CONTEXTBRIDGE_MCP_TOKEN": "${env:CONTEXTBRIDGE_CURSOR_TOKEN}",
        "CONTEXTBRIDGE_MCP_URL": "http://127.0.0.1:47321/mcp"
      }
    }
  }
}
```

`serve` must already be running. `--storage` on that command is ignored by `mcp-stdio`; the URL is what selects the Core. The token is the MCP credential, not `config/auth-token`. If the process cannot see `CONTEXTBRIDGE_MCP_TOKEN`, pass `--token-file` with a mode `0600` file whose line is `CONTEXTBRIDGE_MCP_TOKEN=...`, or set `CONTEXTBRIDGE_MCP_TOKEN_FILE` to that path. The adapter reads the file and does not print it. On 2026-12-18 the Agents Window started this command and did not apply `envFile`, so the token path has to be an argument.

## Round trip that still needs you

`handoffs/cursor/README.md` is the Grok → ContextBridge → Cursor → ContextBridge → Grok path. ContextBridge does not start either product. A file hash, a tool result, or a draft row does not mean Cursor read the packet or that Grok received the reply.
