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

The disposable project was `Alpha cycle 2026-12-21`. Existing user projects were not modified or deleted. Manual fallbacks are labeled. No prompt was submitted.

| Step | Result |
| --- | --- |
| Create a project | Created through the loopback API after Accessibility set-value updated the visible name field without enabling Create. Recheck Core listed the project, and it was selected in the sidebar. |
| Connect an application | Cursor was selected. Cursor has no conversation link. ChatGPT and Claude Desktop had no pasted link on this project, so Continue opened each application. |
| Import memory | Clipboard import stored approved Cursor user text. A second import of the same text left one record and reported that the original was unchanged. |
| Review and approve | A Claude Desktop assistant draft was saved from typed text. Work showed it as unshared. Approve changed it to approved. The original text stayed the same. |
| Select another AI application | Switching to ChatGPT kept the project selected. ChatGPT was not authorized. The Cursor session stayed active. |
| Continue working | Continue in ChatGPT authorized ChatGPT, opened ChatGPT, and copied both approved records. The composer stayed empty. Send was not pressed. After the later rebuild, Continue in Claude Desktop also copied and reported that retrieval was not recorded. |
| Retrieve or deliver | Delivery was clipboard copy. `delivery_copied` was recorded for ChatGPT, Cursor, and Claude Desktop. No `context_retrieved` event was recorded. Authorization was not shown as retrieval. |
| Save a new contribution | The Claude Desktop draft was the new contribution. Automatic capture stayed off. |
| Return to the original application | Returning to Cursor restored Cursor's own authorization. Copy approved text placed both approved records, including the Claude contribution, on the clipboard. |
| Retrieve the new contribution | Clipboard copy returned the approved Claude contribution to Cursor. Live MCP retrieval of this disposable session was not observed. |
| Revoke authorization | Cursor, ChatGPT, and Claude Desktop sessions on this project were revoked in the Session pane. Project `test 1` kept its three active sessions. |
| Verify access refusal | Work showed that the previous session had ended. Copy after revoke reported that a session must be active and that nothing was placed on the clipboard. Live MCP refusal was not observed, because Cursor's installed-runtime proxy was not running and Claude was not asked to call a tool. |
| Restart ContextBridge | The app and the Core it started were quit and relaunched. |
| Verify persistent state | The app restored `Alpha cycle 2026-12-21`, Claude Desktop as the last selected application, the two approved records, and the revoked sessions. Copy stayed disabled. |

## Earlier live checks the same day

Project `test 1` was used for switching and ChatGPT copy before this disposable cycle. Those checks are in [integration results](integration-results.md). The three `test 1` sessions were left active so a later live MCP retrieval can still be attempted.

## Application combinations

| Combination | Live result |
| --- | --- |
| Cursor → ChatGPT → Cursor | Switching isolated each application's session. Continue copied for ChatGPT. Returning to Cursor copied the approved contribution. MCP retrieval was not recorded. |
| Cursor → Claude Desktop | Continue opened Claude Desktop. Copy approved text recorded `delivery_copied`. MCP retrieval of the disposable session was not observed. |
| ChatGPT delivery | Continue copied. Insertion and Send were not done. MCP retrieval was not observed. |

## Manual fallbacks and required actions

- **Cursor MCP.** Turn the ContextBridge server off and on in Cursor, then open a new agent chat. Ask Cursor to continue the project. A token-file probe is not a Cursor call.
- **Claude Desktop retrieval.** Ask Claude to call `get_active_session`, then `get_project_context`. Do not treat a handshake as retrieval. Do not submit a prompt from ContextBridge.
- **ChatGPT.** Paste the copied text yourself, then press Send yourself. Paste a real `codex://threads/<id>` link to test reopen. Do not invent an id. ChatGPT and Codex configuration were not edited.
- **Accessibility.** ContextBridge still reports `permission_required`. This Mac has no signing identity. Automatic capture and insertion stay off.
- **Stale links.** Mark a disposable binding stale in Chats, confirm reopen is refused, then replace or remove it. The verified Claude Desktop binding on `test 1` was left in place.
