# Continuation checkpoint

Last update: 2026-12-22. Branch `cursor/workspace-redesign`. Read `git log` for the newest commit. Display version `v0.1.0-alpha.5`. The product is not Alpha-ready.

## What is true

- The installed app is `~/Applications/ContextBridge.app`, bundle `dev.contextbridge.macos`, display version `v0.1.0-alpha.5`, build 5, ad-hoc signed. There is one installed copy. The running executable belongs to that installed bundle. The window title, Settings → About, and Advanced diagnostics showed that version. Recheck still reported Accessibility permission required. This Mac has no codesigning identity.
- ChatGPT and Cursor were running. The installed ChatGPT sidebar has Projects and Add new project. The Create project dialog asks for a name, source folders, and a project device. The dialog was closed. No ChatGPT project was created. Official commands still have no Project deep link. `codex://space` is a Space page.
- A ChatGPT project name is not a project id. A conversation window still exposed no thread id. ContextBridge can open the Create project dialog and fill the name. It does not press Create project.
- Existing user projects remained. Disposable projects stayed in the Development section. ChatGPT named-project selection and installed-app transfers remain blocked on Accessibility.
- The automated suite is 107 tests, including the account-capability and provider-capability checks. A passing suite is not installed-app transfer proof.
- Account integration research is in `docs/research/account-integration-capabilities.md`. Official third-party account authentication is unavailable to ContextBridge. The installed Accounts page reports account authentication as unavailable and does not show Connect Account. A running application is not a connected account.
- On the installed Accounts page, ChatGPT Local MCP is Unsupported. Cursor native connection shows Permission required while Accessibility is missing. Cursor Local MCP shows Connected from a recorded handshake, and shared memory remains Available. A handshake is not a native application connection.
- After the alpha.5 launch, the selected project remained. That project had a stored ChatGPT project name. The first launch opened ChatGPT and reported that Accessibility is required to select the associated project. A project name is still not a project id.

## Next independent work

1. If Accessibility is still missing, do not repeat Send to Cursor or Return to ChatGPT.
2. Keep ChatGPT project creation user-confirmed. Do not press Create project, and do not treat a matching name as identity.
3. After a genuine Accessibility grant on the current installed copy, run the disposable project live tests.
4. Continue independent Accounts and project-window work that does not require Accessibility.

## User actions still required

- Grant Accessibility to the current `~/Applications/ContextBridge.app` copy, then press Recheck. After a rebuild, remove any old ContextBridge entry, add this copy, turn it on, then recheck.
- A signing identity is unavailable, so a rebuild can drop that grant.
- Live Cursor memory retrieval still needs the Cursor MCP server enabled by the person.
- A Desktop-folder prompt was left unanswered. Do not grant or deny it from an agent.
