# Implementation backlog

This is the persistent development backlog. Status words match the [capability matrix](../integrations/capability-matrix.md). Automated results and live results stay separate.

Last update: 2026-12-21. Branch `cursor/workspace-redesign`. The suite is 99 tests. Live Cursor and Claude Desktop transfers are recorded separately from that suite. Cursor and Claude Desktop MCP configs launch the installed runtime. The multi-panel workspace redesign is paused.

Each unresolved capability is classified as one of: Ready for implementation, Requires user interaction, Requires external permission, Limited by the external platform, Verified complete.

## Native ChatGPT and Cursor transfers

| Field | Record |
| --- | --- |
| Classification | Implemented and verified for the trusted composer-insertion path. Real ChatGPT and Cursor texts were stored and copied on 2026-12-21. Insertion by the rebuilt app was refused because Accessibility was `permission_required`. |
| Current implementation | The menu bar, shortcuts, Services, and transfer window offer Send to Cursor, Send to ChatGPT, Send Latest Response, Return Task Result, and Current Project. Insertion activates the destination, checks that it is frontmost, identifies the composer, preserves an unsent draft, inserts the complete text, and reads the composer back. Unbound ChatGPT insertion requires an open conversation surface and one named composer. Bound ChatGPT insertion, including Return Task Result, is refused unless the thread id can be verified. Send Latest Response copies the latest completed ChatGPT response with that response's Copy control. Cursor latest-response capture still falls back to selected text. Schema 9 stores task id, binding, result text, result status, and result provenance. Cursor can retrieve an authorized task through MCP and save a result draft. Send and Create Chat are never pressed. |
| Required improvements | Re-grant Accessibility to the current ad-hoc signed copy, then verify insertion of the stored ChatGPT prompt into the Cursor Agent composer and the Cursor report into the original ChatGPT conversation through the ContextBridge buttons. |
| Dependencies | Accessibility permission, a selected project, selected or copied text, and a pasted ChatGPT thread link before a return can be verified. |
| Acceptance criteria | Exact content, correct destination, project association, and a delivery status that distinguishes copied, inserted, retrieved, and submitted. Send is not pressed. Clipboard-only delivery is not insertion. |
| Automated tests | `packages/core/test/handoff.test.ts` and `tests/native-handoff.test.ts`. |
| Live integration | 2026-12-21: a trusted live check of the insertion code verified ChatGPT and Cursor insertion in both directions, including drafts, multiline text, long messages, incorrect conversations, and refused empty insertion. The same day, ContextBridge stored a ChatGPT prompt and a Cursor report and recorded `copied` via clipboard because Accessibility was `permission_required`. Send and Create Chat were not pressed. |
| Remaining blockers | Accessibility is `permission_required` after the ad-hoc rebuild, even though System Settings still lists ContextBridge as enabled. ChatGPT Accessibility does not expose a thread id. Cursor latest-response capture is not reliable. |

## Hybrid workspace

| Field | Record |
| --- | --- |
| Classification | Paused. Official logged-out web panels and login navigation were Verified complete before the pause. |
| Current implementation | The workspace sources remain in the tree. The main window no longer opens them. |
| Required improvements | None while the native ChatGPT and Cursor path is the primary objective. |
| Dependencies | The existing Core, sessions, and approval path. |
| Acceptance criteria | The paused experiments stay available for reference and are not the default window. |
| Automated tests | `tests/workspace-hybrid.test.ts` and the extended binding cases in `packages/core/test/memory.test.ts`. |
| Live integration | 2026-12-21: logged-out ChatGPT and Grok home pages loaded before the pause. Signed-in chat was not observed. |
| Remaining blockers | Paused by product direction. |

## Required manual actions

These are the remaining person actions. Other work can continue without them.

1. In Cursor, turn the ContextBridge MCP server off and on, then open a new agent chat and ask it to continue the project.
2. In Claude Desktop, ask it to call `get_active_session`, then `get_project_context` for the still-active `test 1` session.
3. Paste a real ChatGPT `codex://threads/<id>` link if ChatGPT reopen should be tested. Do not invent an id.
4. Approve a ChatGPT or Codex MCP config edit only if ChatGPT MCP should be attempted.
5. If Accessibility capture is wanted, grant Accessibility to the current ContextBridge copy, then press Recheck. A rebuild can drop that grant on this ad-hoc signed Mac.
6. Approve merge, push, or publish only when release review is done.
7. Re-grant Accessibility to the current ContextBridge copy if composer insertion should be live-tested. System Settings can still show ContextBridge as enabled after an ad-hoc rebuild. Remove that entry, add the current copy, then press Recheck.
8. Paste the ChatGPT `codex://threads/<id>` link for the acceptance conversation if Return Task Result should reopen and verify that conversation. Do not invent an id.
9. Dismiss the macOS Desktop-folder prompt if a ContextBridge copy launched from the Desktop asks for that access.

## P0 — Native application reliability

| Field | Record |
| --- | --- |
| Classification | Verified complete for the hang fix. Remaining Accessibility grant is Requires external permission. |
| Current implementation | Host process and config checks run off the main actor, with a timeout. Core requests time out after five seconds. Launch does not double-refresh. The app reuses a healthy Core, reports a foreign listener, and starts a bundled Core when the port is closed. |
| Required improvements | Keep the window responsive during normal project operations. |
| Dependencies | Node.js on the Mac and the bundled Core inside `ContextBridge.app`. |
| Acceptance criteria | Repeated Accessibility snapshots succeed during Work, Capture, Settings, and Recheck. A large process listing does not stall the UI. |
| Automated tests | `tests/host-probe.test.ts` checks that the app uses the detached probe, that a large listing finishes, and that a stuck command times out. |
| Live integration | 2026-12-21: after the HostProbe change, repeated Accessibility snapshots succeeded through import, approve, authorize, Continue, copy, revoke, Settings, and relaunch. |
| Remaining blockers | Accessibility is still `permission_required` after the ad-hoc rebuild. This Mac has no signing identity. |

## P0 — Project management

| Field | Record |
| --- | --- |
| Classification | Verified complete |
| Current implementation | Create, rename, archive, restore, list, search, and per-project memory exist. Duplicate names are allowed. Creating a project does not create an MCP credential. |
| Required improvements | None for the local workflow. |
| Dependencies | Store and loopback API. |
| Acceptance criteria | Persistence across Core restart. Invalid names rejected. Archive and restore work. Two projects with the same name stay isolated. |
| Automated tests | `packages/core/test/projects.test.ts`. |
| Live integration | 2026-12-20: the running app listed existing projects. 2026-12-21: disposable project `Alpha cycle 2026-12-21` was created through the loopback API and later restored after relaunch. |
| Remaining blockers | Live Create-button success was not observed, because Accessibility set-value did not update SwiftUI state. |

## P0 — External conversation integration

| Field | Record |
| --- | --- |
| Classification | ChatGPT reopen Requires user interaction. Cursor reopen Limited by the external platform. Claude Desktop reopen Verified complete. |
| Current implementation | The app stores a pasted ChatGPT or Claude Desktop link. Cursor has no conversation id. Bindings start unverified until the person confirms them. A stale link refuses confirm, attach, capture, and reopen. |
| Required improvements | Live-test ChatGPT reopen from a pasted thread link. |
| Dependencies | Documented URL schemes only. |
| Acceptance criteria | A binding is project-scoped. Reopening uses the stored link. A successful deep-link command is not treated as proof that the chat opened. |
| Automated tests | Binding create, confirm, remove, invalid-link refusal, duplicate Claude bindings, stale refusal, and Cursor refusal of a conversation id. |
| Live integration | 2026-12-21: a pasted Claude Desktop chat URL reopened the bound chat. ChatGPT reopen was not attempted. |
| Remaining blockers | ChatGPT reopen needs a pasted thread link. Cursor has no documented reopen link. |

## P0 — MCP integration

| Field | Record |
| --- | --- |
| Classification | Cursor installed-runtime reload Requires user interaction. ChatGPT MCP Requires external permission. Claude Desktop handshake Verified complete. |
| Current implementation | Streamable HTTP MCP, stdio proxy, per-client credentials, twelve tools. Initialize tells the client to call `get_active_session` and then `get_project_context`. Cursor has a project continue rule. |
| Required improvements | Live confirmation that Cursor starts the installed-runtime proxy after a toggle. ChatGPT remains unverified until a real tool call. |
| Dependencies | Existing Core MCP server. |
| Acceptance criteria | A credentialed `initialize` or `tools/call` is recorded for that client. ChatGPT stays unverified until observed. |
| Automated tests | Handshake recording, token absence, and initialize instructions. |
| Live integration | 2026-12-21: after Claude was quit and reopened, it launched the installed runtime and recorded `initialize` and `tools/list`. Cursor's proxy was not running. ChatGPT: no tool call. |
| Remaining blockers | ChatGPT MCP configuration needs approval. Cursor needs the ContextBridge server toggled, then a new agent chat. |

## P0 — Cross-application memory interoperability

| Field | Record |
| --- | --- |
| Classification | Claude Desktop and Cursor transfer Verified complete. Live retrieval of the 2026-12-21 Work sessions Requires user interaction. ChatGPT MCP Limited by the external platform until a config edit is approved. |
| Current implementation | Sessions, approval, and MCP retrieval work in automated tests, including both transfer directions. Switching keeps each application's session isolated. |
| Required improvements | Live retrieval of the sessions left active on `test 1`. |
| Dependencies | Working MCP or an explicit clipboard fallback. |
| Acceptance criteria | Destination output contains the marker. Switching cannot use another application's session. |
| Automated tests | `memory.test.ts` and `alpha.test.ts`. |
| Live integration | 2026-12-20 and 2026-12-21: bidirectional Claude Desktop and Cursor transfer. 2026-12-21 disposable cycle: clipboard delivery of the new contribution, not MCP retrieval. |
| Remaining blockers | Cursor MCP is not running on the installed runtime. ChatGPT remains clipboard-only. |

## P1 — Memory capture and management

| Field | Record |
| --- | --- |
| Classification | Manual import Verified complete. Automatic capture Limited by the external platform. Accessibility grant Requires external permission. |
| Current implementation | Clipboard and manual capture, typed drafts, duplicate detection, MCP drafts, approval, and session capture for a confirmed binding. Automatic window capture is not enabled. |
| Required improvements | Keep automatic capture off until conversation identity and Accessibility permission both exist. |
| Dependencies | Approval API. |
| Acceptance criteria | A draft stays unshared until approval. Original text is unchanged. Duplicate import leaves the original record. Capture stops when authorization ends. |
| Automated tests | Draft invisibility, listing, approval, duplicate clipboard capture, capture refusal after revoke, and capture refusal for a stale binding. |
| Live integration | 2026-12-21: clipboard import, duplicate import, typed draft, and Work Approve were observed on the disposable project. |
| Remaining blockers | No reliable conversation identifier is available from window titles or the inspected Accessibility trees. ContextBridge Accessibility is untrusted. |

## P1 — Context retrieval and delivery

| Field | Record |
| --- | --- |
| Classification | Clipboard delivery Verified complete. MCP retrieval of the new Work sessions Requires user interaction. |
| Current implementation | Work Continue authorizes, copies, and opens the application. Copy is disabled when no session is active. Copied is not inserted, submitted, or retrieved. |
| Required improvements | Live-check Continue copy for Cursor. |
| Dependencies | MCP tools or clipboard fallback. |
| Acceptance criteria | Availability is not shown as retrieval. Copied is not shown as inserted or submitted. |
| Automated tests | Retrieval status and clipboard delivery state are tested. The host-probe source check covers Copy disable after revoke. |
| Live integration | 2026-12-21: ChatGPT Continue copied. Cursor and Claude Desktop Copy approved text recorded `delivery_copied`. After the rebuild, Claude Desktop Continue copied and reported that retrieval was not recorded. Copy stayed disabled after revoke. |
| Remaining blockers | Cursor and Claude Desktop have not retrieved the sessions activated on 2026-12-21. |

## P1 — Agent governance and security

| Field | Record |
| --- | --- |
| Classification | Verified complete for the automated boundary. Live MCP refusal after the disposable revoke Requires user interaction. |
| Current implementation | Loopback bind, hashed credentials, project and client scope, session expiry, revoke, and stdio JSON-RPC refusal. |
| Required improvements | Keep packet grants from reading session memory. |
| Dependencies | Existing auth paths. |
| Acceptance criteria | Foreign credentials, projects, sessions, drafts, expired and revoked sessions are refused. |
| Automated tests | `mcp.test.ts`, `memory.test.ts`, and `alpha.test.ts`. |
| Live integration | 2026-12-20: Cursor observed session and credential refusals. 2026-12-21: disposable sessions were revoked, and Work refused copy until a new session is active. |
| Remaining blockers | ChatGPT governance is unobserved. Live MCP refusal of the disposable sessions was not observed. |

## P1 — User experience

| Field | Record |
| --- | --- |
| Classification | Verified complete for the Work path that was live-tested. |
| Current implementation | The app opens on Work. Switching keeps the project. Continue copies and does not submit. |
| Required improvements | None that block Alpha, beyond the manual actions above. |
| Dependencies | The API work above. |
| Acceptance criteria | The main path is Select Project → Choose Your AI → Continue Working. |
| Automated tests | API behavior is covered in Core tests. The host-probe test covers the detached probe and Copy disable. |
| Live integration | 2026-12-21: the disposable cycle ran on Work, Capture, Session, and Settings. |
| Remaining blockers | Cursor MCP is not running until the person toggles the server. |

## P2 — Adapter architecture

| Field | Record |
| --- | --- |
| Classification | Verified complete |
| Current implementation | Adapter reports for ChatGPT, Cursor, and Claude Desktop. MCP state is derived from recorded activity. |
| Required improvements | Do not add more applications yet. |
| Dependencies | Handshake recording. |
| Acceptance criteria | Each adapter still declares detection, conversation, MCP, retrieval, capture, and delivery separately. |
| Automated tests | Adapter declarations are asserted in memory tests. |
| Live integration | See the capability matrix. |
| Remaining blockers | None for the declaration model. |

## Installation and permission stability

| Field | Record |
| --- | --- |
| Classification | Limited by the external platform without a signing identity. Core updates without a native rebuild are Ready for implementation and already separated in `install-runtime`. |
| Current implementation | The build uses an Apple Development identity when one exists, otherwise ad-hoc signing. `install-app.sh` copies the signed bundle without signing again. `install-runtime` updates the Core that MCP launchers start. |
| Required improvements | A stable signing identity would keep the Accessibility grant across rebuilds. |
| Dependencies | A codesigning identity on the Mac. |
| Acceptance criteria | Docs state the ad-hoc limit. Core updates do not require a native rebuild. |
| Automated tests | Runtime install and self-upgrade are tested. |
| Live integration | 2026-12-21: `security find-identity -p codesigning -v` reported no identities. The running build is ad-hoc. |
| Remaining blockers | No signing identity. Rebuilding the app can drop an Accessibility grant. |
