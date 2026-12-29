# Memory system

Project memory is the text a person has approved for a project. A context session is a time-limited grant of chosen memory to one application. Both live in the Core's SQLite store (migrations 4 through 7, `packages/core/src/memory.ts`). Native handoffs are migration 8. Migration 9 adds the task-result fields, in `packages/core/src/handoff.ts`.

ContextBridge stores the text it was given. It does not summarize, embed, or rewrite it.

## Projects

A project is a row in `projects`.

- **Rename** updates the name.
- **Archive** sets `archived_at`. An archived project refuses new captures and new sessions. Existing packets stay readable.
- **Restore** clears `archived_at`. Captures and sessions are allowed again.
- Duplicate names are allowed. Isolation is by project id. Creating a project does not create an MCP credential.

## Memory records

| Table                      | Holds                                                                                        |
| -------------------------- | -------------------------------------------------------------------------------------------- |
| `sessions`                 | Conversation rows: project, client, external ref, title. The name predates context sessions. |
| `messages`                 | Message rows, including memory records.                                                      |
| `memory_fts`               | FTS5 index of message text, used for keyword search.                                         |
| `project_files`            | Text artifacts the person imported for a project.                                            |
| `workspaces`               | Folders recorded for a project.                                                              |
| `context_sessions`         | Context sessions and their state.                                                            |
| `context_session_messages` | The exact message ids granted to a session.                                                  |
| `context_session_files`    | The exact file ids granted to a session.                                                     |
| `session_events`           | The audit trail for each context session.                                                    |
| `conversation_bindings`    | Links between a project and a conversation in an application, as the person declared them.   |
| `handoffs`                 | Selected text saved for one project and one destination application, plus an optional task result. |
| `handoff_receipts`         | One check recorded against a handoff.                                                       |

Memory columns on `messages`:

- `source_model`: empty when the source did not report one.
- `capture_method`: `packet`, `clipboard`, `manual`, `chatgpt_import`, `mcp_draft`, or `session`.
- `authorization_status`: `packet`, `draft`, or `approved`.
- `content_sha256`: set for captures made through the memory API.
- `pinned`.

How each kind of record enters:

| Source                                  | `capture_method`      | Stored as                                          |
| --------------------------------------- | --------------------- | -------------------------------------------------- |
| Messages copied in by a packet insert   | `packet`              | `packet`. Not available to context sessions.       |
| Selected ChatGPT chats, instructions and files | `chatgpt_import` | New records always enter as drafts, including in automatically shared projects. |
| Clipboard or manual import              | `clipboard`, `manual` | `approved` with `confirm: true`, otherwise `draft`. The same project, client, role, and content hash returns the existing record. |
| MCP `save_interaction_draft`            | `mcp_draft`           | `draft`                                            |
| Session capture for a confirmed binding | `session`             | `draft`                                            |

Approval (`POST /api/v1/memory/messages/:id/approve`) changes `draft` to `approved`. The text, the source, and the hash stay as they were. A repeated draft with the same role and hash in the same conversation returns the existing row.

Search is FTS5 keyword matching plus filters on time and source application. There is no embedding step in the Core.

`SqliteFtsProvider` is the Core retrieval interface over that index. Search, delete, and rebuild stay inside the authoritative SQLite store. An experimental MemPalace provider lives only under `experiments/mempalace-integration/` and is a derived index. See [MemPalace as a derived retrieval index](mempalace-provider.md).

`POST /api/v1/projects/:id/context-preview` builds layered context: project identity, current working context, query-relevant history, and original evidence when requested. MCP `get_project_context` returns one compact delivery for a non-on-demand session: L0 and L1 working context, L2 when `query` is passed, and L3 when `evidenceIds` is passed. Message metadata stays available without repeating the full text. Original evidence remains available through `get_message`.

`POST /api/v1/memory/messages/:id/delete` with `confirm: true` removes a draft or approved memory record, its session grants, and its FTS row. Packet messages are refused.

## Context sessions

A context session is a row in `context_sessions`. It is not a conversation.

```mermaid
stateDiagram-v2
  [*] --> project_selected: create
  project_selected --> client_selected: choose app
  client_selected --> context_reviewed: review
  context_reviewed --> context_reviewed: review again
  context_reviewed --> active: activate (confirm true)
  active --> closed: close
  active --> revoked: revoke
  active --> expired: expires_at passes
```

No `idle` row is stored. Idle means the person has not created a session.

Only the person, through the dashboard token, can create, select, review, and activate a session. No MCP tool performs those steps.

**Review**

- **Selection mode** is `manual` (exact ids), `recent` (up to 200), or `on_demand`.
- **Delivery text** joins the original message texts with a blank line, a `---` line, and another blank line. Bodies are not rewritten.
- **Privacy scan.** The delivery text is scanned. Any finding blocks activation until `acknowledgeFindings` is true.
- **Size limit** is 32 KiB by default. A manual selection over the limit is refused. A recent selection keeps pinned rows first, then newer rows, and reports the ids that did not fit.
- **Project boundary.** A message from another project is rejected. Two active sessions never share a selection.

**Activation**

- Activation records `session_activated`. That event does not mean the application read anything.
- The time to live is 8 hours by default. It can be set from 60 seconds up to 24 hours.

**Retrieval through MCP** is allowed only while all of these are true:

- The status is `active`, and `expires_at` is in the future. Expiry is checked on every read.
- The credential's client id equals the session's `target_client_id`. A session for another application is refused.
- The project is in the credential's project list.

Project continuity is separate from session reuse. Switching applications keeps the same project selected. Returning to an application reuses that application's still-active session only when the authorized records still match the current selection. A different selection closes that application's old session and authorizes the current selection. Switching does not close another application's session, and it does not grant the new application another application's session.

Only the ids stored for the session are returned. Each returned record includes `sourceClient` and `authorizationStatus`. Session reads include `retrievalRecorded` and `lastRetrievedAt`. Those fields mean a retrieval tool ran. They do not mean the model used the text. In `on_demand` mode, `get_project_context` returns ids and a note instead of the text.

**Ending.** Close and revoke set the status and refuse later reads. Nothing is deleted, and text already delivered stays where it was delivered.

**Events.** These are recorded in `session_events`: `session_created`, `client_selected`, `context_reviewed`, `session_activated`, `context_retrieved`, `context_searched`, `message_retrieved`, `draft_saved`, `delivery_copied`, `binding_attached`, `capture_enabled`, `capture_disabled`, `capture_stored`, `session_closed`, `session_revoked`, and `session_expired`.

## Clipboard delivery

`POST /api/v1/context-sessions/:id/delivery` records a `clipboard` delivery for the session's target application. Any other mechanism or client is refused. The refusal does not copy the text by some other route. The event says copied. It does not say inserted or submitted.

## Conversation bindings

A binding links a project to one conversation in one application.

- **Creation.** The method is always `user_declared`. The Core rejects any other method, including a window title.
- **Links.** A ChatGPT binding stores a `codex://threads/<id>` link or the thread id. A Claude Desktop binding stores a documented chat URL or UUID. Cursor has no conversation id, so a Cursor binding cannot store an external conversation link. An invalid link is refused.
- **States.** A new binding is `unverified`. The person can confirm it, which makes it `user_confirmed`. Changing the external id or the workspace sets it back to `unverified`.
- **Stale links.** The person can mark a binding stale. A stale binding cannot be confirmed, attached, captured, or reopened. Replacing the external id or workspace clears the stale mark and sets the binding back to `unverified`. A second binding of the same conversation is still refused while the stale binding remains.
- **Reopening.** The macOS app opens the stored link where the application documents a URL scheme. See the [capability matrix](../integrations/capability-matrix.md) for each application.

## Session capture

With capture enabled on an active session (`POST /api/v1/context-sessions/:id/capture`), `POST /api/v1/context-sessions/:id/capture-message` stores a completed message as a `draft`. The request must name the confirmed binding attached to that session.

- Closing, revoking, or expiring the session stops capture, and so does removing or marking the binding stale.
- A captured draft is not added to the session.

No application adapter calls this endpoint yet. The macOS app does not read other applications' windows.
