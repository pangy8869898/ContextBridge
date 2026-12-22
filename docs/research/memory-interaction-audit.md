# Memory and interaction audit

This is a new 2026-12-21 study. It is not one of the unmodified notes copied into this folder on 2026-12-15.

The question is how memories are stored, retrieved, updated, and deduplicated, and how chat interfaces detect completed turns. ContextBridge already stores exact approved text in local SQLite, scopes retrieval to an authorized session, and skips a repeated clipboard import with the same project, client, role, and content hash.

## ContextBridge baseline

- Store: `packages/core/src/memory.ts` `captureMessage`. Clipboard and manual repeats return the original record.
- Retrieval: an active context session for one client. Availability is not retrieval.
- Capture: drafts only. Approval is a separate person action.
- Identity: a confirmed binding. A window title is refused.
- Models: none.

That baseline stays. The repositories below were judged against it.

## mem0

Commit `01e71093f862b7a76d83384433f7be3a955da06e`. Apache-2.0.

`Memory.__init__` in `mem0/memory/main.py` always creates an embedder through `EmbedderFactory`. Default add also calls an LLM. Search embeds the query. Dedup uses an MD5 of extracted text. History can live in SQLite, but vectors are the retrieval path. Telemetry defaults on. The cloud client uses `MEM0_API_KEY`.

Classification: architecture reference only for hash dedup and entity scope. The library as shipped is incompatible because it requires embeddings and usually a model.

## mem0 Chrome extension

Commit `54a882ab6f2534006431c5e6b5c5c597db2a0236`. MIT. Last commit archives the repository.

Content scripts on ChatGPT and Claude observe the DOM, POST to `https://api.mem0.ai/v1/memories/` with `infer: true`, and can write memories into the composer without pressing Send. ChatGPT capture is tied to send click or Enter and can record an unfinished assistant turn. There is no conversation UUID; identity is a Mem0 `user_id`. The extension also copies a Mem0 session token from `app.mem0.ai`.

Classification: architecture reference only for composer insert without Send, and for per-site selectors. Cloud inference, token copy, and unfinished capture are incompatible.

## mem0ai/openmemory

Commit `2df78cc48e5f688a771fee5b39899325accc2450`.

The current tree is a conversation porter CLI under `cli/`. It reads `~/.claude` and `~/.codex` session files and writes destination harness files. The archived server under `openmemory-archive/` is Apache-2.0 and builds a mem0 client with OpenAI defaults.

Classification: incompatible. Home-directory session reads and model-backed memory are both outside ContextBridge rules.

## OpenTech-Lab/openmemory

Commit `a8bee913980c3223ed5bba21113db28d274f7929`. MIT.

Memory save and search can use OpenSearch BM25 without embeddings. Graph extraction calls an LLM or spawns `claude` / `codex`. `claude_usage.rs` `read_oauth` reads `~/.claude/.credentials.json`. A watcher tails Claude and Codex JSONL and waits for complete lines.

Classification: architecture reference only for complete-line capture and local token auth. Credential reads, vendor CLI spawn, and the multi-service stack are incompatible.

## Interaction patterns from the workspace repositories

| Concern | Common implementation | ContextBridge rule |
| --- | --- | --- |
| Detect user input | Composer selectors, or the extension's own send click | Capture only after authorization and a conversation id |
| Detect assistant output | MutationObserver, stop-button, or stable text signature | Ignore unfinished responses |
| Streaming | Show chunks, or wait until generation ends | Store only completed exact text, as a draft |
| Insert context | Write the composer | Allowed only as an explicit action. Never press Send. |
| Dedup | Provider message id, local UUID, or content hash | Keep the existing content-hash rule |
| Update | Overwrite extracted memories | Packets stay immutable. A memory change is a new record or an approval of the same text. |
| Privacy | Host permissions, local storage, or cloud APIs | Project scope, per-app session, revoke |

Most workspace apps press Send after insertion. ContextBridge must not.

## Authorized automatic capture

Automatic capture is feasible only when all of these are true:

1. The conversation id is known from a URL or pasted deep link.
2. The person authorized that conversation.
3. The assistant turn is complete.
4. The stored text is the exact original.
5. Revocation stops capture immediately.

If the id is missing, keep manual clipboard import. Do not watch unrelated conversations.

## Context delivery with minimal interaction

The shortest supported delivery paths are:

- Cursor and Claude Desktop: MCP `get_active_session` then `get_project_context`, after the person has authorized the session.
- ChatGPT and Grok: copy, or later an authorized composer insert that does not press Send.

A handshake, a copied clipboard, or a visible panel is not retrieval.
