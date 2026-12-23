# Product acceptance

This page records ChatGPT–Cursor product acceptance. Automated tests, helper checks, and live installed-app results stay separate. Tokens, credential ids, session ids, hashes, and machine paths are omitted.

Last update: 2026-12-23. Alpha.8 is installed. Live Cursor and Claude memory exchange is not demonstrated.

Statuses: VERIFIED, PARTIALLY VERIFIED, USER-ASSISTED, BLOCKED, UNSUPPORTED, NOT IMPLEMENTED, NOT TESTED.

Detected, activated, authorized, conversation identified, captured, copied, inserted, retrieved, submitted, executed, returned, and approved are different states.

## A. Native project orchestration

| Item | Status | Evidence |
| --- | --- | --- |
| ContextBridge project creation | VERIFIED | Automated project tests and earlier live disposable projects. Creating a ContextBridge project writes a local record. |
| ChatGPT Project creation | USER-ASSISTED | 2026-12-22: the installed ChatGPT app exposed Add new project and a Create project dialog. Official commands still document no Project deep link. ContextBridge can open that dialog and fill a name. It does not press Create project. No ChatGPT project was created during the inspection. |
| ChatGPT Project association | USER-ASSISTED | The person creates or opens the ChatGPT project, then types its exact name. The stored value is a name, not a project id. 2026-12-22: two disposable ContextBridge projects stored distinct ChatGPT project names. No ChatGPT project was created. |
| ChatGPT conversation association | USER-ASSISTED | A conversation is stored only from a pasted `codex://threads/<id>` link. ChatGPT Accessibility has not exposed a thread id. The disposable switch projects have no conversation link. Live reopen is NOT TESTED. |
| Open the correct ChatGPT project or conversation | PARTIALLY VERIFIED | 2026-12-22: installed-app Open ChatGPT and project switch brought the newer ChatGPT app forward. Accessibility was required, so the associated project name was not selected. A successful activation is not conversation identification. |
| Cursor workspace association | PARTIALLY VERIFIED | 2026-12-22: two disposable projects stored distinct home-directory folders. Open Cursor and later project switches restored the matching Cursor folder title. A folder title is not an Agent conversation id. |
| Cursor Agent conversation association | UNSUPPORTED | Cursor publishes no conversation id or Agent reopen link. |
| Persist associations after restart | PARTIALLY VERIFIED | 2026-12-22: after quitting and relaunching the installed app, the selected disposable project still showed its ChatGPT project name and Cursor folder. After the alpha.5 install, the first launch kept the selected ordinary project and opened ChatGPT for its stored project name. Accessibility was required, so the named ChatGPT project was not selected. |

A ContextBridge project, a ChatGPT project, a ChatGPT conversation, a Cursor workspace, and a Cursor Agent conversation are stored and described separately.

## B. Native application control

| Item | Status | Evidence |
| --- | --- | --- |
| Application detection | VERIFIED | 2026-12-22: ChatGPT and Cursor were installed and running. |
| Application activation | PARTIALLY VERIFIED | 2026-12-22: installed-app Open ChatGPT activated the newer ChatGPT app, and Open Cursor activated Cursor. The first Open ChatGPT check activated ChatGPT Classic; that destination bug was fixed and retested. |
| Supported deep links | PARTIALLY VERIFIED | ChatGPT conversation links and Cursor folder open are implemented. Live ChatGPT reopen is NOT TESTED. |
| Authorized Accessibility interactions | BLOCKED | The installed ad-hoc copy has needed a fresh Accessibility grant after rebuilds. This Mac has no signing identity. |
| Conversation restoration | NOT TESTED | Implemented for a stored ChatGPT thread link. |
| Workspace restoration | PARTIALLY VERIFIED | 2026-12-22: switching disposable projects restored distinct Cursor folder titles. |
| Correct destination identification | PARTIALLY VERIFIED | Earlier trusted insertion refused an incorrect ChatGPT conversation. Installed-app destination checks are BLOCKED on Accessibility. |
| Safe composer insertion | PARTIALLY VERIFIED | 2026-12-21 trusted insertion preserved drafts and verified readback. Installed-app insertion is BLOCKED. |
| Existing draft preservation | PARTIALLY VERIFIED | Same trusted checks. Installed-app path is BLOCKED. |
| Permission recovery | PARTIALLY VERIFIED | 2026-12-22: the installed project window showed one Accessibility banner with Open Settings and Recheck. The ChatGPT and Cursor rows did not repeat that sentence. Become-active recheck after a grant is not live-tested. |
| Application restart recovery | PARTIALLY VERIFIED | 2026-12-22: associations survived an installed-app and Core restart. After the alpha.5 install, the first launch opened ChatGPT for the selected project's stored name. Named-project selection still needs Accessibility. |
| Accessibility press stability | PARTIALLY VERIFIED | 2026-12-22: an Accessibility press of the previous installed Settings button crashed the app. After the sidebar style change, the same press left the rebuilt app running. Settings itself was not confirmed open. |

No embedded website or replacement chat interface is used for this path.

## C. ChatGPT to Cursor communication

| Item | Status | Evidence |
| --- | --- | --- |
| Identify authorized source conversation | PARTIALLY VERIFIED | A stored thread id is used when present. Otherwise a content fallback is used and is not treated as a conversation id. |
| Capture latest completed response | VERIFIED | 2026-12-21 trusted check copied the exact 1213-character ChatGPT response. |
| Associate with current project and create handoff | PARTIALLY VERIFIED | Automated handoff tests. Installed-app Send to Cursor stored no handoff while Accessibility was missing. |
| Open correct Cursor environment | NOT TESTED | Send to Cursor now opens an associated Cursor folder first. |
| Insert complete response | BLOCKED | Installed-app insertion has not succeeded. |
| Verify insertion | BLOCKED | Same installed-app limit. |
| Evidence-backed delivery receipt | PARTIALLY VERIFIED | Receipts exist. Installed-app inserted receipts are missing. |
| Message submitted | NOT IMPLEMENTED | ContextBridge never presses Send. |

Copied is not inserted. Inserted is not submitted.

## D. Cursor to ChatGPT communication

| Item | Status | Evidence |
| --- | --- | --- |
| Capture latest Cursor report | VERIFIED | 2026-12-21 trusted check copied the exact 230-character Agent report. |
| Identify original task | PARTIALLY VERIFIED | Return uses the pending ChatGPT-to-Cursor handoff. More than one waiting task is refused. |
| Preserve result and provenance | PARTIALLY VERIFIED | Automated lifecycle tests. Returning a report does not approve memory. |
| Restore originating ChatGPT conversation | NOT TESTED | Implemented. Live installed-app restore is unfinished. |
| Insert report | BLOCKED | Installed-app insertion has not succeeded. |
| Verify insertion | BLOCKED | Same limit. |
| Update task lifecycle | PARTIALLY VERIFIED | Automated lifecycle tests. |
| Keep result as draft until approval | VERIFIED | Automated tests and earlier live approval of a disposable draft. |
| Return to an unrelated conversation | PARTIALLY VERIFIED | Automated and earlier trusted checks refused an unverified conversation. Live installed-app return is BLOCKED. |

## E. Shared project memory

| Item | Status | Evidence |
| --- | --- | --- |
| Persistent local storage | VERIFIED | Automated store reopen and earlier live relaunch. |
| Project isolation | VERIFIED | Automated tests. Earlier live switching kept memory separate. |
| Input and output provenance | VERIFIED | Automated memory and handoff tests. |
| Task-result associations | PARTIALLY VERIFIED | Automated lifecycle tests. Live ChatGPT–Cursor result continuity is BLOCKED on installed-app return. |
| Approved memory and draft memory | VERIFIED | Automated tests and earlier live approval. |
| Duplicate prevention | VERIFIED | Automated duplicate import tests. |
| Relevant context retrieval | PARTIALLY VERIFIED | Cursor retrieval was live-verified on 2026-12-20. Current installed-runtime retrieval is NOT TESTED. |
| Application-specific authorization | VERIFIED | Automated session isolation. |
| Session revocation | VERIFIED | Automated tests and earlier live revoke on a disposable project. |
| Privacy controls | VERIFIED | Local-first rules, no model calls, clipboard read only on request. |
| Actual retrieval versus availability | PARTIALLY VERIFIED | Docs and UI keep those states separate. Live ChatGPT retrieval is UNSUPPORTED until a tool call is observed. |

Memory in SQLite, or an available MCP tool, is not retrieval.

## F. Project switching

| Item | Status | Evidence |
| --- | --- | --- |
| Two disposable projects with distinct native environments | PARTIALLY VERIFIED | 2026-12-22: `CB switch A 2026-12-22` and `CB switch B2 2026-12-22` stored distinct ChatGPT project names, distinct Cursor folders, and distinct draft memory. Conversation links were not stored. |
| Correct ChatGPT environment restoration | PARTIALLY VERIFIED | Project switch brought ChatGPT forward. The named project was not selected because Accessibility was required. |
| Correct Cursor workspace restoration | PARTIALLY VERIFIED | Repeated switches restored the matching Cursor folder title for A and then B2. |
| Correct conversation associations | NOT TESTED | No ChatGPT conversation link was stored on these disposable projects. |
| Correct project memory | PARTIALLY VERIFIED | 2026-12-22: each disposable project showed only its own typed draft after switching. Those drafts were not approved and were not retrieved by ChatGPT or Cursor. |
| No cross-project leakage | PARTIALLY VERIFIED | Switching showed only the selected project's ChatGPT name, Cursor folder, and draft text. |
| No accidental duplicate native projects | PARTIALLY VERIFIED | ContextBridge did not create a ChatGPT project. Cursor opened the associated folders. |
| No unrelated conversation modification | PARTIALLY VERIFIED | No transfer ran. Send was not pressed. Existing user ContextBridge projects were not rebound. |
| Correct task-result association | NOT TESTED | |
| Persistence after application and Core restarts | PARTIALLY VERIFIED | Associations for the disposable projects survived an installed-app and Core restart. After the alpha.5 install, the first launch opened ChatGPT for the selected project's stored name. Named-project selection still needs Accessibility. |

## G. Minimal user interface

| Item | Status | Evidence |
| --- | --- | --- |
| Projects, Activity, and Settings | VERIFIED | 2026-12-21 live redesign check. 2026-12-22: Settings → About showed v0.1.0-alpha.6, bundle version 0.1.0, build 6, and bundle identifier `dev.contextbridge.macos`. Advanced diagnostics included the same display version. That version is not a release. |
| Connections | VERIFIED | 2026-12-22: the installed window showed Connections beside Projects, Development, Activity, New Project, and Settings. ChatGPT, Cursor, Claude, and Grok cards reported application, account session, native control, workspace, Local MCP, MCP tool execution, shared memory, and AI functionality separately. |
| Honest account session | VERIFIED | 2026-12-22: installed cards reported Account session as Verification unavailable while Accessibility was required. Connect Account was not shown. A running application was not reported as Signed in. A trusted live probe classified ChatGPT as Signed in from the application-menu Log Out control. Cursor and Claude stayed Not verified. |
| Project name, ChatGPT status, Cursor status | VERIFIED | Same live check. |
| Open ChatGPT and Open Cursor | PARTIALLY VERIFIED | 2026-12-22: the installed project window showed both buttons. Open ChatGPT activated the newer ChatGPT app. Open Cursor activated Cursor. No native association was restored. |
| Send to Cursor and Return to ChatGPT | PARTIALLY VERIFIED | 2026-12-22: the installed project window showed both buttons disabled while Accessibility was required. Installed-app transfer is BLOCKED on Accessibility. |
| Recent activity and shared memory summary | VERIFIED | 2026-12-21 live check. |
| Menu bar as everyday path | VERIFIED | 2026-12-21 live check. |
| Technical details under Advanced | VERIFIED | 2026-12-21 live check. |

## Current blockers

1. Grant Accessibility to the current `~/Applications/ContextBridge.app` copy, then press Recheck. A rebuild can drop that grant on this ad-hoc signed Mac.
2. This Mac has no codesigning identity.
3. ChatGPT Project creation is user-assisted. ContextBridge can open the native Create project dialog and fill a name. It does not press Create project, and a project name is not a project id. Conversation identification remains user-assisted.
4. Cursor Agent conversation association is unsupported.
5. Cursor MCP on the installed runtime still needs a person to toggle the server before live retrieval.
6. A macOS Desktop-folder access prompt appeared while choosing a Cursor folder under the Desktop. ContextBridge does not grant that access itself. The prompt was left unanswered.

The product is not ready for Alpha. Critical installed-app transfer, ChatGPT named-project selection, and live memory retrieval remain unmet.
