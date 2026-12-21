# Cursor

Client id `cursor`, bundle `com.todesktop.230313mzl4w4u92`. Some builds localize the display name as Grok Build. It is the same application. The model Cursor uses, such as a Grok model, is not the client id.

Status: MCP connectivity and authorized memory retrieval are verified. See the [capability matrix](capability-matrix.md) and the [2026-12-20 results](../validation/integration-results.md#2026-12-20-claude-desktop-to-cursor).

## Setup

1. Start the Core: `node packages/core/dist/cli.js serve`. `contextbridge install-runtime` copies the built Core into the storage directory. Existing live configs may still point at a checkout until they are changed.
2. Create a credential that includes **every project Cursor should read from**:

   ```bash
   node packages/core/dist/cli.js mcp-client create \
     --client cursor --label "Cursor" --project <project-id>
   ```

   A credential cannot be widened later. To add a project, create a new credential and revoke the old one.

3. Store the token in a mode `0600` file, `CONTEXTBRIDGE_MCP_TOKEN=<token>`, for example `~/.contextbridge/config/cursor-mcp.env`.
4. Add a stdio server to the project's `.cursor/mcp.json` (keep it gitignored) or to the global config:

   ```json
   {
     "mcpServers": {
       "contextbridge": {
         "type": "stdio",
         "command": "<absolute path to node>",
         "args": [
           "<installed-runtime>/packages/core/dist/cli.js",
           "mcp-stdio",
           "--token-file",
           "<home>/.contextbridge/config/cursor-mcp.env"
         ]
       }
     }
   }
   ```

   Pass the token as `--token-file`. Cursor's Agents Window did not apply `envFile` when this was tested, and a Dock-launched Cursor does not see shell exports.

5. In Cursor's MCP settings, turn `contextbridge` off and back on, then open a **new** agent chat. Existing chats do not gain new tools.

A remote HTTP entry (`url` plus `headers`) is also documented by Cursor. It needs the token in a header that Cursor can expand, so stdio with `--token-file` is the recommended setup. `handoffs/cursor/mcp.json.example` shows the HTTP form.

## Use

- **Memory.** Create a context session with target Cursor and activate it. Then ask the agent to call `get_active_session`, followed by `get_project_context` or `search_project_memory`.
- **Packets.** Approve a packet for client `cursor`. Then ask the agent to call `get_inbox` and `get_packet`, and to return a reply with `save_reply_draft`. The walkthrough is in [`handoffs/cursor/README.md`](../../handoffs/cursor/README.md).

## Limits

- **No conversation link.** Cursor documents prompt, command, and rule deeplinks. None of them creates or reopens an agent chat, and Cursor exposes no conversation id. ContextBridge cannot bind to a Cursor chat.
- **Status display.** MCP state becomes `connected` after the Core records an authenticated request. A handshake is not memory retrieval.

## Remove

Delete the `contextbridge` entry, or run `mcp-client revoke <credential-id>`.
