# Claude Desktop

Client id `claude-desktop`, bundle `com.anthropic.claudefordesktop`. This is the desktop chat application. It is not Claude Code (`claude-code`) and not a model name.

Status: MCP connectivity was restored on 2026-12-21 after Claude Desktop was quit and reopened. Claude then retrieved the approved Cursor marker, including source and approval status. Later the same day, Claude launched the installed runtime and completed `initialize` and `tools/list`. A stored chat link reopened the bound conversation. See the [capability matrix](capability-matrix.md) and the [2026-12-21 results](../validation/integration-results.md#2026-12-21-installed-runtime-work-and-conversation-reopen).

## Setup

1. Build and start the Core. `contextbridge install-runtime` copies the built Core into the storage directory. Point the Claude Desktop MCP entry at that installed CLI:

   ```bash
   pnpm install && pnpm run build
   node packages/core/dist/cli.js serve
   ```

2. Create a credential scoped to the projects Claude Desktop may read. The token is printed once:

   ```bash
   node packages/core/dist/cli.js mcp-client create \
     --client claude-desktop --label "Claude Desktop" --project <project-id>
   ```

3. Save the token in a file that only you can read. Do not put it in the JSON config:

   ```text
   ~/.contextbridge/config/claude-desktop-mcp.env   (mode 0600)
   CONTEXTBRIDGE_MCP_TOKEN=<token>
   ```

4. In Claude Desktop, open Settings → Developer → Edit Config. Add an entry under `mcpServers`, keep every existing key, and use absolute paths:

   ```json
   {
     "mcpServers": {
       "contextbridge": {
         "command": "<absolute path to node>",
         "args": [
           "<installed-runtime>/packages/core/dist/cli.js",
           "mcp-stdio",
           "--token-file",
           "<home>/.contextbridge/config/claude-desktop-mcp.env"
         ]
       }
     }
   }
   ```

5. Quit Claude Desktop completely and reopen it. Its MCP log should show `initialize` and `tools/list` for `contextbridge`.

The config format is Anthropic's local stdio server format, as documented in [Connect to local MCP servers](https://modelcontextprotocol.io/docs/develop/connect-local-servers). ContextBridge never edits this file on its own.

## Use

1. In ContextBridge, put approved memory in the project.
2. Create a context session with target Claude Desktop, review it, and activate it.
3. In Claude, submit a project question. MCP initialize instructions ask Claude to call `get_active_session`, then `get_project_context` or `search_project_memory` with that session id. Claude asks before each tool runs. Cursor skills, rules, and hooks do not apply to Claude Desktop.
4. To return work, ask Claude to call `save_interaction_draft`. The result is a draft, and you approve it in ContextBridge.
5. Close or revoke the session when you are done.

## Limits

- **New conversations.** `claude://claude.ai/new` opens a new chat, but it has no title parameter. ContextBridge never passes the `q` prefill.
- **Reopening.** Anthropic documents `claude://claude.ai/chat/<id>`. A binding stores a pasted chat UUID. On 2026-12-21, Open conversation brought Claude Desktop forward and the window title became the bound chat. The Mac app does not read that title, so Settings still labels reopen as not verified.
- **Logs.** Claude's MCP log does not name the tool in each call. Evidence is matched to Core `session_events`.
- **Status display.** The Mac app reports detection, configuration, process, handshake, tools, credential, project, session, and retrieval separately. A historical Claude log line is not a current handshake.
- **Restart.** Claude Desktop starts local MCP servers when the application launches. If the Core stops and later returns, Claude's MCP process can stay running without a new handshake. Quit Claude completely and reopen it.

## Remove

Delete the `contextbridge` entry and restart Claude, or run `mcp-client revoke <credential-id>`. Revocation alone is enough to stop access.
