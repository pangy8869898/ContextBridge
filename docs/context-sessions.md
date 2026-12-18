# Context sessions

A context session is a row in `context_sessions`. It is not the conversation row in `sessions`.

There is no stored `idle` row. Idle means the person has not created a session. The stored states are `project_selected`, `client_selected`, `context_reviewed`, `active`, `closed`, `expired`, and `revoked`.

The person, through the dashboard token, creates the session, chooses ChatGPT or Cursor, reviews a manual, recent, or on-demand selection, and activates it with `confirm: true`. An MCP client has no tool that does those steps.

Review builds a delivery string by joining the original message texts with a blank line, a `---` line, and a blank line. The bodies are not rewritten. The same string is scanned. Findings block activation until `acknowledgeFindings` is true. The default size limit is 32 KiB. A manual selection over the limit is refused. A recent selection keeps pinned rows first, then newer rows, and reports ids that did not fit.

On activation the Core records `session_activated`. That receipt does not mean the target application read the text. Retrieval is allowed only while the status is `active`, `expires_at` is in the future, the MCP credential’s client id matches `target_client_id`, and the project is in that credential’s project list. The returned rows are only the ids stored for that session.

`get_project_context` in `on_demand` mode returns ids and a note, not the full text. `search_project_memory` and `get_message` read inside that id set. `save_interaction_draft` writes `authorization_status = draft` and does not add the draft to the session.

Expiry is checked in the Core on read. Close and revoke set the status and refuse later retrieval. They do not delete packets, messages, or text that was already copied out.

Two active sessions do not share a selection. A message from another project is rejected at review time.

Migration 5 adds `conversation_bindings` and `capture_enabled`. A binding is `user_declared`. The Core rejects any other method, including a window title. Changing the external id or workspace id sets the binding back to `unverified`. Session capture stores a completed message as a draft only when the session is active, capture is enabled, and the request names the confirmed binding attached to that session. A second identical role and hash in that conversation returns the existing row. Close, revoke, expiry, and binding removal stop further capture. The draft is not added to the session and is not a packet grant.

`POST /api/v1/context-sessions/:id/delivery` records `clipboard` for the session's target client. Any other mechanism, or a different client, is refused. The refusal does not copy the text instead. The receipt says copied. It does not say inserted or submitted.
