# ContextBridge

**Choose your AI. Take your context with you.**

_Your subscriptions. Your models. Your memory._

ContextBridge is a local-first context layer for the AI applications you already use. The current macOS development version is v0.1.0-alpha.8. That version is not a release. ContextBridge runs no model, needs no API key, and keeps project memory on your Mac.

| Theme                 | What it means                                                                                                            |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| **AI Taste**          | Choose the application and model that fit the task. Keep the subscriptions and interfaces you already have.              |
| **Agent Memory**      | Project context lives in one local store, so it is not locked inside a single application.                               |
| **Agent Governance**  | You decide what is shared, which application receives it, and when that access ends.                                     |
| **Great Convergence** | Independent AI platforms keep their own history. ContextBridge is a step toward carrying authorized context across them. |

## The problem

Every AI application keeps its own history. A decision made in one chat does not reach the next tool, so you re-explain the project, paste fragments by hand, and lose track of what was agreed.

## What ContextBridge does

- **Keeps project memory in one place.** Approved notes and decisions live in a local SQLite store, organized by project.
- **Lets each application read only what you authorize.** A context session grants one application a fixed set of approved records for a limited time. You can close or revoke it at any time.
- **Brings work back as drafts.** An application can save its output to ContextBridge. Nothing becomes shared memory until you approve it.
- **Works with what you already pay for.** ChatGPT and Cursor stay in their own windows. ContextBridge sends selected text between them. Applications connect over MCP where they support it. Everywhere else, the clipboard works. ContextBridge never chooses or calls a model, never presses Send, and never reads another product's private API.

## Workflow

```mermaid
flowchart LR
  A[Choose your AI] --> B[Authorize memory]
  B --> C[Transfer context]
  C --> D[Continue working]
  D -- save a draft, approve --> B
```

1. **Open ContextBridge.** Review Connections, grant Accessibility if asked, then create or select a project. Account session, native control, MCP, and a running application are different states.
2. **Transfer.** Send the latest ChatGPT response to Cursor, or return the Cursor report to ChatGPT. The original applications stay in their own windows. Send is never pressed.
3. **Review activity.** Transfers, drafts, and approved memory stay on the selected project. A draft is not shared until you approve it.
4. **Authorize memory when needed.** An application that reads project memory through MCP still needs an explicit session.

Details are in the [user workflow](docs/product/user-workflow.md).

## Architecture

```mermaid
flowchart LR
  subgraph Apps[Your AI applications]
    CD[Claude Desktop]
    CU[Cursor]
    CG[ChatGPT]
  end
  P[mcp-stdio proxy<br/>per-app credential]
  subgraph Core[ContextBridge Core · 127.0.0.1 only]
    M[MCP endpoint]
    API[Loopback API]
    S[Sessions · approval · privacy scan]
  end
  DB[(SQLite<br/>~/.contextbridge)]
  MAC[macOS app] --> API
  CD --> P
  CU --> P
  CG -. in progress .-> P
  P --> M
  M --> S
  API --> S
  S --> DB
```

One local Node.js process owns the database and serves a loopback HTTP API, a dashboard, and a Streamable HTTP MCP endpoint with sixteen tools. A SwiftUI macOS app sends selected text between the installed ChatGPT and Cursor apps. The original applications stay in their own windows. See [system design](docs/architecture/system-design.md).

The interactive product demo and the architecture visualization are in [`apps/showcase`](apps/showcase/README.md). The demo is a browser simulation with sample data. It does not read `~/.contextbridge` and does not call an AI application.

## Product demo

From the repository root, with Node.js 22.13 or newer:

```bash
pnpm install
pnpm --filter @contextbridge/showcase dev
```

For a development Core plus the showcase preview:

```bash
pnpm dev
```

That command uses a separate database under `.tmp/contextbridge-dev` and serves `http://127.0.0.1:4173/`. The demo remains simulated. Live project memory is on `#develop`. See [localhost development](docs/development/localhost.md).

The showcase source is in this repository. GitHub Pages is not published yet. See [showcase hosting](apps/showcase/README.md#github-pages).

## Verified so far

Observed with the real applications. Evidence is in [integration results](docs/validation/integration-results.md). A handshake is not interoperability: each later step is recorded separately.

- **Claude Desktop.** It connected over MCP, retrieved approved project memory from an active session, and saved its result back as a draft. It later retrieved a Cursor contribution with source and approval status. After a Core restart, a full Claude quit and reopen restored the installed-runtime handshake.
- **Cursor.** It connected over MCP, retrieved an approved Claude Desktop record, and saved a draft. On 2026-12-21 the config was pointed at the installed runtime. Cursor has not started that proxy again.
- **ChatGPT.** Continue copied approved text. The text was not inserted, and Send was not pressed. No ChatGPT tool call has been observed.
- **Authorization boundary.** Retrieval is limited to the session's application, project, and selected records, and stops after the session expires, closes, or is revoked.
- **Model independence.** Automated tests check that the code depends on no model, embedding, or provider SDK.

## Integration status

| Application    | MCP connection           | Memory retrieval             | Drafts back                  | Clipboard                    |
| -------------- | ------------------------ | ---------------------------- | ---------------------------- | ---------------------------- |
| Claude Desktop | Implemented and verified | Implemented and verified     | Implemented and verified     | Implemented and verified |
| Cursor         | Implemented and verified | Implemented and verified     | Implemented and verified     | Implemented and verified |
| ChatGPT        | In progress              | In progress                  | In progress                  | Implemented and verified for copy |
| Grok           | Unsupported              | Unsupported                  | Unsupported                  | Clipboard fallback |

| Capability                                          | Status                                                                                                                                                  |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cross-application transfer                          | Implemented and verified for Claude Desktop and Cursor. ChatGPT and Grok web panels can copy; signed-in insert is not verified.                         |
| Conversation creation, binding, and reopening       | Claude Desktop reopen was verified from a pasted chat URL. ChatGPT and Grok web panels can store an official conversation URL. Cursor has no conversation link. |
| Automatic conversation capture                      | Off until a conversation is linked and capture is allowed. Captured text stays a draft. Signed-in capture is not verified. Manual import remains available. |
| ChatGPT and Grok official web panels                | Logged-out chatgpt.com and grok.com pages loaded in the workspace on 2026-12-21. Signed-in interaction is not verified.                                 |
| Claude Code and Codex file handoff                  | Implemented, not live-tested.                                                                                                                           |
| [ChatGPT project import](docs/integrations/chatgpt.md#local-project-import) | Implemented, not live-tested. Preview extracted chats or selected files and import local drafts for later Cursor delivery. |
| Automatic chat synchronization                      | Unsupported. This is not a goal.                                                                                                                        |
| Agentic teams                                       | Planned future direction. ContextBridge does not run or coordinate agents.                                                                              |

The full [capability matrix](docs/integrations/capability-matrix.md) is the single source of truth.

## Screenshots

The showcase site uses labeled placeholders. Those frames are not reconstructions of the native interface. Live macOS window captures are recorded in [integration results](docs/validation/integration-results.md).

## Stack

TypeScript (strict) on Node.js 22.13+, with the built-in `node:sqlite` and FTS5, and a Streamable HTTP and stdio MCP server built on Node's `http` module. The macOS app is SwiftUI. The showcase is React, Vite, and Tailwind. Testing uses Vitest, and the workspace uses pnpm. The Core has no runtime dependency on any model provider.

## Getting started

```bash
corepack enable && corepack prepare pnpm@10.15.1 --activate
pnpm install
pnpm run build
pnpm test

node packages/core/dist/cli.js init
node packages/core/dist/cli.js serve        # Core on 127.0.0.1:47321
```

- **macOS app.** Run `apps/macos/build-app.sh && open .tmp/ContextBridge.app`.
- **Connect an application.** See [Claude Desktop](docs/integrations/claude-desktop.md), [Cursor](docs/integrations/cursor.md), [ChatGPT](docs/integrations/chatgpt.md), or [coding agents](docs/integrations/coding-agents.md).
- **Showcase.** See [apps/showcase/README.md](apps/showcase/README.md).

Full instructions are in [development setup](docs/development/setup.md).

## Documentation

- [Docs index and terminology](docs/README.md)
- **Product:** [vision](docs/product/vision.md), [user workflow](docs/product/user-workflow.md)
- **Architecture:** [system design](docs/architecture/system-design.md), [memory system](docs/architecture/memory-system.md), [MCP integration](docs/architecture/mcp-integration.md), [security and privacy](docs/architecture/security-and-privacy.md), [HTTP API](docs/architecture/http-api.md), [packet protocol](docs/architecture/packet-protocol.md)
- **Integrations:** [capability matrix](docs/integrations/capability-matrix.md)
- **Development:** [setup](docs/development/setup.md), [testing](docs/development/testing.md), [roadmap](docs/development/roadmap.md)
- **Evidence:** [integration results](docs/validation/integration-results.md), [changelog](CHANGELOG.md)
- **History:** [original research notes](docs/research/README.md), [archive](docs/archive/README.md)

## License

MIT. Ported files keep their original copyright notices. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
