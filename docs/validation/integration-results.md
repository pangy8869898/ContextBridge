# Integration results

This page records observed results with real applications, kept apart from automated tests. Each entry gives a date, what was observed, and what was not. Process ids, credential ids, session ids, hashes, and machine paths have been removed. The earlier step-by-step log is the archived [live integration log](../archive/live-integration-tests.md).

The summary of these results is the [capability matrix](../integrations/capability-matrix.md).

The Claude Desktop checks ran on 2026-12-18 against a build that registers client id `claude-desktop`. This branch now includes that client id. The results below are what was observed.

## Evidence rules

- An automated test, a process the repository started, and a call made by the real application are three different kinds of evidence. Only the third counts as a live result.
- A running process, a configured server, or a log line about a handshake shows connectivity. None of them shows that memory moved.
- Where an application's log does not name the tool, a call is matched to a Core `session_events` row recorded within milliseconds.
- A file hash shows the bytes on disk match. It does not show that an agent read the file.

## Automated suite

`pnpm test` passes. The count and breakdown are in [testing](../development/testing.md). The protocol tests use `@modelcontextprotocol/client` to negotiate both `2025-11-25` (`initialize`) and `2026-07-28` (`server/discover`) against the Core. Those are not live application results.

## 2026-12-18: application identity

- **Cursor.** The app is bundle `com.todesktop.230313mzl4w4u92`, executable `Cursor`. Its localized display name is Grok Build, but it is one application. Grok Bot (`com.anysphere.sand`) is a separate app.
- **ChatGPT.** ChatGPT Classic (`com.openai.chat`) and the newer ChatGPT app (`com.openai.codex`) are different bundles.
- **Claude Desktop.** The app is bundle `com.anthropic.claudefordesktop`, signed by Anthropic. It is not Claude Code.
- **Model.** Cursor's own log named a model string. That string is a model, not an application id or an MCP client id.

## 2026-12-18: clipboard workflow through the loopback API

The macOS app calls these same endpoints. API calls stood in for button presses, using harmless text:

1. Two projects were created. Messages were stored as approved memory in each.
2. A session targeted at `cursor` in manual mode selected two messages from project A. The 105-byte delivery had zero scanner findings, contained both A sentences, and did not contain project B's marker.
3. The session was activated. A second session targeted at `chatgpt` delivered exactly one stored Cursor sentence.
4. Both sessions were closed. A later preview returned HTTP 409 `INVALID_STATE`.

Not done: pasting into the real Cursor or ChatGPT window, and pressing Send.

## 2026-12-18: Cursor MCP connectivity

1. **First attempt.** A project-level stdio config pointed at the token through `envFile`. Cursor's Agents Window started `node` without applying `envFile`, so the proxy had no token and exited.
2. **Fix.** `mcp-stdio` gained `--token-file`. The config was changed to pass the token file path as an argument. The token stayed in its mode `0600` file and never appeared in the JSON or the logs.
3. **Result.** After the server was toggled off and on in Cursor:
   - Cursor ran `cli.js mcp-stdio --token-file`.
   - A new agent chat listed the ContextBridge tools, including `get_active_session`, `get_project_context`, `search_project_memory`, `get_inbox`, and `save_reply_draft`.
   - A call to `get_active_session` from Cursor returned an empty session list.

Not done: `get_project_context` or `search_project_memory` returning text to Cursor. The only active Cursor credential is scoped to a different project from the one holding the Cursor session.

## 2026-12-18: Claude Desktop MCP

1. **Configuration.** With the person's approval, `mcpServers.contextbridge` was added to Claude Desktop's config file. The existing keys were kept, and the previous bytes were backed up. The token was passed as `--token-file` and not written into the JSON.
2. **Handshake.** After a full restart, Claude's helper started `node … mcp-stdio`. Claude's MCP log recorded `initialize`, `notifications/initialized`, `tools/list`, and server results.
3. **First calls, 20:25 UTC.** There were three `tools/call` requests. The replies shown in Claude matched `get_active_session` with no sessions, and `SESSION_MISSING` for an invalid id. No session was active yet.
4. **Retrieval, 20:37 UTC.** The person stored and approved a test sentence in a test project, then activated a Claude Desktop session. Claude's log does not name tools, so each call is matched to the Core event recorded within milliseconds:

   | Claude MCP log        | Core `session_events`                           |
   | --------------------- | ----------------------------------------------- |
   | `tools/call` 20:37:17 | none, which is how `get_active_session` behaves |
   | `tools/call` 20:37:19 | `context_retrieved` (`get_project_context`)     |
   | `tools/call` 20:37:20 | `context_searched` (`search_project_memory`)    |
   | `tools/call` 20:37:55 | `draft_saved` (`save_interaction_draft`)        |

5. **Draft.** The draft was an `assistant` record, `capture_method = mcp_draft`, source `claude-desktop`. Its text said that both retrieval tools returned the project test sentence.
6. **Approval.** The draft was approved through the loopback API. Only `authorization_status` changed. The text, source, and content hash were unchanged, and no project's message count changed.
7. **Revocation.** The Claude Desktop session was revoked. Claude made no later tool call, so a live refusal was not observed. Refusal after revocation is covered by automated tests.
8. **Cursor session.** A new session for client `cursor` on the same project was activated. It contains only the approved Claude record. Nothing was sent to either application.

Not done:

- The Cursor retrieval leg, blocked by the credential scope described above.
- A live refusal after revocation.

## 2026-12-18: conversation creation and binding

- **ChatGPT.app.** `open codex://threads/new` exited 0 while ChatGPT.app was running. The app documents Rename (`Cmd+Option+R`) and Copy chat deep link (`Cmd+Option+L`), but no title parameter. The new chat was not visually confirmed, and no thread id was stored.
- **ChatGPT Classic.** Its `chatgpt://` scheme has no documented thread route.
- **Claude Desktop.** `open claude://claude.ai/new` without `q` opened an empty composer, and the window title stayed `Claude`. The File menu has New Chat, and neither Rename nor Copy Link. No conversation id was visible, so none was stored.
- **Cursor.** The documented deeplinks are prompt, command, and rule. A prompt link fills the composer without submitting, and no link creates an agent chat.

Result: no conversation with a chosen name was created or confirmed in any application. Reopening was not attempted.

## 2026-12-18: Accessibility

- **Earlier probe.** `apps/macos-accessibility-diagnostic` printed `trusted false`, so it read nothing.
- **After trust was granted.** Menus and window titles became readable:
  - ChatGPT.app: File → New Chat, New Temporary Chat, New Project…
  - ChatGPT Classic: a Chats menu of existing titles.
  - Cursor: New Agent, with the window title only.
- **Limits.** No menu listed Rename or Copy chat deep link for agent chats. No chat body text was read, no field was written, and Send was never pressed.

## 2026-12-18: macOS app

`.tmp/ContextBridge.app` was built, ad-hoc signed as `dev.contextbridge.macos`, and launched against the running Core. Screen Recording was off for the agent session, so the window was not captured and controls were not clicked by automation. No screenshot exists.

## 2026-12-20: macOS window capture

The app was rebuilt from the current source and launched. The process started. No window was available to Accessibility or Screen Recording, so no screenshot was taken. The Core was not listening on `127.0.0.1:47321` during that attempt.

## 2026-12-20: Claude Desktop to Cursor

The transfer project already held an approved Claude Desktop record from 2026-12-18. The Cursor credential in use that day was scoped to a different project. A new Cursor credential was created for the transfer project only. The previous Cursor credential, the ChatGPT credential, and the Claude Desktop credential stayed active. The Cursor token file was updated and stayed mode `0600`. The running Cursor MCP process reads that file. After Cursor restarted the proxy, `list_projects` returned only the transfer project.

The earlier Cursor session had expired. Cursor's `get_project_context` on that session returned `SESSION_EXPIRED`. A new Cursor session was activated with only the approved Claude Desktop record.

Cursor then called:

| Tool | Result |
| --- | --- |
| `get_active_session` | One active session, project name included, no message text. The call did not activate a session. |
| `get_project_context` | The approved Claude Desktop text, unchanged. A `context_retrieved` event was recorded. |
| `search_project_memory` | The same record. A `context_searched` event was recorded. |
| `get_message` | The same text, source `claude-desktop`, role `assistant`. |

Cursor then called `save_interaction_draft` with a unique marker. Search and `get_message` did not return that draft. The loopback API approved it. The text stayed the same and the source stayed `cursor`. A Claude Desktop session was activated with only that approved record. Claude Desktop has not yet called `get_project_context` for it.

## 2026-12-20: live governance

These checks used Cursor's own MCP calls.

- **Cross-project.** The transfer credential received `PROJECT_SCOPE` for a session in another project. A credential scoped to a synthetic governance project saw only that project and received `PROJECT_SCOPE` for the transfer session.
- **Unapproved draft.** The Cursor draft was refused with `NOT_APPROVED` and did not appear in search.
- **Session revocation.** After the transfer session was revoked, `get_project_context` returned `SESSION_INACTIVE`, and `get_active_session` listed no session.
- **Session expiration.** A 60-second session returned the approved text while it was active. After `expires_at`, the same call returned `SESSION_EXPIRED`.
- **Credential revocation.** A dedicated governance credential retrieved a synthetic sentence. After that credential was revoked, the Core returned HTTP `401`. The stdio proxy at that moment forwarded the HTTP body, and Cursor's tool call timed out. The proxy now returns a JSON-RPC error for `401` and `403`. A second dedicated credential was revoked, and Cursor's next `list_projects` returned `An MCP client credential is required.` The transfer credential was then restored. The earlier Cursor credential and the Claude Desktop credential were not revoked.

## 2026-12-20: macOS Work pane

The app was rebuilt, ad-hoc signed, and launched. It started a Core from the bundle. The window opened on Work and showed the project list, Choose your AI, the authorization sentence, approved-memory status, and Continue. The selected project in that view had no approved memory. A later click to select the transfer project was refused because the Mac screen was locked.

## 2026-12-20: Accessibility signing

`security find-identity -p codesigning -v` reported no identities. The built app is ad-hoc signed, with no team identifier. That is why a rebuild can drop an Accessibility grant. The grant was not changed in this pass, and no window text was read.

## 2026-12-21: Claude Desktop MCP unavailable

Claude Desktop reported that no ContextBridge MCP tools were available. The observed state:

- The Core was healthy on loopback. The bundled Core and the repository CLI both answered.
- Claude Desktop was still the process started on 2026-12-18. No `mcp-stdio` process was running for `claude-desktop-mcp.env`.
- The Claude config still pointed at the repository CLI, Homebrew Node, and the existing token file. Those paths existed. The token file was mode `0600` and matched the active Claude Desktop credential, which is scoped only to the transfer project.
- Claude's MCP logs stop on 2026-12-18. The last entries show `initialize`, then `ECONNREFUSED` to the Core, then the server shutting down. The logs were not written again after that.
- A direct Core call and a stdio proxy call with the Claude token file both completed `initialize` and `tools/list`. Those probes are not Claude Desktop calls.
- The earlier Claude session holding the Cursor marker had expired.

The Mac app had been treating the 2026-12-18 log lines as a current handshake even while the MCP process was not running. That display is now separate from process state. The reverse transfer is not verified.

## 2026-12-21: Cursor to Claude Desktop

After Claude Desktop was quit and reopened, it started the existing stdio proxy. Claude called `get_project_context`. The Core recorded `context_retrieved` for the active Claude Desktop session. Claude reported this text:

`CB-XFER-20261220-CURSOR-7F3A: Cursor retrieved the approved Claude Desktop record and saved this unique reverse-transfer marker.`

That is the approved Cursor record. The tool result Claude received contained the text and role, and it did not contain `sourceClient` or `authorizationStatus`. Claude correctly did not treat words inside the marker as those fields. The store attributes the record to `cursor` and marks it `approved`; that attribution was not in the payload Claude saw.

A second Claude `get_project_context` call, after the Core began returning those fields, recorded another `context_retrieved` event. Claude reported the same marker, `sourceClient: cursor`, and `authorizationStatus: approved`, in project `test 1`. That matches the stored record.

The Claude Desktop session used for that reverse transfer was closed on 2026-12-21 after the result was recorded. Later retrieval on that session is refused. The approved records stay in the project.

## 2026-12-21: Work pane after the switching change

The rebuilt app opened on Work. Selecting project `test 1` showed the selected application, the Cursor conversation limit, three approved records already selected, that the previous session had ended, and that no session was active. Settings still held Core recovery, Accessibility status, and per-application diagnostics. Chats listed ChatGPT, Cursor, and Claude Desktop without those diagnostic lines. No conversation link was stored, so reopen was not attempted. Continue was not pressed, so no new session was activated.

The Core process that answered during this check was the one started before the rebuild. Cursor and Claude Desktop MCP processes stayed running.

## 2026-12-21: installed runtime, Work, and conversation reopen

These checks ran after the person approved changing only the existing ContextBridge MCP entries in Cursor and Claude Desktop. Unrelated settings, credentials, and token files were left in place. The token files stayed mode `0600`. The previous configs were backed up, with a rollback note that restores those files and does not revoke credentials. The development checkout was not deleted.

- **Installed runtime.** Cursor and Claude Desktop now launch the Core copied into the storage directory. The installed copy contained no checkout path and no symlink. A second `install-runtime` from that copy left the CLI in place.
- **Standalone check.** An isolated storage directory, started from the installed CLI with the working directory outside the checkout, answered health, served the dashboard, migrated to schema 6, kept a project across a Core restart, and completed MCP `initialize` and `tools/list` with twelve tools. That probe is not a live application call.
- **Claude Desktop connectivity.** After Claude Desktop was quit and reopened, it started the installed-runtime proxy. Claude's MCP log recorded `initialize`, `notifications/initialized`, and `tools/list`. No prompt was submitted, so this handshake is not retrieval of the new session.
- **Cursor connectivity.** The Cursor project config points at the installed runtime and still uses the existing token file. After that file was rewritten, Cursor did not start the proxy again. Settings then showed MCP configured, process not running, and a handshake recorded earlier. Live Cursor connectivity on the installed runtime was not observed. The required action is to turn the ContextBridge server off and on in Cursor, then open a new agent chat.
- **Work.** Before Continue, Work showed project `test 1` and no new session. Continue used the selected project, the selected application, and the three selected approved records. Cursor, Claude Desktop, and ChatGPT each came forward. Retrieval stayed unrecorded. Switching from Claude Desktop to Cursor and back reused the existing session for that application. No prompt was submitted.
- **Restart recovery.** Quitting ContextBridge stopped the Core it had started. Reopening the app restored project `test 1`, the last selected application, and the active session. Recheck Core then kept reporting that this app had started the Core.
- **Claude Desktop reopen.** A pasted Claude chat URL was stored as one binding. A second binding of the same chat was refused. After Claude Desktop had been quit and reopened, it showed the home screen. Open conversation then brought Claude forward, and the window title became the bound chat. The composer stayed empty. The Mac app still labels reopen as not verified, because it does not read the window title.
- **ChatGPT.** Continue opened ChatGPT. Copy placed the three approved records on the clipboard. The text was not inserted, and Send was not pressed. No ChatGPT thread link was provided, so ChatGPT reopen was not attempted. ChatGPT and Codex configuration were not edited.
- **Core restart and Claude Desktop.** Quitting ContextBridge made loopback health fail while Claude's MCP process stayed running. After the app started Core again, Claude's log recorded no new handshake. Quitting and reopening Claude then recorded `initialize` and `tools/list` again. A Core that stays down is a stdio JSON-RPC error in the automated tests. A Claude Desktop process that stays up after Core returns still needs a Claude restart before a new handshake is observed.
- **Accessibility.** Settings still reported `permission_required`. This Mac has no code-signing identity, and the rebuild is ad-hoc. No chat text was captured.

Not done in this pass: Cursor retrieval of the new session, Claude Desktop retrieval of the new session, ChatGPT conversation reopen, stale-binding detection after an application reports that a chat is gone, and authorized Accessibility capture.

## 2026-12-21: session isolation, ChatGPT copy, and Accessibility inspection

These checks ran against the rebuilt Work pane after migration 7. Continue was not pressed during the switching check. No prompt was submitted.

- **Switching.** Work stayed on project `test 1`. The picker moved from ChatGPT to Claude Desktop, to Cursor, back to ChatGPT, then to Claude Desktop and Cursor again. Each application showed its own authorization sentence. The other applications were listed as still having a separate active session. Retrieval stayed unrecorded. The store still held one active session each for Cursor, Claude Desktop, and ChatGPT, and none of those sessions had a `context_retrieved` event.
- **Session list.** The Session pane listed Cursor, Claude Desktop, and ChatGPT as active and authorized until the session ends. Older sessions stayed revoked, expired, or closed.
- **ChatGPT Continue.** Continue reused the ChatGPT session, opened ChatGPT, and copied the three approved records. The notice said the text was copied, not inserted, and that Send was not pressed. The ChatGPT composer still showed its placeholder. A new `delivery_copied` event was recorded. Retrieval was not recorded.
- **Claude Desktop connectivity.** Claude's installed-runtime proxy was still running. Its log showed `initialize` and `tools/list` after the 13:25 restart. No later tool call was recorded, so this handshake is not retrieval of the new session.
- **Cursor connectivity.** The Cursor project config still points at the installed runtime. No Cursor `mcp-stdio` process was running. A token-file `initialize` against the installed runtime succeeded for the Cursor, Claude Desktop, and ChatGPT credentials. Those probes are not live application calls.
- **Accessibility inspection.** ContextBridge still cannot be treated as trusted for capture. A Computer Use inspection of ChatGPT showed a settable composer and sidebar titles, and no conversation id. Sidebar titles were not used as identifiers and are not recorded here. A Computer Use inspection of Claude Desktop showed a window title and no conversation or message text. Computer Use cannot inspect Cursor. Automatic capture and insertion were refused because conversation identity could not be verified.
- **Restart.** The rebuilt app restored project `test 1`, Claude Desktop as the last selected application, the three approved records, and the three active sessions. Copy approved text was enabled without pressing Continue. Retrieval stayed unrecorded.
- **Credentials and rollback.** The existing Cursor, Claude Desktop, and ChatGPT credentials stayed active. Token files stayed mode `0600`. Application configs were not edited in this pass.

The Alpha workflow record is in [Alpha acceptance](alpha-acceptance.md).

## 2026-12-21: native responsiveness, disposable Alpha cycle, and conversation identity

These checks used synthetic text on disposable project `Alpha cycle 2026-12-21`. Existing user projects were not modified. No prompt was submitted. Token-file probes were not treated as application calls.

- **Accessibility hang.** During an earlier disposable pass, Computer Use screenshots succeeded while `computer_app_state` sometimes reported that ContextBridge did not answer Accessibility in time. `ContextModel` is main-actor. Host checks ran `/bin/ps` on that actor. The listing on this Mac is larger than a pipe buffer, so waiting without a concurrent reader can stall the UI. The old code usually finished, but it still blocked the window. The failure was in the application. The harness timeout made the stall visible. Process listing, Cursor and Claude config reads, and Claude log reads now run in `HostProbe` off the main actor, with a timeout. After that change, repeated Accessibility snapshots of the rebuilt app succeeded, including Recheck Core, Capture, Work approve, authorize, Continue, copy, revoke, and Settings.
- **Create control.** Accessibility set-value filled the project-name field without updating SwiftUI state, so Create stayed disabled. The disposable project was created through the loopback API, then selected after Recheck Core. That is a harness and binding limitation, not a live Create-button success.
- **Disposable cycle.** Clipboard import, duplicate import, typed draft, Work Approve, Cursor authorization, ChatGPT Continue copy, return to Cursor copy, Claude Desktop Continue and copy, revoke, copy refusal, and relaunch persistence all ran on the disposable project. Retrieval was not recorded. Details are in [Alpha acceptance](alpha-acceptance.md).
- **Claude Desktop recovery.** After the Core restart, the previous Claude proxy stayed running and did not record a new handshake. Quitting and reopening Claude Desktop started the installed-runtime proxy and recorded `initialize` and `tools/list`. No later tool call was recorded.
- **Cursor connectivity.** Cursor was running. No Cursor `mcp-stdio` process was running. This agent session had no ContextBridge tools. Installed-runtime Cursor connectivity after a config reload was not observed.
- **Conversation identity.** ChatGPT documents `codex://threads/<thread-id>` and Copy chat deep link. The inspected ChatGPT window exposed a composer and `app://-/index.html`, with no thread id. Claude Desktop documents `claude://claude.ai/chat/{conversation-id}`. Cursor documents only prompt, command, and rule deeplinks. Window titles were not used. Automatic capture stayed off.
- **Accessibility.** Settings reported `permission_required`. ChatGPT detection moved from checking to detected, which shows the detached host probe completed.

## 2026-12-21: hybrid workspace panels

The rebuilt hybrid workspace was opened from the local build. Existing user projects were not modified.

- The window showed ChatGPT, Cursor, and Grok panels. Claude Desktop stayed optional and off.
- The ChatGPT panel loaded `https://chatgpt.com/`. The official Log in control, heading, and Ask ChatGPT composer were visible. The page was not signed in.
- The Grok panel loaded `https://grok.com/`. The official Sign in control, heading, and Ask anything composer were visible. The page was not signed in. Grok Bot was not opened.
- The Cursor panel said Cursor is not embedded and that work stays in the Cursor window. Cursor was running.
- Copy stayed disabled while no session was active.
- Signed-in ChatGPT or Grok chat, conversation linking, capture, composer insertion, and MCP retrieval from this workspace were not observed.

## 2026-12-21: web panel responsiveness and login navigation

The hybrid workspace was rebuilt and reopened. Existing user projects were not modified. No credentials were entered. Send was not pressed.

- An earlier rebuild spun the window and stopped answering Accessibility. URL observation republished the same page on every SwiftUI update. The observer now ignores an unchanged URL, and the rebuilt window stayed idle while ChatGPT and Grok remained visible.
- The ChatGPT panel loaded `https://chatgpt.com/`. Log in opened the official login dialog. The dialog was closed without entering an email or choosing a provider.
- The Grok panel loaded `https://grok.com/`. Sign in opened the official login dialog. Continue with GitHub opened the GitHub sign-in page for Grok. No username or password was entered.
- After relaunch, both panels returned to the logged-out home pages.
- Signed-in conversation navigation, model selection, attachments in a signed-in chat, streaming replies, login persistence, capture, and insertion were not observed.

Automatic in this pass: official page load, isolated panel stores, allowed login navigation, Core start, and workspace restore of the last project and panel layout.

Requires the person: sign in inside each panel, open a conversation, link it, authorize memory, enable capture, and approve drafts.

Still unsupported from these panels: ChatGPT or Grok MCP, pressing Send, reading cookies or tokens, and treating a window title as a conversation id.

## 2026-12-21: native ChatGPT and Cursor transfers

The rebuilt transfer window was opened. Existing user projects were not modified. A disposable project was created for the checks. Send was not pressed. Create Chat was not pressed.

- The main window offered Send to Cursor, Send to ChatGPT, and Save to Project Memory. The paused workspace experiments remained reachable and were not the default.
- ChatGPT and Cursor publish no Apple Events dictionary and no Services of their own. ContextBridge provides the Services.
- When ChatGPT was frontmost, the new-chat composer was a settable Accessibility text area. A trusted probe inserted a marker, verified it, and cleared it.
- When Cursor was frontmost, the Agent composer was a settable Accessibility text area with placeholder `Send follow-up`. A trusted probe inserted a marker, verified it, and restored the composer.
- Send to Cursor saved the exact marker on the disposable project. Accessibility on the rebuilt ContextBridge copy was `permission_required`, so the app used the Cursor prompt deeplink. Cursor opened a confirmation dialog that showed the exact marker. The recorded status was `copied` via `deeplink`. The Agent composer was not changed.
- Send to ChatGPT saved the exact marker, opened ChatGPT, and left the new-chat composer unchanged. The marker was on the clipboard. The recorded status was `copied` via `clipboard`.
- A real ChatGPT-generated development prompt and a real Cursor execution report were not transferred. Those checks need the person to select the response or report.
- Copied, inserted, retrieved, and submitted stayed distinct. No MCP retrieval of these handoffs was observed.

## Not yet observed

- Any ChatGPT tool call.
- Claude Code or Codex reading an exported packet.
- The browser experiment on a live ChatGPT tab.
- ChatGPT conversation reopen from a pasted thread link.
- Cursor MCP connectivity after the installed-runtime config change, until the Cursor server is toggled and a new agent chat is opened.
- Retrieval of the sessions activated by the 2026-12-21 Work Continue check, including the disposable Alpha cycle.
- Live MCP refusal after the disposable sessions were revoked.
- Live stale-binding refusal in the Chats pane.
- Authorized Accessibility capture or composer insertion by ContextBridge.
- Continue copying for Cursor after the later Work change. Claude Desktop Continue copy was observed after the rebuild.
- Signed-in ChatGPT or Grok chat inside the workspace panels, including conversation linking, capture, and composer insertion.
- ContextBridge button insertion into ChatGPT or Cursor after an Accessibility grant.
- Inserted delivery of a real ChatGPT-generated prompt into the Cursor Agent composer through the ContextBridge buttons.
- Inserted delivery of a real Cursor execution report back into the original ChatGPT conversation through the ContextBridge buttons.
- Live MCP retrieval of a pending handoff.

## 2026-12-21: verified insertion path, real texts, and Accessibility refusal

The rebuilt transfer window was opened from `/tmp` after an ad-hoc rebuild. Existing user projects were not modified. The disposable project `Native handoff 2026-12-21` stayed selected. Send was not pressed. Create Chat was not pressed.

- The transfer window, menu bar, and Services now include Send Latest Response and Return Task Result. Settings remain under Manage memory and sessions.
- The Core migrated the live store to schema 9.
- ChatGPT generated a development prompt in a new conversation. The open conversation still exposed `app://-/index.html` and no thread id. Computer Use could read the response text. A ContextBridge-style Accessibility walk saw almost none of that text.
- Send to Cursor stored the exact 1213-character ChatGPT prompt. Accessibility on the rebuilt copy was `permission_required`, so the app copied the prompt and opened Cursor. The Agent composer did not contain the prompt. Status was `copied` via `clipboard`.
- Send to ChatGPT stored an exact Cursor execution report and copied it. The ChatGPT composer did not contain the report. Status was `copied` via `clipboard`. No ChatGPT thread link was stored, so the original conversation was not bound.
- System Settings still listed ContextBridge as enabled. Recheck still reported `permission_required`. Copied is not inserted.
- Send Latest Response was not treated as reliable. Selected-text and clipboard transfer remain available.
- Later the same day, a trusted Accessibility probe activated the open ChatGPT conversation, pressed the latest response Copy control, and recovered the exact 1213-character prompt. Reconstructing that reply from static texts produced 1197 characters and did not match the stored hash. Send was not pressed. Cursor still exposed no Copy control.
- A trusted live check of the same composer-insertion code used by ContextBridge activated ChatGPT and Cursor in both directions. It independently verified multiline messages, preserved unsent drafts, verified long messages, refused an incorrect or unbound ChatGPT conversation, refused empty insertion, and refused a Cursor conversation-id requirement. Each success was reported only after the destination composer was read back. The composers were restored to their placeholders. Send was not pressed. The rebuilt ContextBridge app itself still reported Accessibility `permission_required`, so those live checks are not ContextBridge button delivery.

## 2026-12-21: latest ChatGPT response and Cursor report

A trusted live check used the same latest-response capture and composer-insertion code as ContextBridge. Existing user projects were not modified. Send was not pressed. Create Chat was not pressed.

- The latest completed ChatGPT response was copied with the Copy control after `ChatGPT said:`. The recovered text was 1213 characters.
- That response was inserted into the Cursor Agent composer and independently read back.
- The latest completed Cursor report was copied with the last Copy message control inside the Chat transcript. The recovered text was 230 characters.
- The originating ChatGPT conversation still showed the captured ChatGPT response. A window title was not used as a conversation id.
- The Cursor report was inserted into the ChatGPT composer and independently read back.
- Both composers were restored. The previous clipboard was restored after each Copy. Send was not pressed.
- This check is not ContextBridge menu-bar button delivery. The rebuilt app still needs Accessibility on the current copy.

## 2026-12-21: installed app, lifecycle, and menu-bar permission check

The current signed bundle was installed to `~/Applications/ContextBridge.app` with bundle id `dev.contextbridge.macos`. The Core listening on `127.0.0.1:47321` reported schema migration 10. Existing user projects were not modified. Send was not pressed.

- Older ContextBridge copies from `/tmp` and `.tmp` were still running and showed the previous menu. Those copies were quit so the installed app was the one under test.
- The installed menu bar listed Send to Cursor, Return to ChatGPT, Current Project, Recent Tasks, and Settings.
- ChatGPT was open on the conversation whose latest completed response is the 1213-character development prompt. The Cursor Agent composer was empty.
- Send to Cursor was triggered from the installed app menu bar. The app reported that Accessibility is not trusted for this copy and gave recovery steps. No new handoff was stored. The Cursor composer stayed empty. Copied is not inserted.
- ChatGPT Accessibility still exposed `app://-/index.html` and no thread id. A window title was not used as a conversation id.
- Return to ChatGPT through the installed app was not attempted after that refusal, because the same Accessibility grant is required.
- This Mac still has no codesigning identity. The installed copy is ad-hoc signed. The app does not change the Accessibility setting.

## 2026-12-21: product window redesign

The redesigned signed bundle was installed to `~/Applications/ContextBridge.app`. Existing user projects were not modified. A disposable project was created for the interface check. Send was not pressed. Create Chat was not pressed.

- The main window listed projects, Activity, New Project, and Settings. Archived projects stayed hidden. New Project opened a modal. A project context menu offered Rename and Archive.
- The selected project showed ChatGPT and Cursor as Permission required. The labels did not say the applications were connected.
- Send to Cursor and Return to ChatGPT were pressed in the project window. Both reported that Accessibility is not trusted for this copy. No new handoff was stored.
- Activity listed transfers with source, destination, preview, timestamp, and status. Expanding a record showed the full text, provenance, approval status, and a technical receipt.
- A disposable draft was approved from the project window. The summary changed from 0 approved and 1 draft to 1 approved and 0 drafts.
- Settings showed General, Keyboard Shortcuts, Permissions, Privacy, and Advanced. Recheck still reported Accessibility Required after the ad-hoc rebuild.
- The menu bar showed the current project, transfer shortcuts, Switch Project, Recent Activity, Open ContextBridge, Settings, and Quit. Switch Project changed the selected project. Send to Cursor from the menu bar, with the main window closed, reported the same Accessibility refusal.
- After relaunch, the previously selected project and the approved disposable memory were still present.
- Light and dark appearance both rendered the project window. The window remained usable at the minimum size.
- This Mac still has no codesigning identity. Rebuilding the ad-hoc signed app dropped the Accessibility grant. The app does not change that setting.

## 2026-12-22: native association baseline and installed-app crash

Existing user ChatGPT projects and ContextBridge projects were not modified. No ChatGPT project was created. Send was not pressed.

- ChatGPT and Cursor were installed and running. The installed ContextBridge copy was ad-hoc signed. This Mac still had no codesigning identity. The Core reported schema migration 10.
- Official ChatGPT commands still document conversation and local-workspace links. No ChatGPT Project deep link is documented. The live ChatGPT window showed a Projects section. ChatGPT Accessibility often exposed only a sparse window tree.
- Cursor CLI help documented opening a folder path. Cursor still has no Agent conversation id.
- The installed ContextBridge window listed existing projects and Activity. An Accessibility press of the Settings sidebar button crashed the installed app. The crash was a null dereference during SwiftUI button handling. The app was not rebuilt until the association milestone was ready.
- Automated tests now persist distinct ChatGPT project names and Cursor folders, refuse the same association on another open project, and refuse the same ChatGPT conversation on another open project. Those tests are not live application results.
- The rebuilt installed app showed Open ChatGPT, Open Cursor, Connect applications, and the native-association summary. The Connect applications sheet distinguished a ContextBridge project from a ChatGPT project, a ChatGPT conversation, a Cursor workspace, and a Cursor Agent conversation. Skip closed the sheet. No association was saved on an existing project.
- The first installed-app Open ChatGPT check brought ChatGPT Classic forward. The destination lookup was then changed to prefer the newer ChatGPT app. After the second install, Open ChatGPT brought the newer ChatGPT app forward, and Open Cursor brought Cursor forward. No project name or conversation link was associated, so restoration was not tested. Send was not pressed.
- After the sidebar style change, an Accessibility press of Settings left the rebuilt app running. The previous installed copy had crashed on that press.
- Accessibility remained required on the rebuilt ad-hoc copy.
- A disposable ContextBridge project named `CB switch A 2026-12-22` was created. The Connect applications sheet appeared. A ChatGPT project name was typed. No ChatGPT project was created. The folder picker first showed Documents. After navigation, the sheet showed only the parent folder name `2027spring`. That association was not saved. A macOS prompt then asked whether ContextBridge could access the Desktop folder. The prompt was left for the person. No Cursor folder was associated.
- After the folder-picker install, the picker opened on the home directory. Disposable projects `CB switch A 2026-12-22` and a later `CB switch B2 2026-12-22` stored distinct ChatGPT project names and distinct home-directory Cursor folders. The Connect sheet showed the parent with the chosen folder. No ChatGPT project was created. No conversation link was stored.
- Open Cursor and repeated project switches restored the matching Cursor folder title. ChatGPT came forward. The named ChatGPT project was not selected because Accessibility was required. A project name is not a project id, and opening a chat is not creating a ChatGPT project.
- After the installed app and Core were quit and relaunched, A's associations were still present. The first launch did not restore native environments. A later switch restored B2, then A.
- An earlier disposable B project received an accidental clipboard import and was archived. Existing user projects were not rebound.
- After a later install, the project window showed the parent with the associated Cursor folder. Save typed text as draft stored one distinct draft on each disposable project. Switching showed only that project's draft. The drafts were not approved. That is availability of project memory, not retrieval by ChatGPT or Cursor.
- After Open management tools, the Settings window was occluded and the management sheet was present on the ContextBridge window.
- With the main window closed, menu-bar Switch Project restored the Cursor folder for the selected disposable project.
- Cursor was then asked to reopen the ContextBridge workspace. Send was not pressed.
- Product acceptance status is in [product acceptance](product-acceptance.md).

## 2026-12-22: ChatGPT Create project inspection and version baseline

Existing user ChatGPT projects were not modified. The Create project dialog was closed without pressing Create project. Send was not pressed.

- The installed ContextBridge copy still reported Accessibility permission required after Recheck. This Mac still had no codesigning identity. The installed copy remained ad-hoc signed, so it was not replaced during this inspection.
- Official ChatGPT commands still list conversation and local-workspace links and the project picker shortcut. They do not list a Project deep link. The installed ChatGPT bundle also contains `codex://space`, which opens a Space page.
- The live ChatGPT sidebar showed a Projects section and an Add new project control. Pressing that control opened a Create project dialog with a project name field, source folders, a project device menu, and a disabled Create project button. The project device menu offered This computer and remote devices. The dialog was closed. No project was created.
- A project name in that sidebar is still not a project id. A conversation window still exposed `app://-/index.html` and no thread id.
- After the versioned install, the main window title was ContextBridge v0.1.0-alpha.1. Settings → About showed the same display version, bundle version 0.1.0, build 1, and bundle identifier `dev.contextbridge.macos`. Advanced diagnostics included the display version. The New Project sheet offered an optional Cursor folder and was cancelled without creating a project. Connect applications showed Open ChatGPT Create project and was skipped. Accessibility remained required. The project window still repeated the launch permission notice under the banner.
- After the later install of the notice fix, the project window kept one Accessibility banner. The repeated launch notice was gone. Disposable project associations and the distinct draft remained. Send was not pressed.

## 2026-12-22: account integration research and installed-app baseline

Existing user projects were not modified. The installed app was not rebuilt during the research pass. Send was not pressed.

- Official ChatGPT, Cursor, Claude, and Grok documentation was read for account authentication, subscription use, projects, conversations, MCP, and native application control. The findings are in [account integration capabilities](../research/account-integration-capabilities.md).
- At that time the installed ContextBridge copy remained `v0.1.0-alpha.1` at `~/Applications/ContextBridge.app`. The window still showed Projects, Activity, and Settings. Accessibility permission remained required. ChatGPT and Cursor both showed Permission required. Send to Cursor remained visible on that installed copy.
- ChatGPT, ChatGPT Classic, Cursor, Claude Desktop, and Grok Bot were running. Grok Bot is not consumer Grok chat. No official consumer Grok chat Mac app was used.

## 2026-12-22: v0.1.0-alpha.2 install

Existing user projects were not modified. Send was not pressed. Live transfers were not repeated, because Accessibility remained required.

- Before replacement, the previous installed copy still reported Accessibility permission required. There was no grant to preserve.
- After the install, one copy remained at `~/Applications/ContextBridge.app`, bundle `dev.contextbridge.macos`, display version `v0.1.0-alpha.2`, build 2, ad-hoc signed. The running executable belonged to that installed bundle. The bundled Core was listening on loopback.
- The window title was ContextBridge v0.1.0-alpha.2. Settings → About showed the same display version, bundle version 0.1.0, build 2, and bundle identifier `dev.contextbridge.macos`. Advanced diagnostics included the display version and reported that the Core was listening.
- The sidebar showed Projects, Development, Accounts, Activity, New Project, and Settings. Existing projects remained, including the selected project. Disposable names stayed under Development.
- Accounts showed ChatGPT, Cursor, Claude, and Grok. Account authentication was Unavailable on every card. Connect Account was not shown. ChatGPT native connection was Permission required. Cursor native connection showed Connected from a recorded MCP handshake while Permissions still showed Permission required. Claude native connection was Native application available. Grok native connection was Unsupported, and Open Native Application was not shown.
- Verify Connection was pressed. The Accounts page did not display the resulting notice.
- The project window showed one Accessibility banner. ChatGPT and Cursor showed Permission required. Send to Cursor and Return to ChatGPT were disabled. Connect applications remained available.
- Settings → Permissions still reported Accessibility Required after Recheck. The recovery text tells the person to remove an old ContextBridge entry, add this copy, turn it on, then recheck.

## 2026-12-22: v0.1.0-alpha.3 install

Existing user projects were not modified. Send was not pressed. Live transfers were not repeated, because Accessibility remained required.

- Before replacement, the previous installed copy still reported Accessibility permission required. There was no grant to preserve.
- After the install, one copy remained at `~/Applications/ContextBridge.app`, bundle `dev.contextbridge.macos`, display version `v0.1.0-alpha.3`, build 3, ad-hoc signed. The running executable belonged to that installed bundle. The bundled Core was listening on loopback.
- The window title was ContextBridge v0.1.0-alpha.3. Settings → About showed the same display version, bundle version 0.1.0, build 3, and bundle identifier `dev.contextbridge.macos`. Advanced diagnostics included the display version and reported that the Core was listening.
- Existing projects remained, including the selected project. Disposable names stayed under Development. The project window showed one Accessibility banner. Send to Cursor and Return to ChatGPT were disabled.
- Accounts showed ChatGPT and Cursor native connection as Permission required. Cursor shared memory remained Available from a recorded MCP handshake. Verify Connection showed: ChatGPT account authentication is unavailable. Native detection: Installed. Native connection: Permission required. A running application is not a connected account.
- Settings → Permissions still reported Accessibility Required after Recheck. The recovery text remains visible.

## 2026-12-22: v0.1.0-alpha.4 install

Existing user projects were not modified. Send was not pressed. Live transfers were not repeated, because Accessibility remained required.

- Before replacement, the previous installed copy still reported Accessibility permission required. There was no grant to preserve.
- After the install, one copy remained at `~/Applications/ContextBridge.app`, bundle `dev.contextbridge.macos`, display version `v0.1.0-alpha.4`, build 4, ad-hoc signed. The running executable belonged to that installed bundle. The bundled Core was listening on loopback.
- The window title was ContextBridge v0.1.0-alpha.4. Settings → About showed the same display version, bundle version 0.1.0, build 4, and bundle identifier `dev.contextbridge.macos`. Advanced diagnostics included the display version and reported that the Core was listening.
- Existing projects remained. Disposable names stayed under Development. The project window showed one Accessibility banner. ChatGPT and Cursor showed Permission required. Send to Cursor and Return to ChatGPT were disabled. Connect applications remained available.
- Accounts showed ChatGPT Local MCP as Unsupported. Cursor native connection showed Permission required. Cursor Local MCP showed Connected, and shared memory remained Available. Claude Local MCP showed Connected. Grok Local MCP showed Unsupported. Account authentication stayed Unavailable. Connect Account was not shown.
- Settings → Permissions still reported Accessibility Required after Recheck. The recovery text remains visible.

## 2026-12-22: v0.1.0-alpha.5 install

Existing user projects were not modified. Send was not pressed. Live transfers were not repeated, because Accessibility remained required.

- Before replacement, the previous installed copy still reported Accessibility permission required. There was no grant to preserve. The previous copy was quit, then replaced.
- After the install, one copy remained at `~/Applications/ContextBridge.app`, bundle `dev.contextbridge.macos`, display version `v0.1.0-alpha.5`, build 5, ad-hoc signed. The running executable belonged to that installed bundle. The bundled Core was listening on loopback.
- The window title was ContextBridge v0.1.0-alpha.5. Settings → About showed the same display version, bundle version 0.1.0, build 5, and bundle identifier `dev.contextbridge.macos`. Advanced diagnostics included the display version and reported that the Core was listening.
- Existing projects remained, including the selected project. Disposable names stayed under Development. The selected project still showed its stored ChatGPT project name. The first launch opened ChatGPT and reported that Accessibility is required to select that associated project. A project name is not a project id. No ChatGPT project was created.
- The project window showed one Accessibility banner. ChatGPT and Cursor showed Permission required. Send to Cursor and Return to ChatGPT were disabled. Connect applications remained available.
- Settings → Permissions still reported Accessibility Required after Recheck. The recovery text remains visible.

## 2026-12-22: v0.1.0-alpha.6 install

Existing user projects were not modified. Send was not pressed. Live transfers were not repeated, because Accessibility remained required.

- Before replacement, the previous installed copy still reported Accessibility permission required. There was no grant to preserve. The previous copy was quit, then replaced.
- After the install, one copy remained at `~/Applications/ContextBridge.app`, bundle `dev.contextbridge.macos`, display version `v0.1.0-alpha.6`, build 6, ad-hoc signed. The running executable belonged to that installed bundle. The bundled Core was listening on loopback.
- The window title was ContextBridge v0.1.0-alpha.6. Settings → About showed the same display version, bundle version 0.1.0, build 6, and bundle identifier `dev.contextbridge.macos`. Advanced diagnostics included the display version and reported that the Core was listening.
- Existing projects remained, including the selected project. Disposable names stayed under Development. The selected project showed ChatGPT project as Name stored. A project name is not a project id.
- The sidebar showed Connections. ChatGPT, Cursor, and Claude reported Application Running. Account session was Verification unavailable because Accessibility was required. ChatGPT native control was Permission required. ChatGPT Local MCP was Unsupported. Cursor Local MCP was Connected, MCP tool execution was Verified, and shared memory was Retrieval verified. AI functionality was Not verified. Connect Account was not shown.
- Verify Connection on ChatGPT reported Application Running, Account session Verification unavailable, Native control Permission required, Workspace Name stored, and AI functionality Not verified.
- A trusted live probe outside the installed app found ChatGPT application-menu Log Out and classified ChatGPT as Signed in. Cursor and Claude had no reliable native sign-in or sign-out control in that probe. Apple-menu logout was ignored. No account identity was recorded.
- Settings → Permissions still reported Accessibility Required after Recheck. The recovery text remains visible.

## 2026-12-22: v0.1.0-alpha.7 install

Existing user projects were not modified. Send was not pressed. Live transfers were not repeated, because Accessibility remained required. Cursor hooks were not installed. Application MCP configuration was not changed.

- Before replacement, the previous installed copy still reported Accessibility permission required. There was no grant to preserve. The previous copy was quit, then replaced.
- After the install, one copy remained at `~/Applications/ContextBridge.app`, bundle `dev.contextbridge.macos`, display version `v0.1.0-alpha.7`, build 7, ad-hoc signed. The running executable belonged to that installed bundle. The bundled Core was listening on loopback.
- The window title was ContextBridge v0.1.0-alpha.7. Existing projects remained, including the selected project. Disposable names stayed under Development.
- Recheck still reported Accessibility permission required. ChatGPT and Cursor showed Permission required. Send to Cursor and Return to ChatGPT were disabled.
- The isolated MemPalace experiment used synthetic records only. It is not live cross-AI retrieval proof.

## 2026-12-23: live Cursor and Claude memory exchange

This check used the installed v0.1.0-alpha.7 application. Send was not pressed. Cursor hooks were not installed. Application MCP configuration was not changed. Existing user projects were not modified.

- ContextBridge was running. The window title was ContextBridge v0.1.0-alpha.7. Recheck still reported Accessibility permission required.
- Claude Desktop was running, and its ContextBridge `mcp-stdio` process was running. The Claude window accessibility tree did not expose conversation text.
- Cursor was running. The project MCP config is present. No Cursor ContextBridge `mcp-stdio` process was running. This client did not have ContextBridge MCP tools, so `get_active_session` could not be called here.
- Core diagnostics recorded a previous MCP handshake. No context session was active. A handshake is not memory retrieval.
- Live Cursor retrieval of authorized project context, a unique Cursor result, Claude retrieval of that approved result, and Cursor retrieval of the updated memory were not demonstrated.

User actions still required for that exchange:

1. In Cursor, enable the ContextBridge MCP server if it is disabled, then open a new agent chat so the tools load.
2. In ContextBridge, choose a disposable project, approve the needed memory, and activate a Cursor session.
3. Submit a Cursor prompt that asks the agent to call `get_active_session` and `get_project_context`, then produce a unique result and call `save_interaction_draft`.
4. Approve that draft in ContextBridge.
5. Activate a Claude Desktop session for the same project.
6. Submit a Claude prompt that asks Claude to retrieve the approved Cursor result. Claude asks before each tool call.
7. Approve Claude's saved result, activate a new Cursor session, and retrieve the updated memory.

A second project must stay out of those retrievals.

## 2026-12-23: Cursor MCP diagnosis and v0.1.0-alpha.8 install

This check did not press Send. Cursor hooks were not installed. Application MCP configuration was not changed. Existing user projects were not modified.

### Cursor MCP diagnosis

- Installed Cursor is 3.35.11. Project MCP configuration exists. There is no user-level Cursor MCP file.
- The configured Node executable, installed runtime CLI, and Cursor token file are present. The token file is mode `0600` and contains the MCP token keys. Token values were not printed.
- A local stdio probe of that same command initialized protocol `2025-11-25` and listed 16 tools, including `get_active_session`, `get_project_context`, and `save_interaction_draft`. That probe is not Cursor execution.
- Cursor was running. No Cursor ContextBridge `mcp-stdio` process was running. Claude Desktop still had a ContextBridge `mcp-stdio` process.
- The current agent MCP catalog did not include ContextBridge tools. The last Cursor ContextBridge tool-call log is 2026-12-22. A later Core handshake recorded with the Cursor credential is not current Cursor connectivity.
- Cursor logs showed one project MCP server. The advertised tool catalog for this workspace did not include ContextBridge. No current MCP parse or initialize error was present in the Cursor MCP log.
- Core health was ok. The Cursor credential was valid and project-authorized. No context session was active.

Configuration presence is not an active connection.

### Install

- The suite passed: 115 tests.
- The installed app is `~/Applications/ContextBridge.app`, bundle `dev.contextbridge.macos`, display version `v0.1.0-alpha.8`, build 8, ad-hoc signed. The window title was ContextBridge v0.1.0-alpha.8. The project page showed Continue working, Choose your AI, and Automatic drafts.
- Existing projects remained. The selected disposable project still showed its approved Claude Desktop and Cursor records.
- Installing alpha.8 does not mean alpha.8 product acceptance has passed. Live Cursor retrieval, natural recall, remember, and Cursor/Claude exchange were not demonstrated.
- After the rebuild, Accessibility remained unverified.

User actions still required:

1. In Cursor Settings → MCP, confirm the project server `contextbridge` is enabled, then open a new agent chat in this workspace.
2. In ContextBridge, select a disposable project and destination application, then Continue working.
3. Submit an ordinary project question without naming a tool. Record whether Cursor retrieves authorized memory.
4. Approve any saved draft before another application retrieves it.
5. Repeat the exchange on a second project and confirm isolation.
