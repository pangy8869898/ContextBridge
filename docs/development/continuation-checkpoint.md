# Continuation checkpoint

Last update: 2026-12-22. Branch `cursor/workspace-redesign`. Read `git log` for the newest commit. Display version `v0.1.0-alpha.7`. The product is not Alpha-ready.

## What is true

- The source version is `v0.1.0-alpha.7`. The installed copy is replaced only after the build and install steps. Accessibility remains required until a grant is observed on the current copy. This Mac has no codesigning identity.
- SQLite remains the authoritative memory store. The Core now has `SqliteFtsProvider`, layered context construction, and confirmed memory deletion. MemPalace stays in `experiments/mempalace-integration/` as a derived index. On the synthetic set, MiniLM retrieval beat FTS5 on semantic and cross-language queries. Unscoped MemPalace search leaked another project's records.
- ChatGPT and Cursor were running. The installed ChatGPT sidebar has Projects and Add new project. The Create project dialog asks for a name, source folders, and a project device. The dialog was closed. No ChatGPT project was created. Official commands still have no Project deep link. `codex://space` is a Space page.
- A ChatGPT project name is not a project id. A conversation window still exposed no thread id. ContextBridge can open the Create project dialog and fill the name. It does not press Create project.
- Existing user projects remained. Disposable projects stayed in the Development section. ChatGPT named-project selection and installed-app transfers remain blocked on Accessibility.
- The automated suite is 108 tests, including the account-capability, provider-capability, and account-session checks. A passing suite is not installed-app transfer proof.
- Account integration research is in `docs/research/account-integration-capabilities.md`. Official third-party account authentication is unavailable to ContextBridge. Native account session verification is separate. The installed Connections page does not show Connect Account. A running application is not a signed-in account.
- On the installed Connections page, ChatGPT, Cursor, and Claude reported Account session as Verification unavailable because ContextBridge Accessibility is still required. ChatGPT Local MCP is Unsupported. Cursor native control showed Permission required while Local MCP showed Connected, MCP tool execution showed Verified, and shared memory showed Retrieval verified. Those MCP rows are not account authentication. AI functionality stayed Not verified. A stored ChatGPT project name showed Name stored.
- A trusted live probe outside the installed app found ChatGPT application-menu Log Out and classified ChatGPT as Signed in. Cursor and Claude had no reliable sign-in or sign-out control in that probe, so they stayed Not verified. Apple-menu logout is ignored. No account name, email, cookie, or token was stored.
- After the alpha.6 launch, the selected project remained. That project had a stored ChatGPT project name. A project name is still not a project id.

## Next independent work

1. If Accessibility is still missing, do not repeat Send to Cursor or Return to ChatGPT.
2. Keep ChatGPT project creation user-confirmed. Do not press Create project, and do not treat a matching name as identity.
3. After a genuine Accessibility grant on the current installed copy, run the disposable project live tests.
4. Continue independent Connections and project-window work that does not require Accessibility. Cursor and Claude Desktop still need a reliable native account-session indicator.

## User actions still required

- Grant Accessibility to the current `~/Applications/ContextBridge.app` copy, then press Recheck. After a rebuild, remove any old ContextBridge entry, add this copy, turn it on, then recheck.
- A signing identity is unavailable, so a rebuild can drop that grant.
- Live Cursor memory retrieval still needs the Cursor MCP server enabled by the person.
- A Desktop-folder prompt was left unanswered. Do not grant or deny it from an agent.
