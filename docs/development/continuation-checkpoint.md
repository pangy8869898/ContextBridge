# Continuation checkpoint

Last update: 2026-12-23. Branch `cursor/workspace-redesign`. Read `git log` for the newest commit. Display version `v0.1.0-alpha.7`. The product is not Alpha-ready. Alpha.8 is not complete.

## What is true

- The installed app is `~/Applications/ContextBridge.app`, bundle `dev.contextbridge.macos`, display version `v0.1.0-alpha.7`, build 7, ad-hoc signed. The window title showed that version. Recheck still reported Accessibility permission required. This Mac has no codesigning identity.
- SQLite remains the authoritative memory store. The Core now has `SqliteFtsProvider`, layered context construction, and confirmed memory deletion. MemPalace stays in `experiments/mempalace-integration/` as a derived index. On the synthetic set, MiniLM retrieval beat FTS5 on semantic and cross-language queries. Unscoped MemPalace search leaked another project's records.
- ChatGPT and Cursor were running. The installed ChatGPT sidebar has Projects and Add new project. The Create project dialog asks for a name, source folders, and a project device. The dialog was closed. No ChatGPT project was created. Official commands still have no Project deep link. `codex://space` is a Space page.
- A ChatGPT project name is not a project id. A conversation window still exposed no thread id. ContextBridge can open the Create project dialog and fill the name. It does not press Create project.
- Existing user projects remained. Disposable projects stayed in the Development section. ChatGPT named-project selection and installed-app transfers remain blocked on Accessibility.
- The automated suite is 114 tests, including recall, remember, compact MCP delivery, and project isolation checks. A passing suite is not installed-app transfer proof.
- Unreleased source makes `get_project_context` return one compact L0/L1 package, adds Recall/Remember/Transfer operations, and adds a project Memory view. Those changes are not in the installed alpha.7 copy.
- Account integration research is in `docs/research/account-integration-capabilities.md`. Official third-party account authentication is unavailable to ContextBridge. Native account session verification is separate. The installed Connections page does not show Connect Account. A running application is not a signed-in account.
- On the installed Connections page, ChatGPT, Cursor, and Claude reported Account session as Verification unavailable because ContextBridge Accessibility is still required. ChatGPT Local MCP is Unsupported. Cursor native control showed Permission required while Local MCP showed Connected, MCP tool execution showed Verified, and shared memory showed Retrieval verified. Those MCP rows are not account authentication. AI functionality stayed Not verified. A stored ChatGPT project name showed Name stored.
- A trusted live probe outside the installed app found ChatGPT application-menu Log Out and classified ChatGPT as Signed in. Cursor and Claude had no reliable sign-in or sign-out control in that probe, so they stayed Not verified. Apple-menu logout is ignored. No account name, email, cookie, or token was stored.
- After the alpha.7 launch, the selected project remained. That project had a stored ChatGPT project name. A project name is still not a project id.
- Live Cursor and Claude retrieval of the new layered memory path was not demonstrated in this install. ContextBridge MCP tools were not available to this client, and application configuration was not changed.
- On 2026-12-23, Claude Desktop still had a running ContextBridge MCP process. Cursor had no running ContextBridge MCP process. No context session was active. Live authorized memory exchange was not demonstrated.

## Next independent work

1. If Accessibility is still missing, do not repeat Send to Cursor or Return to ChatGPT.
2. Keep ChatGPT project creation user-confirmed. Do not press Create project, and do not treat a matching name as identity.
3. After a genuine Accessibility grant on the current installed copy, run the disposable project live tests.
4. Continue memory work that does not require Accessibility: live Cursor and Claude retrieval of approved records, then a minimal Memory interface. Do not install Cursor hooks or change application configuration without explicit authorization.

## User actions still required

- Grant Accessibility to the current `~/Applications/ContextBridge.app` copy, then press Recheck. After a rebuild, remove any old ContextBridge entry, add this copy, turn it on, then recheck.
- A signing identity is unavailable, so a rebuild can drop that grant.
- Live Cursor memory retrieval still needs the Cursor MCP server enabled by the person.
- A Desktop-folder prompt was left unanswered. Do not grant or deny it from an agent.
