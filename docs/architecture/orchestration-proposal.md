# Agent orchestration proposal

Status: planned. This page is not implemented. ContextBridge still stores and copies information. It does not call a model, start an application, or press Send.

The current Core already has projects, approved memory, MCP credentials, context sessions, native handoffs, and receipts. Those pieces are the base for later orchestration. They are not an agent runtime.

## Agent Registry

A registry would record applications the person has authorized, not models discovered on the network.

Each entry would keep:

- client id
- display name
- credential id
- granted project ids
- declared capabilities
- last observed MCP handshake, kept separate from retrieval

A registry row would not mean the application is running. Process detection, account session, MCP handshake, and memory retrieval would stay separate states.

## Task Queue

A task would be a stored request for one project and one destination client.

Proposed fields:

- task id
- project id
- source client
- destination client
- selected text or memory ids
- lifecycle
- created time

Creating a task would not launch the destination. The existing handoff record is the closest implemented object. A later queue should reuse handoff ids rather than invent a second store of the same text.

## Agent Orchestrator

The orchestrator would be a local state machine over stored tasks. It would not call a provider API.

Allowed actions:

- create a task after the person confirms
- mark delivery evidence
- wait for a result draft
- present that draft for approval
- stop when permission is missing or revoked

Forbidden actions:

- choosing a model
- spawning `claude`, `codex`, or `grok`
- pressing Send
- reading another product's private API
- treating a receipt as proof that a model accepted the work

## Task Status Tracking

Reuse the current handoff lifecycle: `created`, `delivered`, `awaiting_execution`, `result_captured`, `result_returned`, `completed`, `failed`, `cancelled`.

Each transition would require the matching evidence already used by handoffs. Copied would stay distinct from inserted. A result draft would stay distinct from approved memory.

## Result Feedback Loop

1. Destination application saves a result draft through MCP or a user-confirmed import.
2. The person reviews the draft.
3. Approval writes project memory.
4. Another authorized client can retrieve that memory.

The loop stays user-controlled. Automatic approval would remain a project setting the person turns on, not a hidden default for every project.

## Memory Versioning

Packets are already immutable. Memory records currently keep original text, source, and content hash. A later version table could record:

- record id
- revision number
- previous revision id
- captured time
- authorization status

A change would insert a new revision. It would not rewrite the previous text in place. Search would return the approved revision the person selected.

## Permission and Approval Engine

Keep the current split:

- credential project scope
- optional auto-share for connected Cursor and Codex local memory
- context sessions for reviewed delivery
- draft versus approved
- immediate revoke

A later engine would evaluate those checks in one place before any read or write. Revocation would continue to take effect on the next request. The engine would not infer permission from a running process or a previous handshake.

## What this phase does not add

- autonomous agent execution
- a task runner that starts another application
- model calls
- cloud queues
- credential collection from AI accounts
