# Testing

`pnpm test` is the suite. It runs every workspace package's tests, then the root tests.

## Current result

The suite is 99 tests. That count passed when last run on 2026-12-21. Bidirectional memory transfer, repeated application switching, stale conversation bindings, a slow Core start, a Core restart during `tools/list`, a Core that stays down, runtime self-upgrade, duplicate Claude bindings, duplicate clipboard capture, the host-probe hang check, and the Alpha store workflow are covered inside existing files.

| Package                               | Files | Tests | Covers                                                                                                                                             |
| ------------------------------------- | ----- | ----- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/privacy`                    | 1     | 15    | Secret and personal-data detection, redaction into a child packet.                                                                                 |
| `packages/protocol`                   | 4     | 18    | Canonical JSON and the known hash vector, schemas, selection scopes, composer checks.                                                              |
| `experiments/browser-compatibility`   | 2     | 15    | Fixture page extraction and composer state. No live site.                                                                                          |
| `packages/core`                       | 11    | 45    | Store, path confinement, recovery, HTTP auth and origin rules, MCP protocol and authorization, memory, sessions, bindings, stale links, capture, bidirectional transfer, Alpha acceptance workflow, project restore, handshake recording, runtime install, app lifecycle, native handoffs. |
| Root `tests/no-model-runtime.test.ts` | 1     | 2     | No model, embedding, or provider SDK dependency. No provider call, vendor CLI spawn, or private ChatGPT API.                                       |
| Root `tests/host-probe.test.ts`       | 1     | 1     | Host process listing stays off the UI thread, a large listing finishes, and a stuck command times out. Copy after revoke stays disabled in source. |
| Root `tests/workspace-hybrid.test.ts` | 1     | 1     | Official ChatGPT and Grok web panels, isolated persistent data stores, and native Cursor orchestration stay distinct. |
| Root `tests/native-handoff.test.ts`   | 1     | 2     | Native ChatGPT and Cursor transfers stay user-triggered and never press Send. Draft preservation, Unicode, multiline text, long messages, and exact composer readback are checked without touching a live app. |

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
6. **Native handoff.** Select harmless text, choose a disposable project, and run Send to Cursor or Send to ChatGPT. Confirm the stored text, destination, and whether the result was copied or inserted. Do not press Send. Success is insertion only after the destination composer has been read back.
7. **Latest response and return.** Run Send Latest Response. If the latest completed response cannot be identified, confirm that selected-text transfer is still offered. Approve a task result, then run Return Task Result. Confirm that ChatGPT insertion is refused when the original conversation cannot be verified.
8. **Composer insertion live check.** With ChatGPT and Cursor open on disposable empty composers, compile `apps/macos/Sources/ComposerDraft.swift`, `apps/macos/Sources/ComposerInsertion.swift`, and `apps/macos/Tests/ComposerInsertionLive.swift`, then run the binary with `--live`. The check restores each composer and never presses Send.

## Formatting and lint

- **Prettier** covers the whole tree except `docs/research/`, which stays byte-for-byte as the original notes.
- **ESLint** uses the flat config with the `typescript-eslint` recommended rules, and also ignores `docs/research/`.
- **Status.** On 2026-12-18, `pnpm run format:check` reports pre-existing failures in source and app files outside `docs/`. These are listed on the [roadmap](roadmap.md). The documentation passes.
