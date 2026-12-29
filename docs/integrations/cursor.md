# Cursor

Client id `cursor`, bundle `com.todesktop.230313mzl4w4u92`. Some builds localize the display name as Grok Build. It is the same application. The model Cursor uses, such as a Grok model, is not the client id.

Status: MCP connectivity and authorized memory retrieval were verified on 2026-12-18 and 2026-12-20. On 2026-12-21 the Cursor config was pointed at the installed runtime. On 2026-12-23 the project MCP config was still present, a local stdio probe could initialize and list tools, and Cursor itself was not running that proxy. The current agent catalog did not include ContextBridge tools. An earlier handshake is not current connectivity. See the [capability matrix](capability-matrix.md) and the [2026-12-23 results](../validation/integration-results.md).

## Setup

1. Start the Core from the macOS app, or with `node packages/core/dist/cli.js serve`. `contextbridge install-runtime` copies the built Core into the storage directory. Point the Cursor MCP entry at that installed CLI.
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

- **Memory.** Select the project and Cursor in ContextBridge, then continue working. The project skills and rules ask Cursor to retrieve authorized memory before answering a project question and to save a completed result as a draft. Those instructions do not submit a prompt. Automatic recall is agent-guided. It is not a guaranteed hook.
- **Packets.** Approve a packet for client `cursor`. Then ask the agent to call `get_inbox` and `get_packet`, and to return a reply with `save_reply_draft`. The walkthrough is in [`handoffs/cursor/README.md`](../../handoffs/cursor/README.md).
- **Tasks.** With an active Cursor session, `list_pending_handoffs` shows authorized tasks without text. `get_handoff` retrieves one task. `save_handoff_result` stores the execution result as a draft. These calls do not start Cursor or inference.

## Limits

- **Workspace association.** The person chooses an existing folder. ContextBridge stores that absolute path and can ask the Cursor command-line tool to open it. The Connect sheet shows the parent folder with the chosen folder, so a parent directory is not mistaken for the workspace. A ContextBridge project is not a Cursor workspace. Opening a folder is not proof that a particular Agent chat is showing.
- **No conversation link.** Cursor documents prompt, command, and rule deeplinks. None of them reopens an existing agent chat, and Cursor exposes no conversation id. ContextBridge cannot bind to a Cursor chat.
- **Prompt deeplink.** On 2026-12-21 `cursor://anysphere.cursor-deeplink/prompt` opened a confirmation dialog that showed the exact prompt. Create Chat was not pressed. That dialog is not insertion into the current Agent composer.
- **Agent composer.** When Cursor is frontmost, the Agent composer is a settable Accessibility text area with placeholder `Send follow-up`. A window walk often finds no text fields, so insertion uses the focused composer. On 2026-12-21 a trusted live check activated Cursor, preserved an unsent draft, inserted multiline and long messages, and independently verified the composer contents. Send was never pressed. ContextBridge can insert there only after Accessibility is granted.
- **Latest response.** Cursor splits a reply across short static texts. Reconstructing that reply is not exact. The last Copy message control inside the Chat transcript yields the latest completed Agent report. On 2026-12-21 a trusted live check recovered the exact 230-character report and restored the previous clipboard. Send was not pressed.
- **Status display.** MCP state becomes `connected` after the Core records an authenticated request. A handshake is not memory retrieval.

## Remove

Delete the `contextbridge` entry, or run `mcp-client revoke <credential-id>`.

## Using ChatGPT project material

[Local ChatGPT import](chatgpt.md#local-project-import) is implemented, not live-tested. Approve the desired drafts in Memory. Select those records for a Cursor session and review the delivery and privacy findings. Use MCP retrieval while authorized or copy approved text and paste it yourself. Cursor receives no native project or chat history import. Copy, insertion and submission are separate events. A file hash cannot establish retrieval.
