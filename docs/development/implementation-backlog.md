# Implementation backlog

This is the persistent development backlog. Status words match the [capability matrix](../integrations/capability-matrix.md). Automated results and live results stay separate.

Last update: 2026-12-20. Branch `cursor/local-core-and-dashboard`. The suite is 88 tests. Live Cursor retrieval and governance are recorded separately from that suite.

## P0 — Native application reliability

| Field | Record |
| --- | --- |
| Priority | P0 |
| Current implementation | The macOS app reuses a healthy Core, reports a foreign listener, and starts a bundled Core when the port is closed. A live recorded pid with a closed port is treated as stale. After starting Core, the app waits for health. A fallback window is created if SwiftUI does not show one. Process checks no longer run during view layout. |
| Required improvements | Repeated quit-and-relaunch of the same build still needs another live pass. |
| Dependencies | Node.js on the Mac and the bundled Core inside `ContextBridge.app`. |
| Acceptance criteria | Repeated launches reuse one healthy Core. A stale or reused pid with a closed port starts a new Core. A foreign listener is reported and left alone. The user does not start a terminal process for normal use. |
| Automated tests | Lifecycle decision tests cover the stale-pid start case. |
| Live integration | 2026-12-20: rebuilt app showed a window, reused a healthy Core on `127.0.0.1:47321`, listed projects, and reported ChatGPT, Cursor, and Claude Desktop as detected. Store migration became 6. |
| Remaining blockers | Accessibility is still untrusted after the ad-hoc rebuild. This Mac has no signing identity. |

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
| Current implementation | The app can open documented new-chat links and store a pasted ChatGPT or Claude Desktop link. Cursor has no conversation id. Bindings start `unverified` until the person confirms them. A second binding of the same conversation in the same project is refused. |
| Required improvements | Live reopen of a pasted conversation id. Detect a stale stored link after the application reports that the chat is gone. |
| Dependencies | Documented URL schemes only. No private APIs, cookies, or conversation databases. |
| Acceptance criteria | A binding is project-scoped and unique per application link. Reopening uses the stored link. Unsupported naming and Cursor reopen stay documented as unsupported. |
| Automated tests | Binding create, confirm, and remove are tested. |
| Live integration | 2026-12-18: new-chat links opened; no named conversation was confirmed; reopening was not attempted. |
| Remaining blockers | Live reopen needs the applications open and a pasted conversation id. Cursor has no documented reopen link. |

## P0 — MCP integration

| Field | Record |
| --- | --- |
| Priority | P0 |
| Current implementation | Streamable HTTP MCP, stdio proxy, per-client credentials, twelve tools. Authenticated requests are recorded without tokens or message text. Diagnostics derive MCP state from that record. |
| Required improvements | Live confirmation that a real Cursor or Claude Desktop call updates diagnostics on this build. ChatGPT remains unverified until a real tool call. |
| Dependencies | Existing Core MCP server. No separate gateway. |
| Acceptance criteria | A credentialed `initialize` or `tools/call` is recorded for that client. Diagnostics distinguish recorded activity from a running process. ChatGPT stays unverified until observed. |
| Automated tests | Handshake recording and token absence are tested in `projects.test.ts`. |
| Live integration | 2026-12-21: Claude Desktop was running without its ContextBridge MCP process. Config, token file, and credential were intact. Cursor connectivity remains verified. ChatGPT: no tool call. |
| Remaining blockers | Claude Desktop must be quit and reopened before its tools can return. ChatGPT MCP configuration needs approval before a live attempt. |

## P0 — Cross-application memory interoperability

| Field | Record |
| --- | --- |
| Priority | P0 |
| Current implementation | Sessions, approval, and MCP retrieval work in automated tests, including Claude Desktop to Cursor inside the store. |
| Required improvements | Live transfers with unique markers in each supported direction. |
| Dependencies | Working MCP or an explicit clipboard fallback, plus destination credential scope. |
| Acceptance criteria | Destination output contains the marker. Session is closed or revoked afterward. Manual import, MCP retrieval, clipboard delivery, insertion, and submission stay distinct. |
| Automated tests | Session boundary and approval tests exist. |
| Live integration | 2026-12-20: Cursor retrieved the approved Claude Desktop record. 2026-12-21: the reverse Claude retrieval failed because Claude had no ContextBridge tools. A fresh Claude session now holds the approved Cursor marker. |
| Remaining blockers | Claude Desktop must restart, then retrieve the Cursor marker. ChatGPT remains clipboard-only. |

## P1 — Memory capture and management

| Field | Record |
| --- | --- |
| Priority | P1 |
| Current implementation | Clipboard and manual capture, MCP drafts, approval API, draft listing, search, provenance, pin. The macOS Memory pane lists drafts and can approve them. |
| Required improvements | Live approval in the running app. Keep automatic capture off until a bound window can be read. |
| Dependencies | Approval API. |
| Acceptance criteria | A draft is visible, stays unshared, and becomes approved only after an explicit action. Original text is unchanged. |
| Automated tests | Draft invisibility, listing, and approval are tested. |
| Live integration | Claude Desktop draft approval was done through the API. The macOS Approve control has not been live-tested. |
| Remaining blockers | Automatic capture cannot read chat text. |

## P1 — Context retrieval and delivery

| Field | Record |
| --- | --- |
| Priority | P1 |
| Current implementation | Manual, recent, and on-demand modes. Preview, byte limit, omitted ids, FTS search. `get_active_session` returns ids and project names and does not activate a session. |
| Required improvements | Live check that a client sees the project name and the empty-state instruction. |
| Dependencies | MCP tools. |
| Acceptance criteria | A client can find the active session without guessing. Empty state names the user action. No automatic activation. |
| Automated tests | Project name and empty-state wording are tested. |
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
| Current implementation | The app opens on Work: select a project, choose the application, authorize memory, and continue. Session and binding lists use application names. Settings explains the Accessibility grant and the ad-hoc rebuild. |
| Required improvements | Live window check of the Work pane. |
| Dependencies | The API work above. |
| Acceptance criteria | The main path is Select Project → Choose Your AI → Authorize Context → Continue Working. |
| Automated tests | No SwiftUI tests. API behavior is covered in Core tests. |
| Live integration | 2026-12-20: the rebuilt window opened on Work, listed projects, and showed Choose your AI, authorization status, and Continue. Selecting another project was not clicked because the Mac screen was locked. |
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

- Claude Desktop reverse retrieval: quit Claude Desktop completely, reopen it, start a new chat, and submit the prepared prompt.
- ChatGPT MCP config: needs approval before editing an external application config.
- Accessibility capture: this Mac has no signing identity, the current build is ad-hoc, and the grant is not currently trusted. Clipboard import remains the fallback.
- Public Pages publish, merge to `main`, and history rewrite: need explicit approval.
