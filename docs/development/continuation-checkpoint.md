# Continuation checkpoint

Last update: 2026-12-22. Branch `cursor/workspace-redesign`. Read `git log` for the newest commit. Evidence commit `f4414e0`. Notice-fix commit `1517d3c`. Display version `v0.1.0-alpha.1`. The product is not Alpha-ready.

## What is true

- The installed app is `~/Applications/ContextBridge.app`, bundle `dev.contextbridge.macos`, display version `v0.1.0-alpha.1`, ad-hoc signed. The window title and Settings → About showed that version. Recheck still reported Accessibility permission required. This Mac has no codesigning identity. Do not rebuild that copy only to change the displayed version while a live transfer is pending.
- ChatGPT and Cursor were running. The installed ChatGPT sidebar has Projects and Add new project. The Create project dialog asks for a name, source folders, and a project device. The dialog was closed. No ChatGPT project was created. Official commands still have no Project deep link. `codex://space` is a Space page.
- A ChatGPT project name is not a project id. A conversation window still exposed no thread id. ContextBridge can open the Create project dialog and fill the name. It does not press Create project.
- Two disposable ContextBridge projects already store distinct ChatGPT names and distinct Cursor folders. Cursor folder restore and distinct drafts were observed. ChatGPT named-project selection and installed-app transfers remain blocked on Accessibility.
- The automated suite is 107 tests, including the account-capability and provider-capability checks. A passing suite is not installed-app transfer proof.
- After the notice-fix install, the project window kept one Accessibility banner. Disposable associations and the distinct draft remained.
- Account integration research is in `docs/research/account-integration-capabilities.md`. Official third-party account authentication is unavailable to ContextBridge. The source tree now has Accounts, onboarding, and concise project statuses. The installed app was not rebuilt.

## Next independent work

1. If Accessibility is still missing, do not repeat Send to Cursor or Return to ChatGPT.
2. Keep ChatGPT project creation user-confirmed. Do not press Create project, and do not treat a matching name as identity.
3. Do not rebuild the installed app only to preview Accounts while Accessibility-dependent live transfers remain pending.
4. After a genuine Accessibility grant on the current installed copy, run the disposable project live tests before installing the Accounts interface.

## User actions still required

- Grant Accessibility to the current `~/Applications/ContextBridge.app` copy, then press Recheck.
- A signing identity is unavailable, so a rebuild can drop that grant.
- Live Cursor memory retrieval still needs the Cursor MCP server enabled by the person.
- A Desktop-folder prompt was left unanswered. Do not grant or deny it from an agent.
