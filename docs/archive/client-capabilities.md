# Client capabilities

> **Archived 2026-12-18.** Superseded by the [capability matrix](../integrations/capability-matrix.md). This snapshot predates the Cursor and Claude Desktop connections and the Accessibility grant. Kept for history. Process ids, credential and record ids, hashes, and home-directory paths are replaced with placeholders. Paths such as `docs/mcp.md` refer to files that were merged during the documentation consolidation.

Checked on this Mac on 2026-12-18. A cell is verified only when this session observed it. The Accessibility probe printed `trusted false` after the earlier `--prompt`, so no message text was read and no input was written.

## Identity

| Layer                | What was observed                                                                                                                                                                                                                                                                                                  |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Application          | `/Applications/Cursor.app`, version 3.34.23, bundle `com.todesktop.230313mzl4w4u92`, executable `Cursor`. English `InfoPlist.strings` and `product.json` `nameDisplay` say Grok Build. Finder, System Events, the base `CFBundleName`, and `product.json` `nameShort` say Cursor. Copyright line: Anysphere, 2026. |
| Separate application | `/Applications/Grok Bot.app`, bundle `com.anysphere.sand`, version 1.11.2, was also running. It is not Cursor.                                                                                                                                                                                                     |
| Model                | Cursor's agent-host log for this workspace records `modelName` `grok-4.7`. That string is not an application id and not an MCP client id.                                                                                                                                                                          |
| Workspace            | The same log records one workspace path, this repository. ContextBridge has no adapter that reads it.                                                                                                                                                                                                              |
| MCP client           | Credential `<id>`, client id `cursor`, project `<id>`. Not revoked.                                                                                                                                                                                                                                                |

ChatGPT Classic is `/Applications/ChatGPT (Classic).app`, bundle `com.openai.chat`, version 1.2026.184. `/Applications/ChatGPT.app` is a different bundle, `com.openai.codex`, and was not running.

The protocol id `grok` is a listed client with `read_packet_file: false`. It is not the Cursor application. The dashboard used to label client id `cursor` as “Cursor 里的 Grok”. The option value was still `cursor`. That label is now “Cursor”. A packet approved for `grok` stays invisible to the Cursor credential.

## Matrix

| Capability               | ChatGPT Classic                                                                                                                                                   | Cursor (`com.todesktop.230313mzl4w4u92`)                                                                                                                    |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Application detection    | Verified. Process <pid>, bundle path above.                                                                                                                       | Verified. Process <pid>, bundle path above. The localized name Grok Build is the same app.                                                                  |
| User input capture       | Unverified. Accessibility trust is false, so no roles or values were read. WebKit helper processes are running.                                                   | Unverified. Same trust result.                                                                                                                              |
| Assistant output capture | Unverified.                                                                                                                                                       | Unverified.                                                                                                                                                 |
| Selected-text capture    | Unverified. The probe does not read the pasteboard.                                                                                                               | Unverified.                                                                                                                                                 |
| Conversation discovery   | Unverified.                                                                                                                                                       | Unverified.                                                                                                                                                 |
| Conversation identity    | Unverified.                                                                                                                                                       | Unverified. An agent-host conversation id in Cursor's log is not a ContextBridge binding.                                                                   |
| Workspace identity       | Unverified. Classic was not asked for a workspace.                                                                                                                | Partially supported. Cursor's own log names this repository as the workspace. ContextBridge did not query it.                                               |
| Context insertion        | Unverified. No field was written. Send was not pressed.                                                                                                           | Unverified. Same.                                                                                                                                           |
| MCP retrieval            | Unverified. No ChatGPT tool call was observed. The website cannot open `127.0.0.1`.                                                                               | Partially supported. Config, Core, credential, and one approved packet exist. The running app's state is `disconnected`. This chat has no `get_inbox` tool. |
| Clipboard transfer       | Partially supported as a product path: the dashboard accepts pasted text and does not read the system clipboard. No paste from ChatGPT was taken in this session. | Same dashboard path. No paste from Cursor was taken in this session.                                                                                        |

Official Cursor MCP documentation fetched from `https://cursor.com/docs/context/mcp` on 2026-12-18 (page updated 2026-12-09) describes the Agents Window, requires `type: "stdio"` for a local command, and documents `envFile` for stdio only. The installed app's bundle id matches Cursor's stable channel id in Cursor's deployment docs.

## Named conversations, 2026-12-18

Project `test 1` exists (`<id>`). It has no conversation rows and no bindings. That database state is not a chat in either application.

ChatGPT.app, bundle `com.openai.codex`, documents `codex://threads/new` for a new local chat and `codex://threads/<thread-id>` to reopen one. The commands page also documents Rename chat (`Cmd+Option+R`) and Copy chat deep link (`Cmd+Option+L`). There is no title parameter. `open codex://threads/new` returned success once during this check, and ChatGPT.app was running. Screen Recording was off, so the new chat was not seen and its name was not checked. No thread id was copied, so none was stored. ChatGPT Classic’s `chatgpt://` scheme has no documented thread route.

Cursor’s documented deeplinks are prompt, command, and rule. The prompt link fills a composer and does not submit. Cursor staff have said there is no link that opens a new agent chat. No Cursor chat named `test 1` was created or observed. MCP being connected does not add one.

## Claude Desktop, 2026-12-18

`/Applications/Claude.app`, version `19.9903.1`, bundle `com.anthropic.claudefordesktop`, executable `Claude`. Signed by Developer ID Application: Anthropic PBC. The URL scheme in `Info.plist` is `claude`. This is the desktop application. It is not Claude Code (`claude-code`) and not an Anthropic model.

The app was not running during this check. `~/Library/Application Support/Claude/claude_desktop_config.json` exists, mode `0600`, and its top-level keys are `coworkUserFilesPath` and `preferences`. There is no `mcpServers` entry. ContextBridge did not write that file.

[Connect to local MCP servers](https://modelcontextprotocol.io/docs/develop/connect-local-servers) documents a local stdio server: `command` and `args` in that JSON file, then a full restart. [Open Claude Desktop with a link](https://support.claude.com/en/articles/14729294-open-claude-desktop-with-a-link) (June 30, 2026) documents `claude://claude.ai/new` and optional `q` to prefill a prompt without sending. It documents `claude://claude.ai/chat/{conversation-id}` to reopen a chat. The id is the UUID at the end of the chat URL. There is no title parameter. An invalid id opens recent chats. `claude://code/new` and `claude://cowork/new` are other surfaces and are not this adapter.

No Claude window was read. The Accessibility probe binary was not rebuilt, so it still does not include this bundle. No conversation id was stored. No ContextBridge tool call from Claude Desktop was observed.
