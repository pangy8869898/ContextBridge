# Client capabilities

Checked on this Mac on 2026-12-18. A cell is verified only when this session observed it. The Accessibility probe printed `trusted false` after the earlier `--prompt`, so no message text was read and no input was written.

## Identity

| Layer | What was observed |
| --- | --- |
| Application | `/Applications/Cursor.app`, version 3.34.23, bundle `com.todesktop.230313mzl4w4u92`, executable `Cursor`. English `InfoPlist.strings` and `product.json` `nameDisplay` say Grok Build. Finder, System Events, the base `CFBundleName`, and `product.json` `nameShort` say Cursor. Copyright line: Anysphere, 2026. |
| Separate application | `/Applications/Grok Bot.app`, bundle `com.anysphere.sand`, version 1.11.2, was also running. It is not Cursor. |
| Model | Cursor's agent-host log for this workspace records `modelName` `grok-4.7`. That string is not an application id and not an MCP client id. |
| Workspace | The same log records one workspace path, this repository. ContextBridge has no adapter that reads it. |
| MCP client | Credential `f4291d1e-a4c7-4965-abd0-6940d57fc301`, client id `cursor`, project `79fa7b9c-6b1b-42f3-a7f7-1cbf980360d0`. Not revoked. |

ChatGPT Classic is `/Applications/ChatGPT (Classic).app`, bundle `com.openai.chat`, version 1.2026.184. `/Applications/ChatGPT.app` is a different bundle, `com.openai.codex`, and was not running.

The protocol id `grok` is a listed client with `read_packet_file: false`. It is not the Cursor application. The dashboard used to label client id `cursor` as “Cursor 里的 Grok”. The option value was still `cursor`. That label is now “Cursor”. A packet approved for `grok` stays invisible to the Cursor credential.

## Matrix

| Capability | ChatGPT Classic | Cursor (`com.todesktop.230313mzl4w4u92`) |
| --- | --- | --- |
| Application detection | Verified. Process 669, bundle path above. | Verified. Process 61813, bundle path above. The localized name Grok Build is the same app. |
| User input capture | Unverified. Accessibility trust is false, so no roles or values were read. WebKit helper processes are running. | Unverified. Same trust result. |
| Assistant output capture | Unverified. | Unverified. |
| Selected-text capture | Unverified. The probe does not read the pasteboard. | Unverified. |
| Conversation discovery | Unverified. | Unverified. |
| Conversation identity | Unverified. | Unverified. An agent-host conversation id in Cursor's log is not a ContextBridge binding. |
| Workspace identity | Unverified. Classic was not asked for a workspace. | Partially supported. Cursor's own log names this repository as the workspace. ContextBridge did not query it. |
| Context insertion | Unverified. No field was written. Send was not pressed. | Unverified. Same. |
| MCP retrieval | Unverified. No ChatGPT tool call was observed. The website cannot open `127.0.0.1`. | Partially supported. Config, Core, credential, and one approved packet exist. The running app's state is `disconnected`. This chat has no `get_inbox` tool. |
| Clipboard transfer | Partially supported as a product path: the dashboard accepts pasted text and does not read the system clipboard. No paste from ChatGPT was taken in this session. | Same dashboard path. No paste from Cursor was taken in this session. |

Official Cursor MCP documentation fetched from `https://cursor.com/docs/context/mcp` on 2026-12-18 (page updated 2026-12-09) describes the Agents Window, requires `type: "stdio"` for a local command, and documents `envFile` for stdio only. The installed app's bundle id matches Cursor's stable channel id in Cursor's deployment docs.

## Named conversations, 2026-12-18

Project `test 1` exists (`1bc41534-b9df-4426-8381-1595977ab550`). It has no conversation rows and no bindings. That database state is not a chat in either application.

ChatGPT.app, bundle `com.openai.codex`, documents `codex://threads/new` for a new local chat and `codex://threads/<thread-id>` to reopen one. The commands page also documents Rename chat (`Cmd+Option+R`) and Copy chat deep link (`Cmd+Option+L`). There is no title parameter. `open codex://threads/new` returned success once during this check, and ChatGPT.app was running. Screen Recording was off, so the new chat was not seen and its name was not checked. No thread id was copied, so none was stored. ChatGPT Classic’s `chatgpt://` scheme has no documented thread route.

Cursor’s documented deeplinks are prompt, command, and rule. The prompt link fills a composer and does not submit. Cursor staff have said there is no link that opens a new agent chat. No Cursor chat named `test 1` was created or observed. MCP being connected does not add one.
