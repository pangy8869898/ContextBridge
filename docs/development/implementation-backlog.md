# Implementation backlog

This is the persistent development backlog. Automated results and live results stay separate. Tokens, credential ids, session ids, hashes, and machine paths are omitted.

Last update: 2026-12-23. Branch `cursor/workspace-redesign`. Read `git log` for the newest commit. The suite is 115 tests. Display version is v0.1.0-alpha.8, and that build is installed. That version is not a release. Installing alpha.8 does not mean product acceptance has passed. Accessibility remains required. Alpha.8 is not complete until actual Cursor and Claude applications demonstrate authorized memory exchange.

Current task map: P0.1 audit is complete at `9f70609` plus the later working tree. P0.2 Accessibility remains blocked on a user grant; Recheck on the installed copy still reported permission required, and this Mac has no signing identity. P0.3 live transfers stay blocked until that grant changes. P0.4 ChatGPT Project creation is user-assisted: the installed app has Add new project and a Create project dialog, and ContextBridge can open that dialog and fill the name. It does not press Create project. P0.5 binding remains a stored name plus an optional conversation link. P0.6 Cursor folder association is partially verified; Agent conversation association is unsupported. P0.7 restoration is partial. The alpha.5 first launch restored the selected project's stored ChatGPT association by opening ChatGPT; named-project selection still needs Accessibility. P0.8 and P0.9 installed transfers are blocked. P0.10 live retrieval is not demonstrated. P0.11 switching is partial. P0.12 regressions continue. P0.13 version metadata and About are implemented, covered by the version check, and shown on the installed v0.1.0-alpha.6 copy. P0.14 acceptance is not complete. Resume from `docs/development/continuation-checkpoint.md`.

The older P0.1–P0.12 rows below keep their original evidence. Do not treat those older completions as the new P0.8–P0.14 live tests.

Priorities: P0 is a core product requirement or blocking failure. P1 is reliability, recovery, usability, or integration. P2 is not required for the initial product.

## P0.1 — Audit the current repository and establish the latest verified baseline

| Field | Record |
| --- | --- |
| Task ID | P0.1 |
| Priority | P0 |
| Product acceptance criterion | Baseline for A–G |
| Current status | Complete |
| Dependencies | None |
| Implementation approach | Inspect branch, working tree, recent commits, installed app, Core, ChatGPT, Cursor, signing, and current docs. |
| Validation requirements | Record what is implemented, what was live-tested, and what remains blocked. |
| Evidence | 2026-12-22: branch `cursor/workspace-redesign` at `1a370c4`. Working tree was clean. Installed app `~/Applications/ContextBridge.app`, bundle `dev.contextbridge.macos`, ad-hoc signed. Core health reported migration 10. ChatGPT and Cursor were installed and running. This Mac had no codesigning identity. |
| Relevant commit | `1a370c4` |
| Remaining limitations | Installed-app Accessibility was not trusted. Native project orchestration was not implemented. |
| Next action | None |

## P0.2 — Resolve installed-app Accessibility testing and installation reliability

| Field | Record |
| --- | --- |
| Task ID | P0.2 |
| Priority | P0 |
| Product acceptance criterion | B, permission recovery |
| Current status | Blocked on user grant and signing identity. Independent reliability work continued. |
| Dependencies | A stable installed copy. User Accessibility grant. A signing identity would keep that grant across rebuilds. |
| Implementation approach | Keep one installed copy. Recheck Accessibility when the app becomes active. Avoid extra rebuilds. Replace plain sidebar buttons that crashed on Accessibility press. |
| Validation requirements | Missing permission is reported. Recheck does not change the system setting. A rebuild is batched. |
| Evidence | 2026-12-22: `security find-identity -p codesigning -v` reported no identities. The installed copy was ad-hoc. An Accessibility press of the Settings sidebar button crashed the installed app with a null dereference in SwiftUI button handling. After the sidebar style change, the same press left the rebuilt app running. Accessibility remained required. |
| Relevant commit | `d00f3b5` |
| Remaining limitations | This Mac has no signing identity. Rebuilding the ad-hoc copy can drop Accessibility. The app cannot grant the permission itself. |
| Next action | After the batched install, ask the person to grant Accessibility to the current `~/Applications` copy, then live-test transfers. |

## P0.3 — Investigate actual native ChatGPT Project creation and project navigation

| Field | Record |
| --- | --- |
| Task ID | P0.3 |
| Priority | P0 |
| Product acceptance criterion | A |
| Current status | Complete as investigation. Automatic ChatGPT Project creation is unsupported. |
| Dependencies | Official ChatGPT documentation and the installed ChatGPT app. |
| Implementation approach | Inspect official deep links, Projects documentation, and the live ChatGPT window. Do not create or modify a ChatGPT project in the person's account. |
| Validation requirements | Distinguish a ChatGPT project, a local folder project, and a conversation. Do not treat a new chat as project creation. |
| Evidence | Official ChatGPT commands document `codex://threads/new`, `codex://threads/<id>`, and `codex://new?path=` for a local workspace chat. No ChatGPT Project deep link is documented. The project picker shortcut is Command-Option-Shift-O. The live ChatGPT window showed a Projects section. Existing account projects were left unchanged. ChatGPT Accessibility often exposed only a sparse window tree. |
| Relevant commit | `d00f3b5` |
| Remaining limitations | ContextBridge cannot create a ChatGPT project through a documented API or deep link. A project name is not a project id. |
| Next action | Use the shortest user-assisted bind: the person creates or opens the ChatGPT project, then types its exact name. |

## P0.4 — Implement reliable ChatGPT Project and conversation binding

| Field | Record |
| --- | --- |
| Task ID | P0.4 |
| Priority | P0 |
| Product acceptance criterion | A |
| Current status | Implemented, not live-tested on the installed app |
| Dependencies | P0.3. Existing `workspaces` and `conversation_bindings` tables. |
| Implementation approach | Store a ChatGPT project as `name:<exact name>`. Store a conversation only from a pasted `codex://threads/<id>` link. Refuse the same conversation on another open project. |
| Validation requirements | Persistence, isolation, and a UI that does not treat a project name as a conversation id. |
| Evidence | Automated: `packages/core/test/projects.test.ts` stores two ChatGPT project names, refuses a thread-shaped project ref, and refuses the same conversation on a second open project. |
| Relevant commit | `d00f3b5` |
| Remaining limitations | ChatGPT still does not expose a project id or thread id through Accessibility. Binding remains user-assisted. |
| Next action | Live-test Open ChatGPT after Accessibility is granted. Disposable names are already associated. |

## P0.5 — Implement Cursor workspace and Agent conversation association

| Field | Record |
| --- | --- |
| Task ID | P0.5 |
| Priority | P0 |
| Product acceptance criterion | A |
| Current status | Workspace association implemented. Agent conversation association unsupported. |
| Dependencies | Cursor CLI inside Cursor.app. An existing folder chosen by the person. |
| Implementation approach | Store an absolute Cursor folder path. Open that folder with the Cursor CLI. Do not invent an Agent conversation id. |
| Validation requirements | Two projects cannot share one Cursor folder. Restart restores the stored association. |
| Evidence | Automated isolation and persistence tests. Cursor CLI help documents opening a folder path. Cursor still documents no conversation reopen link. |
| Relevant commit | `d00f3b5` |
| Remaining limitations | Cursor Agent conversation association is unsupported. Opening a folder is not proof that the intended Agent chat is showing. |
| Next action | None for folder open. Agent conversation association remains unsupported. |

## P0.6 — Implement project orchestration and restoration

| Field | Record |
| --- | --- |
| Task ID | P0.6 |
| Priority | P0 |
| Product acceptance criterion | A, F |
| Current status | Partially live-tested. Cursor folder restore works. ChatGPT named-project selection is blocked on Accessibility. |
| Dependencies | P0.4, P0.5 |
| Implementation approach | After create, offer Connect applications. Open ChatGPT and Open Cursor restore the stored associations. The first launch and later project switches restore those associations. Send to Cursor opens the associated Cursor folder first. Return to ChatGPT reopens the linked conversation, or the associated ChatGPT project when no conversation is linked. |
| Validation requirements | Creating a ContextBridge project does not claim to create a ChatGPT project. Switching is more than a database selection. |
| Evidence | Source checks in `tests/native-handoff.test.ts`. Automated association persistence. 2026-12-22 installed-app check: switching two disposable projects restored distinct Cursor folder titles. ChatGPT came forward. The named ChatGPT project was not selected because Accessibility was required. After the alpha.5 install, the first launch kept the selected project and opened ChatGPT for its stored project name. Accessibility was still required, so the named project was not selected. |
| Relevant commit | `e31b344` |
| Remaining limitations | ChatGPT project selection needs Accessibility and an exact visible name. No ChatGPT conversation link was stored on the disposable projects. |
| Next action | After Accessibility is granted, retest Open ChatGPT against the associated project name. |

## P0.7 — Validate installed-app ChatGPT-to-Cursor communication

| Field | Record |
| --- | --- |
| Task ID | P0.7 |
| Priority | P0 |
| Product acceptance criterion | C |
| Current status | Blocked on Accessibility |
| Dependencies | P0.2, P0.6 |
| Implementation approach | Keep the existing capture, insert, verify, and receipt path. Never press Send. |
| Validation requirements | Installed-app Send to Cursor inserts the complete latest ChatGPT response and records a receipt. |
| Evidence | 2026-12-21 trusted insertion code was verified. Installed-app menu-bar Send to Cursor then refused because Accessibility was `permission_required`. |
| Relevant commit | `1a370c4` |
| Remaining limitations | Installed-app insertion has not succeeded. |
| Next action | After Accessibility is granted to the current installed copy, run Send to Cursor. |

## P0.8 — Validate installed-app Cursor-to-ChatGPT communication

| Field | Record |
| --- | --- |
| Task ID | P0.8 |
| Priority | P0 |
| Product acceptance criterion | D |
| Current status | Blocked on Accessibility |
| Dependencies | P0.7 |
| Implementation approach | Capture the latest Cursor report, restore the originating ChatGPT conversation, insert, verify, and keep the result as a draft. |
| Validation requirements | The report returns only to the originating conversation. Send is not pressed. |
| Evidence | 2026-12-21 trusted return path was verified in a live check of the same insertion code. Installed-app Return to ChatGPT was not completed after the Accessibility refusal. |
| Relevant commit | `1a370c4` |
| Remaining limitations | Installed-app return has not succeeded. |
| Next action | After P0.7, run Return to ChatGPT on the same disposable task. |

## P0.9 — Validate shared memory retrieval and task-result continuity

| Field | Record |
| --- | --- |
| Task ID | P0.9 |
| Priority | P0 |
| Product acceptance criterion | E |
| Current status | Automated path verified. Live ChatGPT–Cursor retrieval not tested on the current installed runtime. |
| Dependencies | Cursor MCP toggle. ChatGPT MCP remains unavailable without a config edit. |
| Implementation approach | Keep drafts, approval, isolation, and retrieval distinct from availability. |
| Validation requirements | An authorized client retrieves approved memory. SQLite presence is not retrieval. |
| Evidence | Earlier Cursor retrieval was verified on 2026-12-20. On 2026-12-21 Cursor had not started the installed-runtime proxy. ChatGPT has recorded no tool call. |
| Relevant commit | `1a370c4` |
| Remaining limitations | Live retrieval of the current ChatGPT–Cursor projects still needs a Cursor MCP reload. ChatGPT remains clipboard-only. |
| Next action | Continue independent work. Ask for the Cursor MCP toggle only when live retrieval is the remaining blocker. |

## P0.10 — Validate repeated switching between two isolated projects

| Field | Record |
| --- | --- |
| Task ID | P0.10 |
| Priority | P0 |
| Product acceptance criterion | F |
| Current status | Partially verified. Cursor folder switching, association persistence, and distinct draft memory were observed. ChatGPT conversation restore remains unfinished. |
| Dependencies | P0.6, P0.2 |
| Implementation approach | Create two disposable ContextBridge projects with distinct ChatGPT names, conversations, Cursor folders, and memory. Switch repeatedly. Restart the app and Core. |
| Validation requirements | Correct restoration, no cross-project leakage, no duplicate native projects, persistence after restart. |
| Evidence | 2026-12-22 installed-app check: disposable projects `CB switch A 2026-12-22` and `CB switch B2 2026-12-22` stored distinct ChatGPT project names and distinct home-directory Cursor folders. Repeated switches restored the matching Cursor folder title. After an app and Core restart, associations remained. Distinct typed drafts stayed on their own projects after switching. No ChatGPT project was created. No conversation link was stored. An earlier disposable B project received an accidental clipboard import and was archived. |
| Relevant commit | `347c7d8` |
| Remaining limitations | ChatGPT named-project selection needs Accessibility. Cursor Agent conversation restore is unsupported. Draft memory is not approved memory and is not retrieval. |
| Next action | After Accessibility is granted, retest ChatGPT project selection. |

## P0.11 — Fix discovered blocking defects and add regression coverage

| Field | Record |
| --- | --- |
| Task ID | P0.11 |
| Priority | P0 |
| Product acceptance criterion | B, G |
| Current status | In progress |
| Dependencies | Live checks |
| Implementation approach | Fix root causes. Add regression tests. Do not weaken existing tests. |
| Validation requirements | The sidebar Accessibility crash does not recur. Association isolation stays covered. |
| Evidence | 2026-12-22 crash report: Accessibility press of a plain Settings button. Sidebar buttons now use the borderless style. After the rebuild, the same press left the app running. A first Open ChatGPT check activated ChatGPT Classic; destination lookup now prefers the newer ChatGPT app, and the retest activated that app. The folder picker later opened on the home directory. |
| Relevant commit | `30adc0f` |
| Remaining limitations | Installed-app transfers remain blocked on Accessibility. |
| Next action | After the Accessibility grant, live-test Send to Cursor and Return to ChatGPT. |

## P0.12 — Complete the product acceptance audit

| Field | Record |
| --- | --- |
| Task ID | P0.12 |
| Priority | P0 |
| Product acceptance criterion | A–G |
| Current status | Not complete |
| Dependencies | P0.7 through P0.11 |
| Implementation approach | Record each criterion in `docs/validation/product-acceptance.md` with one allowed status and concrete evidence. |
| Validation requirements | Do not declare completion while critical criteria remain unmet. |
| Evidence | The acceptance page records live Cursor folder switching and restart persistence. Installed-app transfers and ChatGPT named-project selection remain blocked or unfinished. |
| Relevant commit | `30adc0f` |
| Remaining limitations | Installed-app transfers, live memory retrieval, and ChatGPT conversation restore are unfinished. |
| Next action | Continue P0 work. Do not declare Alpha ready. |

## P1 — Reliability, recovery, and usability

| Field | Record |
| --- | --- |
| Task ID | P1.1 |
| Priority | P1 |
| Product acceptance criterion | B, permission recovery |
| Current status | Partial |
| Dependencies | P0.2 |
| Implementation approach | Recheck Accessibility on become-active. Keep Core updates separate from native rebuilds. |
| Validation requirements | Returning from System Settings updates the permission banner without a prompt loop. |
| Evidence | Become-active recheck is implemented in source. Live recheck after a grant has not been observed. |
| Relevant commit | `d00f3b5` |
| Remaining limitations | No signing identity. |
| Next action | After the user grant, confirm Recheck and become-active both report trusted. |

## P1.3 — Keep project switching and management tools on the main window

| Field | Record |
| --- | --- |
| Task ID | P1.3 |
| Priority | P1 |
| Product acceptance criterion | F, G |
| Current status | Installed. Capture save and distinct drafts were live-tested. Settings focus was improved after a failed first install. |
| Dependencies | P0.6 |
| Implementation approach | Raise the ContextBridge window when Settings opens management tools. Restore native associations when the menu bar switches projects and the main window is closed. Show Save typed text as draft above the capture editor. |
| Validation requirements | Open management tools does not leave the sheet behind Settings. A closed main window still restores Cursor on a menu-bar switch. A typed draft can be saved without importing the clipboard. |
| Evidence | 2026-12-22 live check: Save typed text as draft was visible and stored distinct drafts on the two disposable projects. After the focus fix, Open management tools left the Settings window occluded and the management sheet was present on the ContextBridge window. With the main window closed, menu-bar Switch Project restored the Cursor folder for the selected disposable project. The suite remained 104 tests. |
| Relevant commit | `1ca97c7` |
| Remaining limitations | ChatGPT named-project selection still needs Accessibility. |
| Next action | None for this usability fix. |

## P1.4 — Separate account identity from native application connection

| Field | Record |
| --- | --- |
| Task ID | P1.4 |
| Priority | P1 |
| Product acceptance criterion | Connections, honest capability disclosure |
| Current status | Installed as v0.1.0-alpha.6. Live Connections UI was observed on alpha.6. Native account session verification is implemented. |
| Dependencies | Official provider documentation. Existing native ChatGPT and Cursor adapters. Accessibility for native session inspection. |
| Implementation approach | Keep third-party OAuth unavailable. Inspect native menus and sign-in controls when Accessibility is trusted. Report application, account session, native control, MCP, and shared memory separately. Refuse Signed in without a reliable native indicator. |
| Validation requirements | No Connect Account button. A running application is not reported as signed in. A recorded handshake is not account authentication. Automated tests pass. The installed window title, About, and diagnostics show the same version. |
| Evidence | The suite is 108 tests. The installed window title was ContextBridge v0.1.0-alpha.6. About showed version v0.1.0-alpha.6, bundle version 0.1.0, build 6, and bundle identifier `dev.contextbridge.macos`. Advanced diagnostics included the same display version. Connections showed independent statuses. Installed ChatGPT, Cursor, and Claude account sessions were Verification unavailable because Accessibility was required. A trusted live probe classified ChatGPT as Signed in from the application-menu Log Out control. Cursor and Claude stayed Not verified. |
| Relevant commit | `42b503b` |
| Remaining limitations | Installed ContextBridge still needs Accessibility before it can inspect native account sessions. Cursor and Claude still lack a verified native session indicator. ChatGPT named-project selection still needs Accessibility. |
| Next action | After Accessibility is granted, recheck installed account-session inspection and continue live transfers. |

## P1.2 — Make Cursor folder association unambiguous

| Field | Record |
| --- | --- |
| Task ID | P1.2 |
| Priority | P1 |
| Product acceptance criterion | A, G |
| Current status | Installed and live-tested. |
| Dependencies | P0.5 |
| Implementation approach | Show the parent folder with the chosen Cursor folder. Start the picker from the current draft, the stored folder, the last picker directory, or the home directory. |
| Validation requirements | A parent folder such as a semester directory is not shown as only that parent name. The picker does not open on an unrelated default folder when a previous choice exists. |
| Evidence | 2026-12-22 live check: the picker opened on the home directory. The Connect sheet and, after the later install, the project window showed the parent with the chosen folder. Automated folder-label and picker-start checks passed. |
| Relevant commit | `347c7d8` |
| Remaining limitations | macOS may still ask for Desktop folder access when the chosen folder is on the Desktop. |
| Next action | None. |
