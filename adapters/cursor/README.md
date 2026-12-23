# Cursor memory adapter

These files are implemented and not installed. ContextBridge does not write `~/.cursor/hooks.json` or a project hooks file unless the person authorizes that change.

## What MemPalace Cursor hooks actually do

The MemPalace clone at the inspected `hooks/cursor/` tree provides three Cursor hooks:

- `sessionStart` returns `additional_context` that tells the agent to search MemPalace. It does not inject stored memory itself.
- `stop` counts completed turns and, every N stops, returns `followup_message`. Cursor auto-submits that follow-up as the next user message.
- `preCompact` tries to mine the transcript, then queues a save nudge. Cursor documents `preCompact` as observational. The transcript format is undocumented, and MemPalace has no Cursor parser, so that mine is best-effort.

MemPalace also documents `sessionEnd` as fire-and-forget logging. Cursor `afterAgentResponse` includes the completed assistant `text`.

## What ContextBridge can use

| Need | Cursor mechanism | ContextBridge status |
| --- | --- | --- |
| Session-start memory recall | `sessionStart` `additional_context` | Adapter implemented, not installed. The hook tells the agent to call `get_active_session` and `get_project_context`. It does not inject memory and does not activate a session. |
| Completed-response capture | `afterAgentResponse` `text` | Adapter implemented, not installed. Capture runs only when `CONTEXTBRIDGE_CAPTURE=1` and an authorized project id, client id, and token file are present. The result is a draft. |
| Incremental transcript processing | `transcript_path` | Unsupported. Cursor's transcript schema is undocumented, and ContextBridge does not mine transcripts. |
| Pre-compaction snapshots | `preCompact` | Unsupported for verbatim capture. There is no Cursor transcript parser, and the hook cannot return a follow-up. |
| Session-end memory saving | `sessionEnd` | Unsupported as a save path. The event has no assistant text. Capture belongs on `afterAgentResponse` or MCP `save_interaction_draft`. |
| Automatic save follow-up | `stop` `followup_message` | Not used. A follow-up would auto-submit a user message. ContextBridge does not press Send. |

Automatic capture stays off until the person authorizes both the hook install and the project/session environment. An unauthorized hook returns `{}` and stores nothing.

## Skills and rules

The repository ships project skills under `.cursor/skills/` and always-on recall rules under `.cursor/rules/`. Those are Cursor agent instructions. They are not hooks. They do not start MCP, activate a session, or submit a message. Claude Desktop does not load Cursor skills or rules. Claude can follow MCP initialize instructions and still asks before each tool call.

MemPalace task and logstream skills coordinate agents. They are not a ContextBridge memory path.
