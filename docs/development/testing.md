# Testing

`pnpm test` is the suite. It runs every workspace package's tests, then the root tests.

## Current result

The suite is 122 tests. That count includes shared-memory checks, a Core restart persistence check, and a localhost development separation check. Bidirectional memory transfer, repeated application switching, stale conversation bindings, a slow Core start, a Core restart during `tools/list`, a Core that stays down, runtime self-upgrade, duplicate Claude bindings, duplicate clipboard capture, the host-probe hang check, and the Alpha store workflow are covered inside existing files.

| Package                               | Files | Tests | Covers                                                                                                                                             |
| ------------------------------------- | ----- | ----- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/privacy`                    | 1     | 15    | Secret and personal-data detection, redaction into a child packet.                                                                                 |
| `packages/protocol`                   | 4     | 18    | Canonical JSON and the known hash vector, schemas, selection scopes, composer checks.                                                              |
| `experiments/browser-compatibility`   | 2     | 15    | Fixture page extraction and composer state. No live site.                                                                                          |
| `packages/core`                       | 17    | 62    | Store, path confinement, recovery, HTTP auth and origin rules, MCP protocol and authorization, memory, sessions, bindings, stale links, capture, bidirectional transfer, Alpha acceptance workflow, project restore, native ChatGPT and Cursor associations, handshake recording, runtime install, app lifecycle, native handoffs, declared account-integration capabilities, the SQLite memory provider, layered context, recall, remember, compact MCP delivery, capture policy, sessionless shared memory, and memory that survives a Core restart. |
| Root `tests/no-model-runtime.test.ts` | 1     | 2     | No model, embedding, or provider SDK dependency. No provider call, vendor CLI spawn, or private ChatGPT API.                                       |
| Root `tests/host-probe.test.ts`       | 1     | 1     | Host process listing stays off the UI thread, a large listing finishes, and a stuck command times out. Copy after revoke stays disabled in source. |
| Root `tests/workspace-hybrid.test.ts` | 1     | 1     | Official ChatGPT and Grok web panels, isolated persistent data stores, and native Cursor orchestration stay distinct. |
| Root `tests/native-handoff.test.ts`   | 1     | 7     | Native ChatGPT and Cursor transfers stay user-triggered and never press Send. The default window and menu bar include Projects, Connections, Activity, and Settings. Open ChatGPT, Open Cursor, and Connect applications are present. Connection cards do not offer Connect Account. A Cursor folder label includes its parent, and the folder picker starts from a real directory. The display version is v0.1.0-alpha.8. The project page includes Continue working and a capture-policy picker. Connection cards report account session separately from Local MCP. Signed in requires a reliable native indicator. The first launch restores stored native associations. Draft preservation, Unicode, multiline text, long messages, exact composer readback, and conversation-match fallback are checked without touching a live app. |
| Root `tests/localhost-dev.test.ts`    | 1     | 1     | `pnpm dev` uses a separate development database. The simulated demo stays separate from the live Development panel. |

The MCP tests connect a real `@modelcontextprotocol/client` to the Core over loopback. They negotiate `2025-11-25` through `initialize` and `2026-07-28` through `server/discover`. They also cover tool schemas, credential authentication and revocation, project scope, cross-client refusal, packet approval, reply drafts, session expiry, and the session target check.

## Rules

- **Temporary directories.** Tests create everything under `.tmp/` (gitignored) or a directory they make themselves. They never touch `~/.contextbridge`, a real AI session file, or an existing project.
- **Git.** Some tests run `git init` inside their temporary project. In a sandboxed shell they may need permission to run git.
- **No models.** No test calls a model or a network service.
- **Live results are not test results.** An automated pass is not a live integration. Live observations go in [integration results](../validation/integration-results.md).

## Manual live checks

Run these yourself. Record the date and the result in [integration results](../validation/integration-results.md), without tokens, ids, or machine paths.

1. **MCP connectivity.** Configure the application as described on its [integration page](../integrations/capability-matrix.md). Restart it and look for `initialize` and `tools/list` in its MCP log. Call `get_active_session`.
2. **Retrieval.** Approve one harmless sentence, then activate a session for that application. Ask the application to call `get_project_context`, and confirm that a `context_retrieved` event appears in `GET /api/v1/context-sessions/:id/events`.
3. **Draft.** Ask the application to call `save_interaction_draft`. Confirm the new record is `draft` and attributed to that client.
4. **Revocation.** Revoke the session, then ask for retrieval again. Expect `SESSION_INACTIVE`.
5. **Transfer.** Approve the draft, activate a session for a second application, and retrieve it there.
6. **Native handoff.** Choose a disposable project, then run Send to Cursor and Return to ChatGPT. Confirm the stored ChatGPT response, the associated Cursor report, and whether each delivery was copied or inserted. Do not press Send. Success is insertion only after the destination composer has been read back.
7. **Latest response and return.** Confirm that Send to Cursor uses the latest completed ChatGPT response and that Return to ChatGPT uses the latest completed Cursor report. Confirm that ChatGPT insertion is refused when the originating conversation cannot be verified. Returning a report does not approve project memory.
8. **Latest-response live check.** With ChatGPT and Cursor open on completed replies, compile `apps/macos/Sources/ComposerDraft.swift`, `apps/macos/Sources/AXSupport.swift`, `apps/macos/Sources/ComposerInsertion.swift`, `apps/macos/Sources/LatestResponse.swift`, and `apps/macos/Tests/LatestResponseLive.swift`, then run the binary with `--live`. The check restores each composer and never presses Send. Repeat the older synthetic composer-insertion live check only if a regression is suspected.

## Formatting and lint

- **Prettier** covers the whole tree except `docs/research/`, which stays byte-for-byte as the original notes.
- **ESLint** uses the flat config with the `typescript-eslint` recommended rules, and also ignores `docs/research/`.
- **Status.** On 2026-12-18, `pnpm run format:check` reports pre-existing failures in source and app files outside `docs/`. These are listed on the [roadmap](roadmap.md). The documentation passes.
