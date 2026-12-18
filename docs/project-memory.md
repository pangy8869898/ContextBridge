# Project memory

A project is still a row in `projects`. Migration 4 adds `archived_at`. Rename updates the name. Archive sets `archived_at` and refuses new captures and new sessions. Existing packets stay readable.

## What is stored

`sessions` remains the conversation row created with a packet: project, client, external ref, and title. Clipboard import uses the same table so several messages can share one conversation.

`messages` remains the message row. New columns, all with defaults so older inserts still work:

- `source_model`, empty when the source did not say
- `capture_method`: `packet`, `clipboard`, `manual`, `mcp_draft`, or `session`
- `authorization_status`: `packet`, `draft`, or `approved`
- `content_sha256` for captures made through the memory API
- `pinned`

A packet insert still copies its messages with `capture_method = packet`. Those rows are not project memory available for a context session. A clipboard save with `confirm: true` is `approved` and keeps the text that was submitted. ContextBridge does not summarize it.

`project_files` holds user-imported text artifacts. Packet `artifacts` stay bound to an immutable packet.

`memory_fts` is an FTS5 index of message text. Search is keyword and metadata filtering. There is no embedding step.

## Retrieval

Approved rows are listed by time, source application, and an optional query. A context session then names the exact ids that may be retrieved. Drafts, including `save_interaction_draft`, stay out of that set until a person approves them through the Mac app or the loopback API.
