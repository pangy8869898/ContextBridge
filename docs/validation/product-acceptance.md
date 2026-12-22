# Product acceptance

This page records ChatGPT–Cursor product acceptance. Automated tests, helper checks, and live installed-app results stay separate. Tokens, credential ids, session ids, hashes, and machine paths are omitted.

Last update: 2026-12-22.

Statuses: VERIFIED, PARTIALLY VERIFIED, USER-ASSISTED, BLOCKED, UNSUPPORTED, NOT IMPLEMENTED, NOT TESTED.

Detected, activated, authorized, conversation identified, captured, copied, inserted, retrieved, submitted, executed, returned, and approved are different states.

## A. Native project orchestration

| Item | Status | Evidence |
| --- | --- | --- |
| ContextBridge project creation | VERIFIED | Automated project tests and earlier live disposable projects. Creating a ContextBridge project writes a local record. |
| ChatGPT Project creation | UNSUPPORTED | Official ChatGPT commands document conversation and local-workspace links. No ChatGPT Project deep link is documented. ContextBridge does not create a ChatGPT project. |
| ChatGPT Project association | USER-ASSISTED | The person creates or opens the ChatGPT project, then types its exact name. The stored value is a name, not a project id. Automated tests persist that association. Live restore is NOT TESTED. |
| ChatGPT conversation association | USER-ASSISTED | A conversation is stored only from a pasted `codex://threads/<id>` link. ChatGPT Accessibility has not exposed a thread id. Live reopen is NOT TESTED. |
| Open the correct ChatGPT project or conversation | PARTIALLY VERIFIED | 2026-12-22: installed-app Open ChatGPT brought the newer ChatGPT app forward. No project or conversation was associated, so restoration of a named project or conversation is NOT TESTED. A successful activation is not conversation identification. |
| Cursor workspace association | PARTIALLY VERIFIED | Automated tests store an absolute folder and keep two projects isolated. Live folder open is NOT TESTED. |
| Cursor Agent conversation association | UNSUPPORTED | Cursor publishes no conversation id or Agent reopen link. |
| Persist associations after restart | PARTIALLY VERIFIED | Automated store reopen restored both projects' associations. Installed-app restart is NOT TESTED. |

A ContextBridge project, a ChatGPT project, a ChatGPT conversation, a Cursor workspace, and a Cursor Agent conversation are stored and described separately.

## B. Native application control

| Item | Status | Evidence |
| --- | --- | --- |
| Application detection | VERIFIED | 2026-12-22: ChatGPT and Cursor were installed and running. |
| Application activation | PARTIALLY VERIFIED | 2026-12-22: installed-app Open ChatGPT activated the newer ChatGPT app, and Open Cursor activated Cursor. The first Open ChatGPT check activated ChatGPT Classic; that destination bug was fixed and retested. |
| Supported deep links | PARTIALLY VERIFIED | ChatGPT conversation links and Cursor folder open are implemented. Live ChatGPT reopen is NOT TESTED. |
| Authorized Accessibility interactions | BLOCKED | The installed ad-hoc copy has needed a fresh Accessibility grant after rebuilds. This Mac has no signing identity. |
| Conversation restoration | NOT TESTED | Implemented for a stored ChatGPT thread link. |
| Workspace restoration | NOT TESTED | Implemented for a stored Cursor folder. |
| Correct destination identification | PARTIALLY VERIFIED | Earlier trusted insertion refused an incorrect ChatGPT conversation. Installed-app destination checks are BLOCKED on Accessibility. |
| Safe composer insertion | PARTIALLY VERIFIED | 2026-12-21 trusted insertion preserved drafts and verified readback. Installed-app insertion is BLOCKED. |
| Existing draft preservation | PARTIALLY VERIFIED | Same trusted checks. Installed-app path is BLOCKED. |
| Permission recovery | PARTIALLY VERIFIED | The app reports missing Accessibility and opens System Settings. Become-active recheck is implemented, not live-tested. |
| Application restart recovery | NOT TESTED | Associations persist in automated tests. Live restart restoration is unfinished. |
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
| Two disposable projects with distinct native environments | NOT TESTED | 2026-12-22: disposable project `CB switch A 2026-12-22` was created. No Cursor folder was associated. A macOS Desktop-folder access prompt blocked the folder picker. Association isolation remains automated only. |
| Correct ChatGPT environment restoration | NOT TESTED | |
| Correct Cursor workspace restoration | NOT TESTED | |
| Correct conversation associations | NOT TESTED | |
| Correct project memory | PARTIALLY VERIFIED | Earlier live project switching kept ContextBridge memory isolated. Native environment restore was not part of that check. |
| No cross-project leakage | PARTIALLY VERIFIED | Automated association and binding refusals. Live native check unfinished. |
| No accidental duplicate native projects | NOT TESTED | ContextBridge does not create ChatGPT projects. |
| No unrelated conversation modification | NOT TESTED | |
| Correct task-result association | NOT TESTED | |
| Persistence after application and Core restarts | NOT TESTED | |

## G. Minimal user interface

| Item | Status | Evidence |
| --- | --- | --- |
| Projects, Activity, and Settings | VERIFIED | 2026-12-21 live redesign check. |
| Project name, ChatGPT status, Cursor status | VERIFIED | Same live check. |
| Open ChatGPT and Open Cursor | PARTIALLY VERIFIED | 2026-12-22: the installed project window showed both buttons. Open ChatGPT activated the newer ChatGPT app. Open Cursor activated Cursor. No native association was restored. |
| Send to Cursor and Return to ChatGPT | PARTIALLY VERIFIED | Buttons exist. Installed-app transfer is BLOCKED on Accessibility. |
| Recent activity and shared memory summary | VERIFIED | 2026-12-21 live check. |
| Menu bar as everyday path | VERIFIED | 2026-12-21 live check. |
| Technical details under Advanced | VERIFIED | 2026-12-21 live check. |

## Current blockers

1. Grant Accessibility to the current `~/Applications/ContextBridge.app` copy, then press Recheck. A rebuild can drop that grant on this ad-hoc signed Mac.
2. This Mac has no codesigning identity.
3. ChatGPT Project creation and ChatGPT conversation identification remain user-assisted.
4. Cursor Agent conversation association is unsupported.
5. Cursor MCP on the installed runtime still needs a person to toggle the server before live retrieval.
6. A macOS Desktop-folder access prompt appeared while choosing a Cursor folder under the Desktop. ContextBridge does not grant that access itself.

The product is not ready for Alpha. Critical installed-app transfer, restoration, and switching criteria remain unmet.
