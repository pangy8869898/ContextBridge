# Architecture

Status: Phase 2, as of 2026-12-15. Planned pieces are marked.

ContextBridge is one local Node process. It keeps a personal SQLite store, checks paths, scans for likely secrets, writes packet files the person asked to write, and serves a dashboard on `127.0.0.1`. It does not call a model and it does not start Claude Code, Codex, or Grok.

The notes in `docs/research/` are the design that was copied in. This file is what the code does. Differences are listed at the end.

## Implemented

| Piece              | Where                                           | Behavior                                                                                                                     |
| ------------------ | ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Protocol           | `packages/protocol`                             | Schemas, canonical JSON, SHA-256, Markdown rendering, selection scopes, composer string checks. No I/O.                      |
| Privacy scanner    | `packages/privacy`                              | Heuristic findings. Pure functions. Nothing is edited in place.                                                              |
| Store              | `packages/core`                                 | SQLite via `node:sqlite`. Projects, sessions, messages, immutable packets, revisions, transfers, receipts, attachment bytes. |
| Exchange           | `packages/core`                                 | Writes under a project root the person names, after confirm.                                                                 |
| CLI                | `packages/core/src/cli.ts`                      | Same store operations as the HTTP API, plus `serve`, `recover`, and `pair-extension`.                                        |
| HTTP and dashboard | `packages/core/src/server.ts`, `apps/dashboard` | One listener on `127.0.0.1`. Static files only. No second server.                                                            |
| Recovery           | `operations` table, migration 2                 | Records an export before the file is linked, then reconciles receipts and the manifest.                                      |
| Browser experiment | `experiments/browser-compatibility`             | Fixture extraction, composer checks, and an unpacked check extension. Not imported by the Core.                              |

Personal storage, overridable with `--storage` or by passing a directory to `ContextStore.open`:

```text
~/.contextbridge/
  context.db
  attachments/
  config/settings.json
  config/auth-token
  config/paired-extensions.json
```

Project exchange, only after a confirmed transfer:

```text
<project>/.contextbridge/
  inbox/
  outbox/<destination>/<packet-id>.json
  outbox/<destination>/<packet-id>.md
  manifest.json
```

`inbox/` is created and never scanned. Outbox files are not imported unless the person passes that path to `reply import` or `packet import`.

A packet is stored once. Two transfers of that packet, for example Claude Code and Codex, write two paths and do not copy the packet row. Importing the same envelope again is a no-op when the id and bytes match. A different body for the same id is rejected.

## Transfer and receipt

Transfer states: `prepared`, `confirmed`, `file_written`, `failed`, `cancelled`.

Receipts are append-only checks. The names and the "does not mean" sentences live in `packages/protocol/src/receipts.ts`. File integrity, composer verification, and "the person marked this submitted" are different receipts. None of them is model acceptance.

Concord's migration 013 is the reason those are separate. No Concord code is in this repo.

## Planned, not built

- A production Chrome extension. `experiments/browser-compatibility/extension` is a manual check and is not served by the Core.
- Claude Code and Codex skill files. The CLI prints a sentence the person can paste. It does not install a skill or a hook.
- Grok file export. Grok is a client row with `read_packet_file: false`.

`adapters/` is still absent. There is no production extension package.

## Differences from the research notes

- The research notes put packet files in `.contextbridge/exchange/<packet-id>.json`. This slice uses `inbox/`, `outbox/<destination>/`, and `manifest.json`, so two destinations do not share one filename.
- Transfer states here are the verification milestones in the implementation brief (`prepared`, `confirmed`, `file_written`, `failed`). The notes used `draft`, `staged`, `presented`, and `closed`. `user_marked_submitted` is a receipt, and the transfer stays `file_written`.
- Any scanner finding blocks confirm until the person acknowledges it or redacts a child packet. The notes said only high findings block. Acknowledgement records categories, not the matched text.
- `selectMessages` still falls back to the last 10 messages when a custom id list is empty, which is the AI Relay behavior. `packet create` does not use that function. An empty message list is rejected.
- Node's built-in `node:sqlite` is the database. There is no native addon and no second runtime.
