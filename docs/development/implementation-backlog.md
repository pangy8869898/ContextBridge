# Implementation backlog

This is the persistent development backlog. Status words match the [capability matrix](../integrations/capability-matrix.md). Automated results and live results stay separate.

Last update: 2026-12-21. Branch `cursor/local-core-and-dashboard`. The suite is 91 tests. Live Cursor and Claude Desktop transfers are recorded separately from that suite.

## P0 — Native application reliability

| Field | Record |
| --- | --- |
| Priority | P0 |
| Current implementation | The macOS app reuses a healthy Core, reports a foreign listener, and starts a bundled Core when the port is closed. A live recorded pid with a closed port is treated as stale. After starting Core, the app waits for health. The stdio proxy retries a brief Core outage. `install-runtime` copies the Core into the storage directory. |
| Required improvements | Point live MCP configs at the installed runtime after approval. Repeated quit-and-relaunch of the same build still needs another live pass. |
| Dependencies | Node.js on the Mac and the bundled Core inside `ContextBridge.app`. |
| Acceptance criteria | Repeated launches reuse one healthy Core. A stale or reused pid with a closed port starts a new Core. A foreign listener is reported and left alone. The user does not start a terminal process for normal use. |
| Automated tests | Lifecycle decision tests cover the stale-pid start case. The MCP test covers a Core that returns after the proxy has started waiting. |
| Live integration | 2026-12-20: rebuilt app showed a window, reused a healthy Core on loopback, listed projects, and reported ChatGPT, Cursor, and Claude Desktop as detected. Store migration became 6. |
| Remaining blockers | Accessibility is still untrusted after the ad-hoc rebuild. This Mac has no signing identity. Live MCP configs still point at the checkout until the person approves a change. |

## P0 — Project management

| Field | Record |
| --- | --- |
| Priority | P0 |
| Current implementation | Create, rename, archive, restore, list, search in the macOS sidebar, and per-project memory exist. Duplicate names are allowed. Creating a project does not create an MCP credential. |
| Required improvements | Live check of restore and search in the running app. |
| Dependencies | Store and loopback API. |
| Acceptance criteria | Persistence across Core restart. Invalid names rejected. Archive and restore work. Two projects with the same name stay isolated. A new project is absent from every existing credential. |
| Automated tests | `packages/core/test/projects.test.ts` covers invalid names, duplicate-name isolation, persistence, archive, restore, credential isolation, and HTTP restore. |
| Live integration | 2026-12-20: the running app listed existing projects, including archived ones, and showed Search, Restore, Archive, Rename, and Create. Restore stayed disabled for an open project. |
| Remaining blockers | None for the local workflow. |

## P0 — External conversation integration

| Field | Record |
| --- | --- |
| Priority | P0 |
| Current implementation | The app can open documented new-chat links and store a pasted ChatGPT or Claude Desktop link. Invalid links are refused. Cursor has no conversation id. Bindings start `unverified` until the person confirms them. A second binding of the same conversation in the same project is refused. Continue reopens a linked chat where a documented link exists. |
| Required improvements | Live reopen of a pasted conversation id. Detect a stale stored link after the application reports that the chat is gone. |
| Dependencies | Documented URL schemes only. No private APIs, cookies, or conversation databases. |
| Acceptance criteria | A binding is project-scoped and unique per application link. Reopening uses the stored link. Unsupported naming and Cursor reopen stay documented as unsupported. |
| Automated tests | Binding create, confirm, remove, invalid-link refusal, and Cursor refusal of a conversation id are tested. |
| Live integration | 2026-12-18: new-chat links opened; no named conversation was confirmed; reopening was not attempted. |
| Remaining blockers | Live reopen needs the applications open and a pasted conversation id. Cursor has no documented reopen link. |

## P0 — MCP integration

| Field | Record |
| --- | --- |
| Priority | P0 |
| Current implementation | Streamable HTTP MCP, stdio proxy, per-client credentials, twelve tools. Authenticated requests are recorded without tokens or message text. Diagnostics derive MCP state from that record. Initialize tells the client to call `get_active_session` and then `get_project_context`. |
| Required improvements | Live confirmation that a client uses the initialize instructions without a custom prompt. ChatGPT remains unverified until a real tool call. |
| Dependencies | Existing Core MCP server. No separate gateway. |
| Acceptance criteria | A credentialed `initialize` or `tools/call` is recorded for that client. Diagnostics distinguish recorded activity from a running process. ChatGPT stays unverified until observed. |
| Automated tests | Handshake recording, token absence, and initialize instructions are tested. |
| Live integration | 2026-12-21: after Claude Desktop was quit and reopened, it called `get_project_context` and the Core recorded the retrieval. Cursor connectivity remains verified. ChatGPT: no tool call. |
| Remaining blockers | ChatGPT MCP configuration needs approval before a live attempt. |

## P0 — Cross-application memory interoperability

| Field | Record |
| --- | --- |
| Priority | P0 |
| Current implementation | Sessions, approval, and MCP retrieval work in automated tests, including both transfer directions with source and approval status. |
| Required improvements | Keep the live evidence. ChatGPT remains clipboard-only. |
| Dependencies | Working MCP or an explicit clipboard fallback, plus destination credential scope. |
| Acceptance criteria | Destination output contains the marker. Session is closed or revoked afterward. Manual import, MCP retrieval, clipboard delivery, insertion, and submission stay distinct. |
| Automated tests | `memory.test.ts` transfers approved memory from Claude Desktop to Cursor and back, then closes both sessions. |
| Live integration | 2026-12-21: Claude Desktop retrieved the Cursor marker with `sourceClient: cursor` and `authorizationStatus: approved`. The earlier Claude-to-Cursor leg was verified on 2026-12-20. The reverse-transfer session was closed afterward. |
| Remaining blockers | ChatGPT remains clipboard-only. |

## P1 — Memory capture and management

| Field | Record |
| --- | --- |
| Priority | P1 |
| Current implementation | Clipboard and manual capture, MCP drafts, approval API, draft listing, search, provenance, pin. Session capture stores a draft only for a confirmed binding on an active session, and stops after close, revoke, expiry, or binding removal. The macOS Memory pane lists drafts and can approve them. |
| Required improvements | Live approval in the running app. Keep automatic capture off until a bound window can be read. |
| Dependencies | Approval API. |
| Acceptance criteria | A draft is visible, stays unshared, and becomes approved only after an explicit action. Original text is unchanged. Capture stops when authorization ends. |
| Automated tests | Draft invisibility, listing, approval, and capture refusal after revoke are tested. |
| Live integration | Claude Desktop draft approval was done through the API. The macOS Approve control has not been live-tested. |
| Remaining blockers | Automatic capture cannot read chat text. |

## P1 — Context retrieval and delivery

| Field | Record |
| --- | --- |
| Priority | P1 |
| Current implementation | Manual, recent, and on-demand modes. Preview, byte limit, omitted ids, FTS search. `get_active_session` returns ids and project names and does not activate a session. Session reads report whether retrieval was recorded. |
| Required improvements | Live check that a client sees the project name and the empty-state instruction. |
| Dependencies | MCP tools. |
| Acceptance criteria | A client can find the active session without guessing. Empty state names the user action. No automatic activation. Availability is not shown as retrieval. |
| Automated tests | Project name, empty-state wording, and retrieval status are tested. |
| Live integration | 2026-12-20: Cursor `get_active_session` returned the project name, and `get_project_context` returned the authorized text. |
| Remaining blockers | None for Cursor retrieval of an active session. |

## P1 — Agent governance and security

| Field | Record |
| --- | --- |
| Priority | P1 |
| Current implementation | Loopback bind, dashboard token, hashed MCP credentials, project and client scope, session expiry, revoke, privacy scan, packet grants separate from memory sessions. Handshake records omit tokens. The stdio proxy turns a Core `401` or `403` into a JSON-RPC error. |
| Required improvements | Keep packet grants from reading session memory. Continue isolation tests as features change. |
| Dependencies | Existing auth paths. |
| Acceptance criteria | Foreign credentials, projects, sessions, drafts, expired and revoked sessions are refused. |
| Automated tests | Broad coverage in `mcp.test.ts` and `memory.test.ts`. Creating a project does not widen an existing credential. The stdio refusal is asserted in `mcp.test.ts`. |
| Live integration | 2026-12-20: Cursor observed `SESSION_INACTIVE`, `SESSION_EXPIRED`, `PROJECT_SCOPE`, `NOT_APPROVED`, and a credential refusal after revocation. |
| Remaining blockers | None for these Cursor checks. ChatGPT governance is unobserved. |

## P1 — User experience

| Field | Record |
| --- | --- |
| Priority | P1 |
| Current implementation | The app opens on Work: select a project, choose the application, and continue. Work shows the conversation, selected memory, authorization, and retrieval status. Technical diagnostics stay in Settings. Session and binding lists use application names. |
| Required improvements | Live window check of the rebuilt Work pane. |
| Dependencies | The API work above. |
| Acceptance criteria | The main path is Select Project → Choose Your AI → Continue Working. |
| Automated tests | No SwiftUI tests. API behavior is covered in Core tests. |
| Live integration | 2026-12-21: the rebuilt Work pane showed project `test 1`, the selected application, conversation status, selected approved memory, and that no session was active. Settings held the diagnostics. Continue was not pressed. |
| Remaining blockers | Accessibility remains untrusted, so conversation capture was not attempted. |

## P2 — Adapter architecture

| Field | Record |
| --- | --- |
| Priority | P2 |
| Current implementation | Adapter reports for ChatGPT, Cursor, and Claude Desktop. MCP state is derived from recorded activity. |
| Required improvements | Do not add more applications yet. |
| Dependencies | Handshake recording. |
| Acceptance criteria | Each adapter still declares detection, conversation, MCP, retrieval, capture, and delivery separately. |
| Automated tests | Adapter declarations are asserted in memory tests. |
| Live integration | See the capability matrix. |
| Remaining blockers | None for the declaration model. |

## External blockers that do not stop other work

- ChatGPT MCP config: needs approval before editing an external application config.
- Live MCP configs still point at the checkout. Switching them to the installed runtime needs approval.
- Accessibility capture: this Mac has no signing identity, the current build is ad-hoc, and the grant is not currently trusted. Clipboard import remains the fallback.
- Public Pages publish, merge to `main`, and history rewrite: need explicit approval.
