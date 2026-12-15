# Third-party notices

ContextBridge is MIT, copyright (c) 2026 Yuhua Pang. See `LICENSE`.

The ports below are derivative works. Each keeps the original copyright and the MIT permission notice in the source file. This list is an attribution record, not a legal opinion. Versions are the commits named in the architecture notes.

## AI Relay

- Repository: Yaascine/AI-RELAY
- Commit: `11722376b57a875a9d365a3d89edfb167e439a6b`
- License: MIT, copyright (c) 2026 AI Relay contributors
- Files used:
  - `src/core/handoff/scope.ts` → `packages/protocol/src/selection.ts`
  - `src/core/redaction/scanner.ts` → `packages/privacy/src/scanner.ts`
  - `src/content/composerInsertion.ts` → `experiments/browser-compatibility/src/composer-insertion.ts`
- Modifications:
  - `smart` scope and `smartSelect` removed. Inputs are ContextBridge message rows.
  - Finding ids are `red:<category>:<start>:<end>` instead of `generateId`.
  - Composer logging was removed. A host check refuses anything other than `chatgpt.com` and `chat.openai.com`.
- Tests: the selection, redaction, and composer cases from that commit were re-expressed in this repo. `smartSelect` cases were not carried.
- Excluded: `OllamaProvider.ts` and every other model-dependent path.

## ChatArchive

- Repository: Weiykong/ChatArchive
- Commit: `23e30fc28bbd32607cecf19592f226f62bd099c5`
- License: MIT, copyright (c) 2026 Weiyuan Kong
- Files used:
  - `normalizeWhitespace`, `collectStatePayloads`, `walkStateObjects`, `flattenStateText` from `src/content/utils.js`
  - `extractChatGptStateMessages` from `src/content/platforms.js`
  - `tests/fixtures/chatgpt-state.html`
- Landed in `experiments/browser-compatibility/` only.
- Modifications: ES module, no cookie reader, depth-cap hits are reported, `document` is taken from the page global passed in. Other platform adapters, the PDF path, and `hyparquet-writer` were not copied.
- The DOM fallback uses the `data-message-author-role` attribute named in ChatArchive's role strategy. It is tested on a synthetic fixture written for this repo, not on a live ChatGPT page.

## cross-agent-handoff

- Repository: kristianrolando/cross-agent-handoff
- Commit: `8c8d870fc521ccf2f7f43821ed4faf3d55e4529b`
- License: MIT, copyright (c) 2026 Kristian Rolando Limantara
- File used: `skills/cross-agent-handoff/scripts/handoff.py` functions `digest`, `file_digest`, `local`, and `atomic`.
- Landed in `packages/core/src/digest.ts` and `packages/core/src/paths.ts`.
- Modifications: TypeScript, `node:crypto`, and `node:fs`. Every path component that is a symlink is refused. Packet files are created with `link(2)` so an existing name is left unchanged. `atomicReplace` is only for the manifest index. `snapshot.py` and host hooks were not ported.

## Concord MCP

- Repository: Get-Concord-AI/concord-mcp
- Commit: `55503e6af677c7466e08e02230c959c643b22012`
- License: MIT, copyright (c) 2026 Concord AI
- No source line was copied. Migration 013 is the design reference for separating "handed off" from "the agent was shown it." ContextBridge receipt names are its own. Concord's server, cloud client, telemetry, and agent execution were not imported.

## Not reused

- rc2barrington/ai-chat-exporter has no license file in the tree that was reviewed (`956161b`). No file was copied.
- whooperlove/cross-agent_mcp process shims were not copied.
- The MCP Gateway was not copied. The architecture notes in `docs/research/` were copied as documentation only.
