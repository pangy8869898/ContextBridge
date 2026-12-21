# Live integration tests

> **Archived 2026-12-18.** Superseded by [integration results](../validation/integration-results.md). Kept for history. Process ids, credential and record ids, hashes, and home-directory paths are replaced with placeholders. Paths such as `docs/mcp.md` refer to files that were merged during the documentation consolidation.

Automated tests, an adapter process, and calls made by ChatGPT or Cursor are different things. Only the last kind is a client invocation.

## Automated suite, 2026-12-18

`pnpm test` exited 0. Privacy 15, protocol 18, browser experiment 15, core 24, root no-model 2. Total 74. The browser experiment uses fixtures.

## Application identity

`mdfind` resolves `com.todesktop.230313mzl4w4u92` to `/Applications/Cursor.app`. The running executable is `Contents/MacOS/Cursor`, pid <pid>. `NSRunningApplication.localizedName` is Grok Build because `en.lproj/InfoPlist.strings` sets `CFBundleDisplayName` and `CFBundleName` to that string. `product.json` keeps `nameShort` and `applicationName` as Cursor and sets `nameDisplay` and `darwinAppBundleName` to Grok Build. Grok Bot, bundle `com.anysphere.sand`, was a second running app.

## Accessibility, 2026-12-18

`.tmp/cb-ax-diag` printed `trusted false` and `prompt false` on the rerun. It listed ChatGPT Classic and Cursor with bundle paths and executables, then stopped. No windows, roles, values, or selected text were read. `--prompt` had already been used earlier the same day and trust stayed false. No second prompt was raised. No input field was modified.

## Cursor MCP

Core health on `127.0.0.1:47321` returned `status: ok`. The listener was pid <pid>. Project `.cursor/mcp.json` is stdio, command `/opt/homebrew/bin/node`, argument the built `cli.js` plus `mcp-stdio`, and `envFile` pointing at `~/.contextbridge/config/cursor-mcp.env` (mode 0600). The file's keys are present. Their values were not printed. The config was not rewritten.

`mcp-process` pid <pid> had no `mcp-stdio` child. Window 5, the window whose agent host recorded this repository, logged `project-0-ContextBridge-contextbridge` as `none → disconnected` at 10:11 and never logged `createClient` for it. `mcpService.knownServerIds` contains that one identifier. The 10:55 tool lease listed 13 clients and did not include ContextBridge. This agent session's tool list does not include `get_inbox`, `get_packet`, or `save_reply_draft`.

A forum report from 2026-11-27 says the Agents Window ignores `envFile` and then the stdio process exits. That would leave a child process and an error. This window did not spawn the child, so that report is not the failure observed here.

## Marker packet

Created in the existing project `<id>`:

- Packet `<id>`
- SHA-256 `<sha256>`
- Source client `cursor`, ref `phase4a-marker-blue-folder-18`
- Privacy scan findings: 0
- Read grant `<id>`, destination `cursor`, state `confirmed`

The user message is: “ContextBridge phase 4A marker blue-folder-18. This sentence is a test packet for the Cursor client id. It is not a captured conversation.” Cursor has not called `get_inbox` or `get_packet` on it. `save_reply_draft` was not called.

## Earlier adapter probe

Before this grant, a process started from the repository sent `initialize` and `get_inbox` through `mcp-stdio`. Six tools came back and the inbox count was 0. That process was not Cursor.

## Clipboard workflow on the running Core, 2026-12-18

After `pnpm run build`, the existing launchd Core was restarted so it loaded migration 4. Health stayed `ok`. `contextbridge init` reported migration 4. Diagnostics reported Cursor MCP `disconnected` and `handshakeObserved: false`.

The loopback API, which is what the Mac app calls, then did this with harmless text:

1. Created project Clipboard demo A, `<id>`.
2. Created project Clipboard demo B, `<id>`.
3. Stored a ChatGPT user message and assistant message in one conversation under A.
4. Stored a different ChatGPT message under B: “Project B marker: red notebook.”
5. Selected A, target `cursor`, manual mode, and the two A messages.
6. The delivery was 105 bytes, had zero scanner findings, contained both A sentences, and did not contain the B marker.
7. Activated the session.
8. Stored a Cursor assistant sentence under A.
9. Opened a second session targeted at `chatgpt` whose delivery was exactly `Cursor output: the folder stays in SQLite.`
10. Closed both sessions. A later preview of the first session returned HTTP 409 `INVALID_STATE`.

Steps 1–10 were API calls standing in for the button presses. Copying that delivery into Cursor and pressing Send were not done. The Cursor MCP credential was not given these two projects, so this run did not call `get_project_context`. The automated test covers that refusal, expiry, and the other client.

`.tmp/ContextBridge.app` launched as pid <pid>, bundle `dev.contextbridge.macos`. A screenshot was not taken. Screen Recording for this session is off, and System Events could not read the window.

## Connectivity recheck, 2026-12-18

After migration 5, health on `127.0.0.1:47321` was `ok` and `contextbridge init` reported migration 5. `pnpm test` then passed 81 tests: privacy 15, protocol 18, browser experiment 15, core 31, root 2. The earlier run in this same session, before the order assertion was aligned with `captured_at DESC, id ASC`, had one failing memory assertion and 77 other passes.

`.tmp/cb-ax-diag` again printed `trusted false` and `prompt false`. It named ChatGPT Classic and Cursor and did not read a tree. `--prompt` was not passed.

`workbench.mcp.oauth.log` for window 5 still has one ContextBridge line, `none → disconnected` at 10:11. There is no `createClient` line and no ContextBridge MCP log file. This session's tool list does not include `get_active_session`, `get_project_context`, or `search_project_memory`. The project MCP config was not rewritten.

`.tmp/ContextBridge.app` was rebuilt, ad-hoc signed as `dev.contextbridge.macos`, and launched as pid <pid>. Screen Recording for this session is off, so the window was not seen and no control was clicked. That is not a UI pass.

## Named conversation test, 2026-12-18

Project `test 1` is in the local store and has no binding. `open codex://threads/new` was issued once. The command exited 0, and `/Applications/ChatGPT.app` (`com.openai.codex`) was running. The window was not visible to this session, so a chat titled `test 1` was not confirmed. Cursor was not given a prompt link, because that link does not create a named agent chat.

## Claude Desktop, 2026-12-18

The installed app is Claude Desktop `19.9903.1`, bundle `com.anthropic.claudefordesktop`.

On 2026-12-18 the approved config edit added `mcpServers.contextbridge` to `claude_desktop_config.json`. The previous bytes were copied to `claude_desktop_config.json.bak-contextbridge-20261218T200205Z`. `coworkUserFilesPath` and `preferences` stayed. The token was not written into the JSON. After Claude quit and relaunched, process <pid> was `/opt/homebrew/bin/node` running `mcp-stdio` with the Claude Desktop token file, started by Claude’s helper. `~/Library/Logs/Claude/mcp.log` recorded, for server `contextbridge`: `initialize`, a server result, `notifications/initialized`, `tools/list`, and a server result. At 20:25:52, 20:25:59, and 20:26:02 UTC the same log recorded three `tools/call` requests and three server results. The log does not name the tools. The replies shown in Claude match `get_active_session` with an empty session list, and `SESSION_MISSING` for a session id of the literal text `test 1`. No session was activated. Project `test 1` has no approved memory record, so activation cannot select one.

`open claude://claude.ai/new` was issued with no `q` parameter. The window title stayed `Claude`. The File menu has New Chat and no Rename or Copy Link item. The window showed the empty new-chat composer. No conversation id was visible, so none was stored. No chat titled `test 1` was found. Reopen was not attempted.

## Not done

`get_inbox`, `get_packet`, and `save_reply_draft` from the running Cursor agent. Any Accessibility role count. Insertion of a marker. A ChatGPT tool call. The ChatGPT-to-Cursor round trip.
