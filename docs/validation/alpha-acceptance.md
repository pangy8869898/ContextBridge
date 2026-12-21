# Alpha acceptance

This page records the Alpha workflow. Automated results and live results stay separate. Tokens, credential ids, session ids, hashes, and machine paths are omitted.

Last update: 2026-12-21.

## Automated workflow

`packages/core/test/alpha.test.ts` covers the store and MCP path in a temporary directory:

1. Create a project.
2. Bind and confirm a Claude Desktop conversation link.
3. Import one approved record and store one draft.
4. Approve the draft.
5. Authorize Cursor, then Claude Desktop, and refuse each client's use of the other client's session.
6. Retrieve the approved records in each authorized session.
7. Keep retrieval distinct from authorization.
8. Save a Claude Desktop contribution as a draft, then approve it.
9. Return to Cursor with a new session that includes the contribution.
10. Copy for ChatGPT and record `copied`, not `inserted` or `submitted`.
11. Revoke the sessions and refuse later retrieval.
12. Reopen the store and confirm the project, approved records, and revoked sessions remain.

That test is not a live application result.

## Live workflow on 2026-12-21

The live checks used the existing transfer project. A new project was not required to observe switching, copy, and persistence. Manual fallbacks are labeled.

| Step | Result |
| --- | --- |
| Create a project | Existing project `test 1` was used. Project create remains covered by earlier live checks and automated tests. |
| Connect a conversation | Claude Desktop already had a confirmed binding. ChatGPT had no pasted thread link, so ChatGPT reopen was not attempted. Cursor has no conversation link. |
| Capture or import | The project already held three approved records. Clipboard import was not repeated in this pass. |
| Approve | The three records were already approved. |
| Switch applications | Work stayed on `test 1`. Switching from ChatGPT to Claude Desktop, to Cursor, back to ChatGPT, then Claude Desktop and Cursor again did not press Continue. Each application showed its own authorization. The other applications kept separate active sessions. No new session was created by switching alone. |
| Retrieve or deliver | ChatGPT Continue copied the three approved records. The Core recorded `delivery_copied`. The ChatGPT composer stayed empty. Retrieval was not recorded for Cursor, Claude Desktop, or ChatGPT. |
| Continue in the destination | Continue opened ChatGPT. It did not insert text or press Send. Cursor Continue was not pressed in this pass. |
| Capture a new contribution | No new live draft was saved. Automatic capture stayed off. |
| Return to the original application | Returning to ChatGPT restored ChatGPT's own authorization sentence. Cursor and Claude Desktop sessions remained active. |
| Retrieve the new contribution | Not observed. No new contribution was captured. |
| Revoke access | Not done on `test 1`. The three active sessions were left in place so a later live retrieval can still be attempted. |
| Restart and persistence | After the switching and ChatGPT copy checks, the rebuilt app was relaunched. It restored project `test 1`, the last selected application, the three approved records, and the three active sessions. Retrieval stayed unrecorded. |

## Application combinations

| Combination | Live result |
| --- | --- |
| ChatGPT → Claude Desktop → Cursor, repeated | Switching kept the project and isolated each application's session. Retrieval was not recorded. |
| Cursor → Claude Desktop | Earlier live transfers remain the retrieval evidence. This pass did not repeat those tool calls. |
| Claude Desktop → Cursor | Same. Cursor's installed-runtime proxy was not running. |
| ChatGPT delivery | Continue copied. Insertion and Send were not done. MCP retrieval was not observed. |

## Manual fallbacks and required actions

- **Cursor MCP.** Turn the ContextBridge server off and on in Cursor, then open a new agent chat. A token-file probe is not a Cursor call.
- **Claude Desktop retrieval.** Ask Claude to call `get_active_session`, then `get_project_context`. Do not treat a handshake as retrieval. Do not submit a prompt from ContextBridge.
- **ChatGPT.** Paste the copied text yourself, then press Send yourself. Paste a real `codex://threads/<id>` link to test reopen. Do not invent an id. ChatGPT and Codex configuration were not edited.
- **Accessibility.** ContextBridge still reports `permission_required`. This Mac has no signing identity. Automatic capture and insertion stay off.
- **Stale links.** Mark a disposable binding stale in Chats, confirm reopen is refused, then replace or remove it. The verified Claude Desktop binding on `test 1` was left in place.
