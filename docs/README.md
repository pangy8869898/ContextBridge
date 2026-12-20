# ContextBridge documentation

Start with the [main README](../README.md). The [capability matrix](integrations/capability-matrix.md) is the single source of truth for what works today. Every other page links to it instead of restating status.

## Map

| Folder                           | Contents                                                                                                                                                                                                                                                                                                        |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`product/`](product/)           | [Vision](product/vision.md) and the [user workflow](product/user-workflow.md).                                                                                                                                                                                                                                  |
| [`architecture/`](architecture/) | [System design](architecture/system-design.md), [memory system](architecture/memory-system.md), [MCP integration](architecture/mcp-integration.md), [packet protocol](architecture/packet-protocol.md), [HTTP API](architecture/http-api.md), and [security and privacy](architecture/security-and-privacy.md). |
| [`integrations/`](integrations/) | [Capability matrix](integrations/capability-matrix.md), [ChatGPT](integrations/chatgpt.md), [Claude Desktop](integrations/claude-desktop.md), [Cursor](integrations/cursor.md), and [Claude Code, Codex, and Grok](integrations/coding-agents.md).                                                              |
| [`development/`](development/)   | [Setup](development/setup.md), [testing](development/testing.md), and the [roadmap](development/roadmap.md).                                                                                                                                                                                                    |
| [`validation/`](validation/)     | [Integration results](validation/integration-results.md): what was observed with real applications, and what was not.                                                                                                                                                                                           |
| [`research/`](research/)         | The original design notes, copied unmodified. They describe intent, not the current code.                                                                                                                                                                                                                       |
| [`archive/`](archive/)           | Superseded status logs and setup notes, kept for history.                                                                                                                                                                                                                                                       |

## Terms

These words mean one thing across every page.

| Term                   | Meaning                                                                                                                                                                                                                                            |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Project**            | A named unit of work in the local store. Memory, sessions, credentials, and packets are scoped to a project.                                                                                                                                       |
| **Application**        | An AI product the person already uses, such as ChatGPT, Claude Desktop, or Cursor. Identified by a **client id**. The committed ids are `chatgpt`, `claude-code`, `codex`, `cursor`, and `grok`. A local uncommitted change adds `claude-desktop`. |
| **Model**              | The model running inside an application, such as a GPT, Claude, or Grok model. ContextBridge never selects, calls, or infers a model. A model name is optional metadata.                                                                           |
| **Conversation**       | A chat inside an application. ContextBridge stores a conversation row (table `sessions`) to group messages, and it does not control the chat in the application.                                                                                   |
| **Memory record**      | One stored message or imported file in a project. Its `authorization_status` is `draft` or `approved`. Only approved records can be shared.                                                                                                        |
| **Draft**              | A memory record written by an application through MCP (`save_interaction_draft`) or by session capture. It is not shared until the person approves it.                                                                                             |
| **Context session**    | A person-approved grant that lets one application read a fixed set of approved memory records in one project until it expires, is closed, or is revoked. Table `context_sessions`.                                                                 |
| **Credential**         | An MCP client credential: a bearer token bound to one client id and a list of projects. The token is shown once and stored only as a SHA-256 hash. It is separate from the dashboard token.                                                        |
| **Dashboard token**    | `config/auth-token`, used by the dashboard, the macOS app, and local scripts to call the loopback API. It cannot call MCP.                                                                                                                         |
| **Binding**            | A link the person declares between a project and a specific conversation in an application, such as a pasted chat URL.                                                                                                                             |
| **Packet**             | An immutable, hashed selection of messages, used for file handoff and per-packet read grants. A change is a new packet.                                                                                                                            |
| **Transfer / receipt** | A transfer is one decision to offer a packet to one destination. A receipt records one check. A matching file hash is not evidence that an application read the file.                                                                              |
| **Core**               | The local Node.js process (`contextbridge serve`) that owns the SQLite store, the loopback API, the dashboard, and the MCP endpoint.                                                                                                               |

## Moved files

These pages were merged on 2026-12-18. Some older text, including `docs/research/README.md`, which stays unmodified, still uses the old paths.

| Old path                                                                          | New location                                                                                                                     |
| --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `docs/architecture.md`, `docs/macos-architecture.md`, `docs/adapter-interface.md` | [architecture/system-design.md](architecture/system-design.md)                                                                   |
| `docs/protocol.md`                                                                | [architecture/packet-protocol.md](architecture/packet-protocol.md)                                                               |
| `docs/security.md`                                                                | [architecture/security-and-privacy.md](architecture/security-and-privacy.md)                                                     |
| `docs/api.md`                                                                     | [architecture/http-api.md](architecture/http-api.md)                                                                             |
| `docs/mcp.md`                                                                     | [architecture/mcp-integration.md](architecture/mcp-integration.md) and the [integration pages](integrations/)                    |
| `docs/project-memory.md`, `docs/context-sessions.md`                              | [architecture/memory-system.md](architecture/memory-system.md)                                                                   |
| `docs/product-vision.md`                                                          | [product/vision.md](product/vision.md)                                                                                           |
| `docs/development.md`, `docs/macos-development.md`                                | [development/setup.md](development/setup.md)                                                                                     |
| `docs/roadmap.md`                                                                 | [development/roadmap.md](development/roadmap.md), with history in [archive/roadmap-phases-1-4.md](archive/roadmap-phases-1-4.md) |
| `docs/claude-code-handoff.md`                                                     | [integrations/coding-agents.md](integrations/coding-agents.md)                                                                   |
| `docs/live-integration-tests.md`, `docs/client-capabilities.md`                   | [validation/integration-results.md](validation/integration-results.md), with history in [archive/](archive/)                     |
| `docs/macos.md`                                                                   | [integrations/](integrations/), with history in [archive/macos-chatgpt-grok-setup.md](archive/macos-chatgpt-grok-setup.md)       |

## Writing rules

- State what is implemented and what is only planned. Link to the capability matrix rather than repeating status.
- Record evidence with a date and what was observed. A configured server, a running process, or a passing unit test is not a live application test.
- Do not publish tokens, private conversation text, personal information, or absolute paths from a specific machine. Use `~/.contextbridge` and repository-relative paths.
- Do not edit `docs/research/`. Correct it in the active docs instead.
