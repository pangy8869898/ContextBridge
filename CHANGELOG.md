# Changelog

All notable changes. Dates are commit dates. Live observations with real applications are recorded separately in [integration results](docs/validation/integration-results.md).

## Unreleased

## 0.1.0-alpha.8 — 2026-12-23

This identifier marks the automatic-memory interoperability development build. It is not a release. Live Cursor and Claude memory exchange is not yet demonstrated. Installing this build does not mean alpha.8 product acceptance has passed.

### Added

- **Recall, remember, and transfer.** The Core can recall compact approved memory, save a completed result as a draft, and preview a transfer package. Drafts stay unapproved until a person approves them.
- **Project Memory view.** The project page lists original memory, source application, timestamp, approval status, type, project, and provenance. Search, source filter, draft approval, eligible deletion, and context preview are available. Packet messages cannot be deleted from this view.
- **Cursor hook adapters.** `adapters/cursor/` contains uninstalled session-start and completed-response hooks. They do not change Cursor configuration.
- **Agent skills.** Project skills `contextbridge-setup`, `contextbridge-recall`, `contextbridge-remember`, and `contextbridge-transfer` tell Cursor when to retrieve authorized memory and when to save a draft. They do not activate a session.
- **Continue working.** The project page lets the person choose the destination application and authorize that project for it. MCP requests still cannot activate a session.
- **Capture policy.** A project can use automatic drafts or manual capture. Automatic drafts stay unapproved. Manual capture refuses application drafts.

### Changed

- **Compact MCP delivery.** `get_project_context` returns one L0/L1 working package. L2 is included when `query` is passed. L3 is included when `evidenceIds` is passed. Message metadata no longer repeats the full text.
- **MCP instructions.** Clients are told to retrieve authorized memory before answering project questions and to save a completed result as a draft.
- **Duplicate drafts.** Saving the same MCP draft text again returns the original record.
- **Version metadata.** The macOS app version is `v0.1.0-alpha.8`. The bundle short version stays `0.1.0`, the build is `8`, and the bundle identifier stays `dev.contextbridge.macos`.

## 0.1.0-alpha.7 — 2026-12-22

This identifier marks the memory-provider and layered-context milestone. It is not a release. Semantic retrieval is still experimental and is not the installed default.

### Added

- **Memory provider.** The Core exposes `SqliteFtsProvider` for index, update, remove, search, get, rebuild, and health. Search stays inside approved project records.
- **Layered context.** `buildProjectContext` builds L0 identity, L1 current working context, L2 query-relevant history, and L3 original evidence when requested. It does not inject the full history.
- **Delete.** An approved or draft memory record can be deleted with confirmation. Packet messages are refused. FTS rows and session grants are removed with the record.
- **MemPalace experiment.** `experiments/mempalace-integration/` indexes synthetic records only. On that tiny set, MiniLM retrieval beat SQLite FTS5 on semantic and cross-language queries. Unscoped search leaked another project's records. Authorization still happens in ContextBridge.

### Changed

- **Version metadata.** The macOS app version is `v0.1.0-alpha.7`. The bundle short version stays `0.1.0`, the build is `7`, and the bundle identifier stays `dev.contextbridge.macos`.

## 0.1.0-alpha.6 — 2026-12-22

This identifier marks native account session verification. It is not a release.

### Changed

- **Connections.** The former Accounts page is Connections. Each card reports application, account session, native control, workspace, Local MCP, MCP tool execution, shared memory, and AI functionality separately. A running application is not a signed-in account.
- **Account session.** Verify Connection inspects the native application when Accessibility is trusted. ChatGPT can report Signed in only when the application menu contains Log Out. An Apple-menu logout, avatar, window, or composer is not proof. Cursor and Claude Desktop report Not verified unless a reliable native sign-in or sign-out control is visible. CLI login is not treated as the desktop session. An MCP handshake is not consumer account authentication.
- **Honest association and memory.** A stored ChatGPT project name is Name stored. Shared memory is Retrieval verified only after a recorded retrieval. A handshake or SQLite records alone do not mark shared memory verified.
- **Version metadata.** The macOS app version is `v0.1.0-alpha.6`. The bundle short version stays `0.1.0`, the build is `6`, and the bundle identifier stays `dev.contextbridge.macos`.
- **Installed copy.** The installed macOS app at the existing `~/Applications` location reports `v0.1.0-alpha.6` in the window title, Settings → About, and diagnostics. Existing project data is kept.

## 0.1.0-alpha.5 — 2026-12-22

This identifier marks first-launch native association restore. It is not a release.

### Changed

- **First launch restore.** After the selected project loads, ContextBridge restores that project's stored ChatGPT and Cursor associations once. A later Recheck does not repeat that restore. A project with no stored association is left unchanged.
- **Version metadata.** The macOS app version is `v0.1.0-alpha.5`. The bundle short version stays `0.1.0`, the build is `5`, and the bundle identifier stays `dev.contextbridge.macos`.
- **Installed copy.** The installed macOS app at the existing `~/Applications` location reports `v0.1.0-alpha.5` in the window title, Settings → About, and diagnostics. Existing project data is kept.

## 0.1.0-alpha.4 — 2026-12-22

This identifier marks the Accounts Local MCP row. It is not a release.

### Changed

- **Local MCP.** Accounts cards show Local MCP separately from native connection. A recorded handshake can report Local MCP as Connected while native connection still reports Permission required.
- **Version metadata.** The macOS app version is `v0.1.0-alpha.4`. The bundle short version stays `0.1.0`, the build is `4`, and the bundle identifier stays `dev.contextbridge.macos`.
- **Installed copy.** The installed macOS app at the existing `~/Applications` location reports `v0.1.0-alpha.4` in the window title, Settings → About, and diagnostics. Existing project data is kept.

## 0.1.0-alpha.3 — 2026-12-22

This identifier marks the Accounts status correction. It is not a release.

### Changed

- **Cursor native connection.** A recorded MCP handshake no longer reports Cursor native connection as Connected. Native connection follows installation and Accessibility. Local MCP stays a separate capability.
- **Verify Connection.** The Accounts page shows the verification notice. A running application is still not a connected account.
- **Pending task order.** Two handoffs created in the same millisecond stay newest first. Return still refuses more than one waiting task.
- **Version metadata.** The macOS app version is `v0.1.0-alpha.3`. The bundle short version stays `0.1.0`, the build is `3`, and the bundle identifier stays `dev.contextbridge.macos`.
- **Installed copy.** The installed macOS app at the existing `~/Applications` location reports `v0.1.0-alpha.3` in the window title, Settings → About, and diagnostics. Existing project data is kept.

## 0.1.0-alpha.2 — 2026-12-22

This identifier marks the Accounts and native-connection iteration. It is not a release.

### Added

- **Account integration research.** [Account integration capabilities](docs/research/account-integration-capabilities.md) records what ChatGPT, Cursor, Claude, and Grok officially expose to a third-party application. Authentication is kept separate from authorization.
- **Accounts.** The main window now has Projects, Accounts, Activity, and Settings. Provider cards report account authentication as unavailable. They do not show a fake login button, and they do not treat a running application as a connected account.
- **First-time onboarding.** A new empty install walks through welcome, native application connection, capabilities, permissions, first project, and native associations. Existing ordinary projects skip that setup.
- **Integration layers.** Account identity, native adapters, project orchestration, and shared context are documented separately. Accessibility remains one native mechanism.

### Changed

- **Version metadata.** The macOS app version is `v0.1.0-alpha.2`. The bundle short version stays `0.1.0`, the build is `2`, and the bundle identifier stays `dev.contextbridge.macos`.
- **Project statuses.** The project window uses concise statuses. Send to Cursor and Return to ChatGPT stay disabled when Accessibility or a selected project is missing. Development projects named for disposable checks stay in a separate sidebar section.
- **Installed copy.** The installed macOS app at the existing `~/Applications` location reports `v0.1.0-alpha.2` in the window title, Settings → About, and diagnostics. Existing project data is kept.

## 0.1.0-alpha.1 — 2026-12-22

This identifier marks the current development baseline. It is not a release, and it does not mean the installed-app transfer workflow is complete.

### Added

- **Version metadata.** The macOS app version is `v0.1.0-alpha.1`. The bundle short version is `0.1.0`, the build is `1`, and the bundle identifier stays `dev.contextbridge.macos`. The window title, Settings → About, and diagnostics use that display version. The menu-bar label stays ContextBridge.
- **Guided ChatGPT project creation.** Creating a ContextBridge project can open ChatGPT's Add new project dialog and fill the project name. ContextBridge does not press Create project. A visible project name is not a project id.
- **Optional Cursor folder.** New Project can associate an existing Cursor folder. A folder is not an Agent conversation.
- **Settings → About.** Settings now includes General, Permissions, Keyboard Shortcuts, Privacy, About, and Advanced.
- **Recent Tasks.** The menu bar opens Activity as Recent Tasks.

### Changed

- **Permission notice.** A missing Accessibility grant is explained once on the project window. The ChatGPT and Cursor rows no longer repeat the same sentence. Launch no longer repeats the same recovery paragraph under the banner.
- **Interrupted tasks.** Activity tells the person when a started task has no verified delivery. Cancel remains available. Insertion is not execution.

### Earlier work included in this baseline

- **Native associations.** A ContextBridge project can store a ChatGPT project name, a ChatGPT conversation link, and a Cursor folder. Those records stay distinct. Open ChatGPT and Open Cursor restore the stored association. ChatGPT Project creation and Cursor Agent conversation binding remain unsupported or user-assisted.
- **Cursor folder picker.** The Connect sheet shows the parent folder with the chosen Cursor folder. The picker starts from the current choice, the stored folder, the last picker directory, or the home directory.
- **Project switch restore.** Switching projects from the menu bar restores the selected project's native associations even when the main window is closed. Opening management tools from Settings raises the ContextBridge window instead of leaving it behind Settings.
- **Product window.** The macOS app now opens on Projects, Activity, and Settings. The selected project shows ChatGPT and Cursor status, Send to Cursor, Return to ChatGPT, recent activity, and a shared-memory summary. Grok, Claude Desktop, WKWebView panels, and the previous management screens stay in the tree and open only from Settings → Advanced.
- **Native task lifecycle.** Schema 10 records ChatGPT–Cursor handoffs as created, delivered, awaiting execution, result captured, result returned, completed, failed, or cancelled. Copied is not delivered. Result drafts stay separate from approved project memory.
- **Menu-bar transfers.** The menu bar offers Current Project, Send to Cursor, Return to ChatGPT, Switch Project, Recent Activity, Open ContextBridge, Settings, and Quit. Configured shortcuts appear beside the transfer actions. Success and failure are posted as notifications.
- **Conversation checks.** A handoff records `thread_id` only when a supported identifier is observed. Content matching is stored as `content_fallback`.
- **Hybrid workspace.** The macOS app opens on ChatGPT and Grok official web panels plus Cursor native coordination. Claude Desktop is optional. Isolated persistent WKWebView stores keep a login the person performs in that panel. Cookies are not read. Signed-in chat is not yet verified.
- **Official conversation URLs.** ChatGPT `https://chatgpt.com/c/<id>` and Grok `https://grok.com/chat/<id>` can be stored as bindings. A window title is still refused.

- **Project restore and draft listing.** `POST /api/v1/projects/:id/restore` clears `archived_at`. Memory listing accepts `status=draft`. The macOS app can search projects, restore an archived project, and approve a draft.
- **Recorded MCP activity.** Migration 6 stores the last authenticated MCP method and tool name per client. Diagnostics and adapter MCP state are derived from that table. Tokens and message text are not stored.
- **Active session names.** `get_active_session` includes the project name. An empty list tells the client that a person must activate a session in ContextBridge.
- **Duplicate conversation bindings.** Binding the same conversation to the same project and application a second time is refused.
- **Work pane.** The macOS app opens on Select project, Choose your AI, Authorize memory, and Continue. Session and binding lists show application names instead of raw client ids.
- **Stable app copy.** `apps/macos/install-app.sh` copies the current signed bundle to `~/Applications` without signing it again.
- **Integration diagnostics.** The macOS app reports application detection, MCP configuration, process, handshake, tool discovery, credential, project authorization, active session, and retrieval as separate checks.
- **Retrieval provenance.** `get_project_context` and search results include each record's source application and approval status. Claude Desktop then retrieved the Cursor marker with those fields.
- **Installed runtime.** `contextbridge install-runtime` copies the built Core into the storage directory so MCP launchers can avoid a checkout path. It does not edit application configuration.
- **Session retrieval status.** Session reads report whether a retrieval tool has run.
- **Continue on Work.** Continue authorizes the selected memory if needed, opens a linked conversation where a link exists, and reports whether retrieval has been recorded.
- **Work persistence.** The macOS app restores the last project and application after relaunch.
- **Paste chat link.** The Chats pane can read the clipboard once into the chat-link field. Save still stores the binding.
- **Session isolation on Work.** Switching applications keeps the project selected and shows each application's own authorization. Returning to an application reuses that application's session only when the selected records still match.
- **Stale conversation links.** Migration 7 adds `stale_at`. A stale binding cannot be confirmed, attached, captured, or reopened until the link is replaced.
- **ChatGPT Continue copy.** Continue copies approved text for ChatGPT and reports that it was copied, not inserted or submitted.
- **Cursor continue rule.** `.cursor/rules/contextbridge-continue.mdc` asks Cursor to retrieve authorized memory when the person asks to continue a project.
- **Typed draft and duplicate import.** Capture can save typed text as a draft. A repeated clipboard or manual import of the same project, client, role, and text returns the original record.
- **Continue copy for every application.** Continue copies the authorized text and still reports copied, not inserted, submitted, or retrieved.

### Fixed

- **Capture actions.** Save typed text as draft is shown above the capture editor, so a draft can be saved without scrolling past a tall text box.
- **Main window focus.** Settings → Advanced → Open management tools now raises the ContextBridge window and orders Settings behind it.

- **Stale Core pid.** A live recorded pid with a closed port no longer blocks Core startup. The macOS app waits for health after it starts a Core and reports a recovery action if health never arrives. Closing the last window ends the app.
- **Revoked MCP credential over stdio.** A `401` or `403` from the Core is returned to the stdio client as a JSON-RPC error. Cursor previously timed out after a credential was revoked.
- **Unreachable Core over stdio.** If loopback refuses the connection, the proxy retries briefly, then returns a JSON-RPC error instead of leaving the client waiting.
- **Invalid conversation links.** ChatGPT and Claude Desktop bindings refuse a link that does not match the documented form. Cursor bindings cannot store a conversation id.
- **Stale Claude MCP log.** A 2026-12-18 Claude log line is no longer shown as a current handshake when the MCP process is not running.
- **Runtime self-upgrade.** `install-runtime` stages the new copy before replacing the installed runtime, so an upgrade started from that runtime does not delete its own source.
- **Cursor MCP status.** The Mac app looks for Cursor's project MCP file in the current directory, each project folder, and Cursor's recorded workspace folders. A Dock-launched app no longer reports Cursor as unconfigured merely because its working directory is not the Cursor project.
- **Core ownership after Recheck.** Recheck Core keeps saying that this app started the Core when that process is still running.
- **Main-thread host probe.** Process listing and application-config checks no longer run on the SwiftUI main actor. A large `ps` listing cannot stall the window by filling the pipe. Core requests time out after five seconds.
- **Copy after revoke.** Ending the active session clears the preview, so Copy stays disabled until a new session is active.
- **Claude Desktop support.** Client id `claude-desktop`, an adapter declaration, and Chats pane support in the macOS app for opening `claude://` links and storing a pasted chat link. A test shows that Claude Desktop sessions follow the same session boundary as Cursor sessions.
- **Showcase site.** `apps/showcase`, a React, Vite, and Tailwind product site with a browser-only simulated demo and an architecture visualization.
- **Showcase workflow.** `.github/workflows/showcase.yml` builds the site on relevant pull requests. Publishing stays a manual `workflow_dispatch` after GitHub Pages is enabled.

### Changed

- **macOS Chats pane.** The pane covers ChatGPT, Claude Desktop, and Cursor, and it opens a new conversation only when no link is saved.
- **Diagnostics and dashboard.** Diagnostics report MCP state from recorded authenticated requests. The dashboard labels the Claude Desktop client.
- **README.** The public README leads with the product headline and the four themes, and it separates verified, experimental, and planned capabilities.

## Documentation consolidation

- Documentation is consolidated into `docs/product`, `docs/architecture`, `docs/integrations`, `docs/development`, `docs/validation`, and `docs/archive`, with a single [capability matrix](docs/integrations/capability-matrix.md). The README is rewritten. This changelog is new. Historical logs are archived with machine-specific identifiers replaced by placeholders.

## 2026-12-18

- `ddb22f9`: The macOS app records a user-pasted ChatGPT link. `mcp-stdio` accepts `--token-file`, because Cursor's Agents Window does not apply `envFile`.
- `0b1095d`: Conversation bindings (`user_declared` only) and session capture into drafts (migration 5). The macOS app starts a Core only when nothing healthy is already listening.
- `a4cd0a9`: Project memory with FTS5 keyword search, drafts and approval, and context sessions with review, activation, expiry, close, and revoke (migration 4). Six session-scoped MCP tools. The SwiftUI macOS app, with clipboard import and copy.

## 2026-12-15

- `8faffcd`: Streamable HTTP MCP on the Core, with per-client, per-project credentials stored as SHA-256 hashes. Six packet tools, reply drafts, the stdio proxy, and the dashboard clipboard paste box (migration 3).
- `647eaa8`: The first Core. Packet protocol with canonical JSON and SHA-256, the SQLite store, privacy scanner, file transfers and receipts, recovery (migration 2), the CLI, the loopback HTTP API, and the dashboard.
