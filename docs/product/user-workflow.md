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

The macOS app stays in the menu bar. The original applications stay in their own windows. Open ContextBridge, review Connections, grant Accessibility if asked, create or select a project, then use the menu bar, a global shortcut, or the project window. First-time setup is separate from everyday project creation. Official third-party account authentication is unavailable today, so Connections offers a native application connection instead of a login button. A running application is not a signed-in account.

- **Send to Cursor** copies the latest completed ChatGPT response with that response's Copy control, stores it on the selected project, and inserts it into the Cursor Agent composer.
- **Return to ChatGPT** copies the latest completed Cursor Agent report with the Copy message control in the chat transcript, associates that report with the originating ChatGPT handoff, and inserts it into ChatGPT when the originating conversation can be verified.
- **Current Project** shows the selected project. **Switch Project** changes it and restores that project's native ChatGPT and Cursor associations.
- **Recent Tasks** opens the Activity area, which lists transfers, drafts, and approved memory for the selected project. A transfer can be expanded for its full text, provenance, approval status, and technical receipt.
- **Connections** shows ChatGPT, Cursor, Claude, and Grok cards. Each card separates application, account session, native control, workspace, conversation, Local MCP, MCP tool execution, shared memory, and AI functionality. Verify Connection inspects the native application when Accessibility is trusted. ChatGPT can report Signed in only from a native application-menu Log Out control. Cursor and Claude Desktop stay Not verified unless a reliable native sign-in or sign-out control is visible. A recorded MCP handshake is Local MCP status. It is not account authentication. Shared memory is Retrieval verified only after a recorded retrieval. Connect Account is not shown. Open Native Application, Verify Connection, and Manage Permissions appear only when those actions are supported.
- **Settings** uses General, Keyboard Shortcuts, Permissions, Privacy, About, and Advanced. MCP notes, runtime diagnostics, manual conversation binding, and the paused workspace experiments stay under Advanced. About shows ContextBridge v0.1.0-alpha.8. That version is not a release. The first launch restores the selected project's stored ChatGPT and Cursor associations when those associations exist.

The project window reports ChatGPT and Cursor as not installed, setup required, permission required, or available. Send to Cursor and Return to ChatGPT stay disabled until a project is selected and Accessibility is trusted. A missing Accessibility grant is explained once. Association details stay expandable. Open ChatGPT restores a linked conversation or an associated ChatGPT project name. Open Cursor restores an associated folder. New Project can choose a Cursor folder. Connect applications stores a ChatGPT project name, an optional conversation link, and a Cursor folder. Open ChatGPT Create project fills the native project name and leaves Create project for the person. The chosen Cursor folder is shown with its parent folder. Creating a ContextBridge project does not press Create project in ChatGPT. If a conversation cannot be verified, automatic insertion is refused and a short recovery dialog appears.

A supported ChatGPT thread id is used when one is observed or stored and can be verified. A stored binding is not treated as observed at capture time. When no thread id is visible, Return to ChatGPT uses a content fallback: the originating response must still be visible, including a distinct ending when the response has one. That fallback is not a conversation identifier. If the original conversation cannot be verified, automatic insertion is refused and the report stays on the clipboard. A window title is not a conversation id. Incomplete streaming responses are not captured. Reconstructing a reply from static texts is not used. Returning a report does not approve project memory. Approval stays a separate action. Success and failure are also posted as a notification, so the main window does not have to be open.

ContextBridge stores the text with the project, source, destination, and conversation binding when one exists. It activates the destination, checks that the destination is frontmost, identifies the composer, preserves an unsent draft, inserts the complete text, and reads the composer back. Success is reported only after that independent readback. If the destination, composer, draft, or originating conversation cannot be verified, it refuses insertion and keeps the transferred text on the clipboard. The Cursor prompt deeplink opens a confirmation dialog and is not composer insertion. ContextBridge does not press Create Chat or Send. Copied is not inserted, inserted is not submitted, and neither one is retrieval. MCP can retrieve an authorized task and save a result draft. Listing or retrieving a handoff does not start ChatGPT, Cursor, or inference. The clipboard is read only when you run a transfer or save action. Permissions, diagnostics, and memory management stay in Settings. The paused workspace experiments remain available for reference. The memory-session workflow below is unchanged.

1. **Select a project.** Create, rename, or archive a project in the macOS app sidebar, or through the loopback API.
2. **Save memory.** Text enters as a memory record in one of three ways:
   - In Memory, choose **Import ChatGPT…** and select an extracted export folder or project files. Review the text and select items for this project. Resolve privacy findings and import drafts. After approval, select Cursor and the records to deliver. See [supported inputs](../integrations/chatgpt.md#local-project-import).
   - The person pastes or imports clipboard text and confirms it. It is stored as `approved`. Typed text can be saved as a draft. Importing the same project, client, role, and text again leaves the original record unchanged.
   - An application connected over MCP calls `save_interaction_draft`. It is stored as a `draft`.
   - Session capture, for a confirmed conversation binding. It is stored as a `draft`. No application adapter feeds this yet.
3. **Approve.** Drafts are approved one at a time with `POST /api/v1/memory/messages/:id/approve`, or with Approve in the project Memory view or Activity. Approval changes only the status. The text, source application, and content hash stay as they were. The Memory view can search, filter by source, preview compact context, and delete a draft or approved memory record. Packet messages cannot be deleted there.
4. **Choose the next application.** The project page lets the person pick the destination application and press Continue. That action authorizes only the selected project for that application. An MCP client request does not activate a session. Session and binding tools remain available from Settings → Advanced.
5. **Review.** The person picks records manually, takes the most recent ones, or allows on-demand access. The macOS app offers manual selection only. Recent and on-demand modes are available through the API. The Core builds the delivery text, runs the privacy scanner, and enforces a size limit (32 KiB by default).
6. **Activate.** Activation needs an explicit `confirm: true`. A finding must be acknowledged first. The session lasts 8 hours by default, and at most 24 hours.
7. **Deliver.**
   - **MCP:** the target application calls `get_active_session`, then `get_project_context` or `search_project_memory`. Only records in that session are returned.
   - **Clipboard:** the person copies the delivery text and pastes it. The Core records a `clipboard` delivery and nothing more.
8. **End access.** Close or revoke the session, or let it expire. Later retrieval is refused. Text the application already received is not deleted from that application.
9. **Continue.** Work returned by the new application can be saved as a draft and approved. Then the cycle repeats with any application, in any order.

## What the workflow does not do

- It does not create, rename, or synchronize conversations in the applications. A conversation binding is a link the person pastes.
- It does not press Send, Create Chat, or otherwise submit a message.
- It does not capture chat history automatically.
- A saved handoff, a copied fallback, an inserted composer, an MCP retrieval, and a person pressing Send are different states.

## Packet file handoff (coding agents)

The original workflow writes an immutable packet into a project folder, for an agent that reads files:

1. Create a packet from selected messages (`packet create`), then scan it (`privacy scan`).
2. Prepare and confirm a transfer to a destination such as `claude-code` or `codex`.
3. Export it. Canonical JSON and Markdown are written to `<project>/.contextbridge/outbox/<destination>/`.
4. Open the agent yourself and paste the sentence the CLI prints. That sentence names one path and one packet id.
5. Import the agent's reply with `reply import`. It is linked to the parent packet.

Commands are in [setup](../development/setup.md#cli-quick-reference). The format is in the [packet protocol](../architecture/packet-protocol.md).
