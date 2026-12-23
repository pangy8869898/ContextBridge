---
name: contextbridge-remember
description: Save important new ContextBridge project results, decisions, and implementation reports as unapproved drafts. Use after completing a project task, recording an architectural decision, or producing a result another application should later retrieve. Do not save routine chatter or duplicate an existing record.
---

# ContextBridge remember

After a completed project result, save it as a draft. A draft is not shared until the person approves it in ContextBridge.

## What to save

Save:

- a completed task result
- an architectural or product decision
- an implementation report another application should continue from
- a blocker that remains unresolved

Do not save greetings, tool traces, secrets, or the same text twice.

## Protocol

1. If ContextBridge tools are missing, use the `contextbridge-setup` skill. Do not write files as a substitute for project memory.
2. Call `get_active_session`. If the list is empty, tell the person to authorize this project and Cursor in ContextBridge. Do not invent a session id.
3. Call `save_interaction_draft` once with the completed result. Keep the original wording.
4. Tell the person the result is a draft and is not available to other applications until they approve it.
5. Do not approve memory. Do not call a tool that would mark the draft approved.

If the project capture policy is manual, automatic drafts are refused. Ask the person to save the result in ContextBridge.
