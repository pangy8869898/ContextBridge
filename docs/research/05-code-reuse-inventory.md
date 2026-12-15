# Open-source code reuse inventory

Status: draft for review. Nothing has been copied into a new repository.

Date: 2026-12-15

Commits are the ones read on 2026-12-14. Licenses below are the `LICENSE` files in those trees. This is not a legal opinion. A close port is a derivative work and keeps the original copyright and permission notice in the file header.

Do not copy rc2barrington/ai-chat-exporter (`956161b`). That tree has no `LICENSE` file and no `license` field in `package.json`. Do not copy whooperlove/cross-agent_mcp shims. Do not copy the MCP Gateway. Do not copy AI Relay's `OllamaProvider.ts`.

## 1. Message selection

| Item | Value |
| --- | --- |
| Repository | Yaascine/AI-RELAY `11722376b57a875a9d365a3d89edfb167e439a6b` |
| File | `src/core/handoff/scope.ts` |
| License | MIT, copyright 2026 AI Relay contributors |
| Functions | `selectMessages`, and the helpers it calls except `smartSelect` |
| Dependencies | Types in `@/shared/types/portable` and `@/shared/types/handoff`. No network, no model |
| Modifications | Drop the `smart` branch. Keep `all`, `last5`, `last10`, `last20`, `userOnly`, `codeOnly`, `custom`. Retype the inputs to ContextBridge message rows. The function stays pure |
| Security | Selection is local. `codeOnly` uses a keyword test, so it can miss code or include a sentence that merely mentions `git`. The UI must show the ticked list before confirm |
| Attribution | MIT notice and copyright in the ported file |
| Tests to re-carry | `tests/unit/scope.test.ts` describes `selectMessages` and `smartSelect`. Port the `selectMessages` cases. Leave the `smartSelect` cases out with the branch |

## 2. Secret scan

| Item | Value |
| --- | --- |
| Repository | Yaascine/AI-RELAY, same commit |
| File | `src/core/redaction/scanner.ts` |
| License | MIT, same copyright |
| Functions | `scanForSecrets`, `applyRedactions` |
| Dependencies | `generateId` from `@/shared/utils/ids`. Replace that with the Core's UUID helper |
| Modifications | Keep the rule that findings are shown and nothing is deleted in silence. When the person applies a redaction, write a new packet. Do not change the source packet. Do not treat a clean scan as proof that the text is safe to publish |
| Security | The patterns are heuristic. The tests show they look for email, phone, vendor API key shapes, password assignments, and similar categories. A novel secret can pass. A documentation example can still be flagged. High findings block confirm until the person redacts into a child packet or records that they are keeping the text |
| Attribution | MIT notice in the ported file |
| Tests to re-carry | `tests/unit/redaction.test.ts`: `scanForSecrets` and `applyRedactions`. Keep the cases that skip `user@example.com`, skip bare years, and find `sk-`, `AKIA`, and `ghp_` shapes |

## 3. Composer insert

| Item | Value |
| --- | --- |
| Repository | Yaascine/AI-RELAY, same commit |
| File | `src/content/composerInsertion.ts` |
| License | MIT, same copyright |
| Function | `insertTextIntoComposer` |
| Dependencies | DOM, `InsertionResult` type, a logger. The logger must not record the inserted text |
| Modifications | Call it only for a tab whose host is `chatgpt.com` or `chat.openai.com`. Keep append, the sentinel check, and the ban on keyboard events and Send clicks. Do not port AI Context Bridge `injectIntoContentEditable`, which selects all and deletes |
| Security | A pass means the composer contained the sentinel. It does not mean the person pressed Send. If the check fails, the UI tells them to paste. The inserted text is untrusted data from a packet, shown in a preview first |
| Attribution | MIT notice in the ported file |
| Tests to re-carry | `tests/unit/composerInsertion.test.ts`: appends instead of destroying textarea content, reports failure for unsupported elements, rejects empty insertions, and never dispatches keyboard events |

Related, not copied in the first release: `src/platforms/chatgpt/` selectors and `tests/integration/chatgptExtraction.test.ts`. Those are DOM-specific and dated 2026-07-19 in this commit. Use them only as a fallback if the state walk returns no messages, and retest against a fixture before relying on them.

## 4. ChatGPT in-page state

| Item | Value |
| --- | --- |
| Repository | Weiykong/ChatArchive `23e30fc28bbd32607cecf19592f226f62bd099c5` |
| Files | `src/content/utils.js` functions `normalizeWhitespace`, `collectStatePayloads`, `walkStateObjects`, `flattenStateText`. `src/content/platforms.js` function `extractChatGptStateMessages` |
| License | MIT, copyright 2026 Weiyuan Kong |
| Dependencies | None beyond the DOM `window` and `document`. The functions currently sit inside an IIFE on `globalScope.ChatArchive` |
| Modifications | Move the four helpers and the ChatGPT extractor into an ES module. Keep the state-key list (`__NEXT_DATA__` and the other globals in `collectStatePayloads`). Keep the depth limit of 14 in `walkStateObjects`. Do not copy the other platform adapters, the PDF path, or `hyparquet-writer` |
| Security | The script reads the page the person already has open. It does not call the network. `walkStateObjects` can see whatever those globals hold, including text the person did not mean to share, so the tick list is mandatory before a packet is stored. Depth 14 can miss a message nested deeper. The capture result must say when the walk stops at the depth cap |
| Attribution | MIT notice in the ported module |
| Tests to re-carry | `tests/extractor.test.js` test "prefers ChatGPT state extraction when page state is available". That test loads `tests/fixtures/chatgpt-state.html` at `https://chatgpt.com/c/state-example` and expects authors `You` then `ChatGPT`, strategy `chatgpt-state`, and source `state`. It does not assert the message strings. ContextBridge should add that assertion when the fixture is ported |

`package.json` in that commit says version `1.0.0`. The README badge text says 1.13.0. The commit above is the snapshot these paths refer to.

## 5. Path confinement and hashing

| Item | Value |
| --- | --- |
| Repository | kristianrolando/cross-agent-handoff `8c8d870fc521ccf2f7f43821ed4faf3d55e4529b` |
| File | `skills/cross-agent-handoff/scripts/handoff.py` |
| License | MIT, copyright 2026 Kristian Rolando Limantara |
| Functions | `local`, `digest`, `file_digest` |
| Dependencies | Python standard library in the original. The port uses Node `fs` and `crypto`. No Python in the ContextBridge repo |
| Modifications | Rewrite in TypeScript. Preserve the checks: reject an absolute name, reject `..`, reject a symlink, reject a resolved path outside the root. Hash in chunks so a large artifact is not held as one string. Do not port the `HANDOFF.md` section parser. ContextBridge packets are JSON |
| Security | This is the control for path traversal and symlink escape on export and on artifact read. `file_digest` reads file bytes. The caller must pass only a path `local` already accepted. Tests must include a symlink that points outside the root |
| Attribution | MIT notice naming the handoff script as the source of the checks |
| Tests to re-carry | `tests/test_handoff.py`: `test_refuse_symlink_target`, `test_refuse_parent_traversal`, `test_file_digest_reads_in_chunks_and_matches`, `test_atomic_replace_failure_preserves_live` |

## 6. Worktree snapshot, not in the first release

| Item | Value |
| --- | --- |
| Repository | same cross-agent-handoff commit |
| File | `skills/cross-agent-handoff/scripts/snapshot.py` |
| License | MIT, same copyright |
| Why it waits | The script is written to run from host hooks when an agent stops. ContextBridge's first release records files only when the person selects them. A stop hook would write state they did not ask to store on that turn |
| Tests that would matter later | `tests/test_autosave.py`, including `test_snapshot_never_fails_the_hook` and `test_hook_git_calls_leave_the_index_alone` |
| Security if it is ported later | It must stay opt-in, must not run recorded commands, and must not start a model. The existing docstring says it does not run a model |

## 7. Concord receipt vocabulary, reference only

| Item | Value |
| --- | --- |
| Repository | Get-Concord-AI/concord-mcp `55503e6af677c7466e08e02230c959c643b22012` |
| File | `src/db/schema.ts` migrations 008, 013, and 015 |
| License | MIT, copyright 2026 Concord AI |
| What is reused | The distinction, not the SQL. Migration 013 says `delivered` means handed to the harness and `seen_at` means the agent was shown it. Migration 015 extends receipts toward sent, delivered, read, and replied |
| Modifications | No file is copied. ContextBridge receipt checks are the table in the schema document. The Core never marks a packet seen by Claude Code or Codex |
| Dependencies | None |
| Security | Copying Concord's relay would start agent turns and would pull in telemetry that posts to `getconcord.ai` unless disabled. Both conflict with the product rules |
| Attribution | None required while no source line is copied. A comment may cite migration 013 as the design source |
| Tests | Do not import Concord's tests. ContextBridge tests assert its own receipt table |

## 8. Architectural references that stay references

cross-agent MCP (`15ed3e8`) shows why a pin must not be treated as the caller's identity, and why a hop limit exists when agents message each other. ContextBridge does not let agents message each other. The lesson for the skill text is narrower: the person names a packet id, and the skill does not guess "the newest file."

AI Context Bridge (`02897fd`) shows a DOM fallback and a composer write that can delete existing text. Use the selector idea only as a fallback. Do not port the delete.

ai-chat-exporter (`956161b`) shows a careful local bind and a session-id API. The behavior is useful. The source is not licensed for copying. The Core's loopback rules are specified in the threat model as original requirements.

The MCP Gateway (`7935951`) is Apache-2.0 and includes an embedding model by default. It is the wrong program for this product. No file is reused.
