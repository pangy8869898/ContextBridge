# User workflow

The main workflow moves approved project memory from one application to another. The older packet-file workflow for coding agents is at the end.

What each step has been observed doing with real applications is in the [capability matrix](../integrations/capability-matrix.md).

## Memory workflow

```mermaid
flowchart LR
  A[Work in an AI app] --> B[Save to ContextBridge]
  B --> C{Approve?}
  C -- yes --> D[Approved project memory]
  C -- no --> X[Stays a draft]
  D --> E[Choose the next app]
  E --> F[Review and activate a context session]
  F --> G[App retrieves through MCP<br/>or the person pastes]
  G --> A
  F -. close / revoke / expire .-> H[Access ends]
```

The macOS app opens on the hybrid workspace: select a project, then use the enabled AI panels. ChatGPT and Grok are official web panels. Cursor and Claude Desktop stay in their own windows. The previous Work pane remains under Settings → Manage. No session is activated before Continue. Continue authorizes the selected approved memory if that application has no matching active session. For Cursor and Claude Desktop it copies that text and opens the native application. For ChatGPT and Grok it tries to insert into the official composer only when the open conversation matches a linked URL; otherwise it copies. Send is never pressed. Switching applications keeps the project selected and shows that application's own authorization. It does not give the new application another application's session. Returning to an application reuses that application's still-active session only when the authorized records still match the current selection. Copied is not inserted, inserted is not submitted, and neither one is retrieval. After a session is revoked, Copy stays disabled until a new session is active. The Work pane shows the project, the application, the conversation, the selected memory, authorization, other applications' remaining sessions, and whether retrieval has been recorded. Authorization is not retrieval. The app remembers the last project and application across relaunch. The steps below are the same workflow.

1. **Select a project.** Create, rename, or archive a project in the macOS app sidebar, or through the loopback API.
2. **Save memory.** Text enters as a memory record in one of three ways:
   - The person pastes or imports clipboard text and confirms it. It is stored as `approved`. Typed text can be saved as a draft. Importing the same project, client, role, and text again leaves the original record unchanged.
   - An application connected over MCP calls `save_interaction_draft`. It is stored as a `draft`.
   - Session capture, for a confirmed conversation binding. It is stored as a `draft`. No application adapter feeds this yet.
3. **Approve.** Drafts are approved one at a time with `POST /api/v1/memory/messages/:id/approve`, or with Approve in the macOS Memory pane. Approval changes only the status. The text, source application, and content hash stay as they were.
4. **Choose the next application.** The person picks the target application for a new context session (the macOS app's Context and Session panes).
5. **Review.** The person picks records manually, takes the most recent ones, or allows on-demand access. The macOS app offers manual selection only. Recent and on-demand modes are available through the API. The Core builds the delivery text, runs the privacy scanner, and enforces a size limit (32 KiB by default).
6. **Activate.** Activation needs an explicit `confirm: true`. A finding must be acknowledged first. The session lasts 8 hours by default, and at most 24 hours.
7. **Deliver.**
   - **MCP:** the target application calls `get_active_session`, then `get_project_context` or `search_project_memory`. Only records in that session are returned.
   - **Clipboard:** the person copies the delivery text and pastes it. The Core records a `clipboard` delivery and nothing more.
8. **End access.** Close or revoke the session, or let it expire. Later retrieval is refused. Text the application already received is not deleted from that application.
9. **Continue.** Work returned by the new application can be saved as a draft and approved. Then the cycle repeats with any application, in any order.

## What the workflow does not do

- It does not create, rename, or synchronize conversations in the applications. A conversation binding is a link the person pastes.
- It does not insert text into a composer or press Send.
- It does not capture chat history automatically.

## Packet file handoff (coding agents)

The original workflow writes an immutable packet into a project folder, for an agent that reads files:

1. Create a packet from selected messages (`packet create`), then scan it (`privacy scan`).
2. Prepare and confirm a transfer to a destination such as `claude-code` or `codex`.
3. Export it. Canonical JSON and Markdown are written to `<project>/.contextbridge/outbox/<destination>/`.
4. Open the agent yourself and paste the sentence the CLI prints. That sentence names one path and one packet id.
5. Import the agent's reply with `reply import`. It is linked to the parent packet.

Commands are in [setup](../development/setup.md#cli-quick-reference). The format is in the [packet protocol](../architecture/packet-protocol.md).
