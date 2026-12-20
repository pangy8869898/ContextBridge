# ContextBridge

**Choose your AI. Take your context with you.**

_Your subscriptions. Your models. Your memory._

ContextBridge is a local-first, model-independent context layer. It gives you three things: freedom to choose the AI application that fits the task, project memory that is not locked inside one application, and control over what is shared, which application receives it, and when access ends. ContextBridge runs no model, needs no API key, and keeps everything on your Mac.

## The problem

Every AI application keeps its own history. Decisions made in one chat do not reach the next tool, so you re-explain the project, paste fragments by hand, and lose track of what was agreed. The more tools you use, the worse it gets.

## What ContextBridge does

- **Keeps project memory in one place.** Approved notes and decisions live in a local SQLite store, organized by project.
- **Lets each application read only what you authorize.** A context session grants one application a fixed set of approved records for a limited time. You can close or revoke it at any time.
- **Brings work back as drafts.** An application can save its output to ContextBridge. Nothing becomes shared memory until you approve it.
- **Works with what you already pay for.** Applications connect over MCP (Model Context Protocol) where they support it. Everywhere else, the clipboard works. ContextBridge never chooses or calls a model, never presses Send, and never reads another product's private API.

## Workflow

```mermaid
flowchart LR
  A[Choose your AI] --> B[Authorize memory]
  B --> C[Transfer context]
  C --> D[Continue working]
  D -- save a draft, approve --> B
```

1. **Choose your AI.** Pick a project and the application you want to work in.
2. **Authorize memory.** Review the exact approved records the application will see. Activate a session that expires on its own.
3. **Transfer context.** The application retrieves that memory through MCP, or you paste it.
4. **Continue working.** The application saves new work as a draft. You approve it, and it is ready for the next application you choose.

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

One local Node.js process owns the database and serves a loopback HTTP API, a dashboard, and a Streamable HTTP MCP endpoint with twelve tools. A SwiftUI macOS app manages projects, memory, and sessions through that API. See [system design](docs/architecture/system-design.md).

## Verified so far

Observed with the real applications on 2026-12-18. Evidence is in [integration results](docs/validation/integration-results.md).

- **Claude Desktop.** It connected over MCP, retrieved approved project memory from an active session (`get_project_context` and `search_project_memory`), and saved its result back as a draft. The draft was then approved and the session revoked.
- **Cursor.** It connected over MCP, listed the ContextBridge tools in an agent chat, and called `get_active_session`.
- **Authorization boundary.** Retrieval is limited to the session's application, project, and selected records, and stops after the session expires, closes, or is revoked. This is covered by the automated suite.
- **Model independence.** The committed suite is 81 automated tests, including a check that the code depends on no model, embedding, or provider SDK.

Not yet verified: a full Claude Desktop → Cursor transfer (blocked by credential scope), any ChatGPT MCP call, and automatic conversation capture.

The Claude Desktop checks used a local build that registers client id `claude-desktop`. The committed source on this branch does not include that client id. On a checkout of this branch, `mcp-client create --client claude-desktop` is rejected. See the [capability matrix](docs/integrations/capability-matrix.md).

## Integration status

| Application    | MCP connection   | Memory retrieval             | Drafts back                  | Clipboard   |
| -------------- | ---------------- | ---------------------------- | ---------------------------- | ----------- |
| Claude Desktop | Verified locally | Verified locally             | Verified locally             | Implemented |
| Cursor         | Verified         | Implemented, not live-tested | Implemented, not live-tested | Implemented |
| ChatGPT        | In progress      | In progress                  | In progress                  | Implemented |

Conversation creation, reopening, automatic capture, and synchronization are tracked separately in the full [capability matrix](docs/integrations/capability-matrix.md), the single source of truth.

## Screenshots and demo

There are no product screenshots in this repository. Screen capture was unavailable when the macOS app was tested. A showcase site with a simulated demo exists only as uncommitted local work, so this branch does not link to it.

## Stack

TypeScript (strict) on Node.js 22.13+, with the built-in `node:sqlite` and FTS5, and a Streamable HTTP and stdio MCP server built on Node's `http` module. The macOS app is SwiftUI. Testing uses Vitest, and the workspace uses pnpm. The Core has no runtime dependency on any model provider.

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
- **Connect an application.** See [Claude Desktop](docs/integrations/claude-desktop.md), [Cursor](docs/integrations/cursor.md), [ChatGPT](docs/integrations/chatgpt.md), or [coding agents](docs/integrations/coding-agents.md). Claude Desktop setup requires the uncommitted client id described above.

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
