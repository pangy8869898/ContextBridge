# Roadmap

Current status lives in the [capability matrix](../integrations/capability-matrix.md). This page lists what comes next and what is blocking it. The phase-by-phase history is in the [archived roadmap](../archive/roadmap-phases-1-4.md) and the [changelog](../../CHANGELOG.md).

## Done

- **Packets.** Immutable packets, canonical JSON hashing, the privacy scanner, file transfers, receipts, recovery, and the CLI.
- **Core server.** The loopback HTTP API, the dashboard, and the clipboard paste box.
- **MCP.** Streamable HTTP with sixteen tools, per-application credentials, and the stdio proxy with `--token-file`. Listing a handoff does not start an application.
- **Native transfers.** The menu-bar app sends the latest completed ChatGPT response to Cursor and returns the latest Cursor report to the originating ChatGPT conversation. A trusted live check of that capture and insertion path verified both directions on 2026-12-21. ContextBridge button delivery still needs Accessibility on the current app copy. The workspace redesign is paused.
- **Memory.** Project memory with keyword search, drafts and approval, context sessions (review, activate, expire, close, revoke), conversation bindings, and the session capture endpoint.
- **macOS app.** The SwiftUI app over the loopback API.
- **Live checks.** Cursor and Claude Desktop connected. Bidirectional project-memory transfer was observed, including source and approval status.

## Blockers

| Blocker                                | Effect                                                                                                              | Next step                                                                                                                                     |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Cursor MCP after the runtime switch    | The Cursor config points at the installed runtime, and the proxy is not running.                                    | Turn the ContextBridge server off and on in Cursor, then open a new agent chat.                                                               |
| ChatGPT MCP                            | No ChatGPT tool call has been observed.                                                                             | Configure the ChatGPT app's stdio server and record whether it calls a tool.                                                                  |
| Draft approval in the macOS app        | The Memory pane has an Approve control. It has not been live-tested.                                                | Approve one draft in the running app and confirm the record becomes shared only after that action.                                             |
| Live ChatGPT browser check             | The browser experiment has run only on fixtures.                                                                    | Run the unpacked check on a real tab (see `experiments/browser-compatibility/README.md`), then decide whether an extension is worth building. |
| Claude Code and Codex reading a packet | The file handoff is unconfirmed.                                                                                    | Complete the [demo handoff](../integrations/coding-agents.md#demo-workspace) and import the reply.                                            |
| Screenshots                            | The README has no real product screenshots. The app process can start without a capturable window.                  | Open the macOS app so its window is visible, then capture sanitized screenshots.                                                              |
| Formatting                             | `format:check` fails on existing source and app files.                                                              | Run Prettier on those files in a separate code change.                                                                                        |
| `mcp-stdio` usage text                 | The CLI usage line does not mention `--token-file`.                                                                 | Update the usage string in `cli.ts`.                                                                                                          |

## Next

- **Automatic capture.** An Accessibility or extension adapter feeds confirmed-binding capture into `capture-message` as drafts. It needs a trusted probe that can see chat text, which so far it cannot.
- **Conversation reopening.** Claude Desktop reopen was observed from a stored binding. ChatGPT reopen still needs a pasted thread link. A person can mark a stored link stale. The application still does not report that a chat is gone.
- **Packaging.** A signed app and a launch agent for the Core.

## Later

- **Redaction of attachment bytes.**
- **Insertion without sending.** The insertion path is implemented. Live verification still needs Accessibility re-granted to the current ad-hoc signed copy. Send is never pressed.

## Future direction (not implemented)

- **Agentic teams.** Independent AI applications working from shared, authorized task context. ContextBridge would remain the governed memory layer. It would not run, schedule, or coordinate agents.

## Not planned

- **No model integration.** No model calls, embeddings, vector search, or model routing.
- **No cloud.** No cloud sync, accounts, or multi-user stores.
- **No private APIs.** No reading of private provider APIs or session files.
