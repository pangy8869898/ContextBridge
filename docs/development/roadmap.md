# Roadmap

Current status lives in the [capability matrix](../integrations/capability-matrix.md). This page lists what comes next and what is blocking it. The phase-by-phase history is in the [archived roadmap](../archive/roadmap-phases-1-4.md) and the [changelog](../../CHANGELOG.md).

## Done

- **Packets.** Immutable packets, canonical JSON hashing, the privacy scanner, file transfers, receipts, recovery, and the CLI.
- **Core server.** The loopback HTTP API, the dashboard, and the clipboard paste box.
- **MCP.** Streamable HTTP with twelve tools, per-application credentials, and the stdio proxy with `--token-file`.
- **Memory.** Project memory with keyword search, drafts and approval, context sessions (review, activate, expire, close, revoke), conversation bindings, and the session capture endpoint.
- **macOS app.** The SwiftUI app over the loopback API.
- **Live checks.** Cursor connected and called a tool. Claude Desktop connected, retrieved approved memory, and saved a draft, on a local build whose client id is not in the committed source.

## Blockers

| Blocker                                | Effect                                                                                                                        | Next step                                                                                                                                     |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Cursor credential scope                | The Claude Desktop → Cursor transfer cannot finish. The active Cursor credential does not include the test project.           | The person creates a Cursor credential for that project, updates the token file, and asks Cursor to call `get_project_context`.               |
| Claude Desktop client id not committed | A checkout of this branch rejects `claude-desktop`, so the verified local setup cannot be repeated from the committed source. | Commit the client id, adapter, and macOS support in a separate code change. This documentation pass does not include those files.             |
| Core does not record MCP handshakes    | `adapters.ts`, diagnostics, and the macOS Apps pane show `disconnected` for applications that have connected.                 | Record a handshake event in the Core and derive the state from it. This is a code change and was not part of the documentation pass.          |
| Live revocation refusal not observed   | Revocation is tested only in automated tests.                                                                                 | Ask the application to retrieve after revoking, and record the `SESSION_INACTIVE` refusal.                                                    |
| ChatGPT MCP                            | No ChatGPT tool call has been observed.                                                                                       | Configure the ChatGPT app's stdio server and record whether it calls a tool.                                                                  |
| Draft approval in the macOS app        | Drafts can be approved only through the API.                                                                                  | Add an approve control to the Memory pane.                                                                                                    |
| Live ChatGPT browser check             | The browser experiment has run only on fixtures.                                                                              | Run the unpacked check on a real tab (see `experiments/browser-compatibility/README.md`), then decide whether an extension is worth building. |
| Claude Code and Codex reading a packet | The file handoff is unconfirmed.                                                                                              | Complete the [demo handoff](../integrations/coding-agents.md#demo-workspace) and import the reply.                                            |
| Screenshots                            | The README has no real product screenshots.                                                                                   | Capture the macOS app with Screen Recording enabled.                                                                                          |
| Formatting                             | `format:check` fails on existing source and app files.                                                                        | Run Prettier on those files in a separate code change.                                                                                        |
| `mcp-stdio` usage text                 | The CLI usage line does not mention `--token-file`.                                                                           | Update the usage string in `cli.ts`.                                                                                                          |

## Next

- **Automatic capture.** An Accessibility or extension adapter feeds confirmed-binding capture into `capture-message` as drafts. It needs a trusted probe that can see chat text, which so far it cannot.
- **Conversation reopening.** Live-test reopening ChatGPT and Claude Desktop chats from stored bindings.
- **Packaging.** A signed app and a launch agent for the Core.

## Later

- **Redaction of attachment bytes.**
- **Insertion without sending.** Insertion into a composer, only with an explicit per-use confirmation, and never pressing Send.

## Future direction (not implemented)

- **Agentic teams.** Independent AI applications working from shared, authorized task context. ContextBridge would remain the governed memory layer. It would not run, schedule, or coordinate agents.

## Not planned

- **No model integration.** No model calls, embeddings, vector search, or model routing.
- **No cloud.** No cloud sync, accounts, or multi-user stores.
- **No private APIs.** No reading of private provider APIs or session files.
