# System design

ContextBridge is one local Node.js process (the **Core**) plus thin clients around it. The Core owns the only database. Every other piece calls it over loopback.

```mermaid
flowchart TB
  subgraph Apps["AI applications (unchanged, chosen by the person)"]
    CD[Claude Desktop]
    CU[Cursor]
    CG[ChatGPT]
  end
  subgraph Clients["ContextBridge clients"]
    MAC[macOS app<br/>SwiftUI]
    DASH[Dashboard<br/>static web page]
    CLI[CLI]
    STDIO[mcp-stdio proxy]
  end
  subgraph Core["Core · contextbridge serve · 127.0.0.1:47321"]
    API["/api/v1 · dashboard token"]
    MCP["/mcp · per-app credential"]
    AUTH[Projects · sessions · approval · privacy scan]
  end
  DB[(SQLite · ~/.contextbridge/context.db<br/>FTS5 keyword search)]

  CD -- stdio --> STDIO
  CU -- stdio --> STDIO
  CG -. planned .-> STDIO
  STDIO -- HTTP --> MCP
  MAC --> API
  DASH --> API
  CLI --> AUTH
  API --> AUTH
  MCP --> AUTH
  AUTH --> DB
```

## Components

| Component       | Location                              | Role                                                                                                                                                      |
| --------------- | ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Protocol        | `packages/protocol`                   | Packet schemas, canonical JSON, SHA-256, Markdown rendering, selection scopes, the static client list, and receipt names. No I/O.                         |
| Privacy scanner | `packages/privacy`                    | Heuristic detection of likely secrets and personal data. Pure functions. It never edits text in place.                                                    |
| Core store      | `packages/core/src/store.ts`, `db.ts` | SQLite through `node:sqlite`. Projects, conversations, messages, immutable packets, transfers, receipts, artifacts, credentials, native handoffs, and migrations 1–9. |
| Memory system   | `packages/core/src/memory.ts`         | Memory records, drafts, approval, context sessions, conversation bindings, session capture, and diagnostics. See [memory system](memory-system.md).       |
| HTTP server     | `packages/core/src/server.ts`         | One listener on `127.0.0.1`: `/api/v1`, the dashboard files, and `POST /mcp`. See [HTTP API](http-api.md).                                                |
| MCP endpoint    | `packages/core/src/mcp.ts`            | Streamable HTTP JSON-RPC with sixteen tools. See [MCP integration](mcp-integration.md).                                                                    |
| stdio proxy     | `packages/core/src/mcp-stdio.ts`      | `contextbridge mcp-stdio` forwards line-delimited JSON-RPC from an application to `/mcp`. It retries a brief loopback failure and never opens the database. |
| Installed runtime | `packages/core/src/runtime-install.ts` | `contextbridge install-runtime` copies the built Core into the storage directory. It does not edit application configuration. |
| Adapter reports | `packages/core/src/adapters.ts`       | Declared, static capability states per application. Nothing is probed to build them.                                                                      |
| Account capabilities | `packages/core/src/account-capabilities.ts` | Declared account-integration states. A running application is not a connected account. Official sign-in stays unavailable until a provider registers this application. |
| CLI             | `packages/core/src/cli.ts`            | Store operations, `serve`, `recover`, `mcp-client`, and `mcp-stdio`.                                                                                      |
| Dashboard       | `apps/dashboard`                      | Browser UI for live shared memory, packets, the clipboard paste box, read grants, and reply drafts. Served by the Core.                                   |
| Showcase        | `apps/showcase`                       | Static product site. The demo is simulated. `pnpm dev` adds a Development panel against a separate local Core. See [localhost development](../development/localhost.md). |
| macOS app       | `apps/macos`                          | Native ChatGPT and Cursor transfers over the loopback API. The default window is Projects, Connections, Activity, and Settings. The original applications stay in their own windows. The menu bar, configurable shortcuts, and Services run the same user-triggered actions. The paused workspace experiments remain in the tree. The previous management screens remain under Settings → Advanced. Host process and config checks run off the main actor. See [integration layers](integration-layers.md). |
| AX diagnostic   | `apps/macos-accessibility-diagnostic` | Read-only Accessibility probe. It is not linked from the Core or the app.                                                                                 |
| Browser test    | `experiments/browser-compatibility`   | Fixture-level ChatGPT page extraction and composer checks. The Core does not import it.                                                                   |

## Storage

Personal store, which `--storage` can override:

```text
~/.contextbridge/            mode 0700
  context.db                 mode 0600, WAL
  attachments/<sha256>
  config/auth-token          dashboard token, mode 0600
  config/settings.json
  config/paired-extensions.json
  config/<client>-mcp.env    MCP token files the person creates (convention), mode 0600
  core.pid                   written by serve
```

Project exchange folder, written only after a confirmed file transfer:

```text
<project root>/.contextbridge/
  inbox/                                  created, never read
  outbox/<destination>/<packet-id>.json
  outbox/<destination>/<packet-id>.md
  manifest.json
```

`inbox/` is created and never scanned. Outbox files are imported only when the person passes that path to `reply import` or `packet import`.

## Packets, transfers, and receipts

- **One packet row.** A packet is stored once. Two transfers of it, for example to Claude Code and Codex, write two paths and do not copy the row.
- **Re-importing.** Importing the same envelope again is a no-op. A different body under the same id is rejected.
- **Transfer states** are `prepared`, `confirmed`, `file_written`, `failed`, and `cancelled`.
- **Receipts** are append-only checks. File integrity, composer verification, and "the person marked this submitted" are separate receipts, and none of them means a model accepted the work. Their names and limits are in `packages/protocol/src/receipts.ts`. Concord's migration 013 is the design reason they are separate. No Concord code is in this repository.

The format is in the [packet protocol](packet-protocol.md).

## Adapter declarations

`packages/core/src/adapters.ts` declares capability states for ChatGPT, Cursor, and Claude Desktop, and the macOS Apps pane displays them. The states are `supported`, `unverified`, `permission_required`, `disconnected`, and `unsupported`. Nothing is probed to produce them. A detected process is shown separately and is never a connection.

`packages/protocol/src/clients.ts` keeps static flags per client: page capture, composer insertion, packet file read, and reply file write. `adapter_shipped` is `false` for every client, and the flags never authorize the Core to act. A new application should be a new client id plus an adapter, not a change to packet hashing.

Observed status is in the [capability matrix](../integrations/capability-matrix.md). It differs from these declarations where live tests have gone further.

## Identity model

Four identities stay separate:

- **Application:** bundle id and executable. Cursor's bundle id is `com.todesktop.230313mzl4w4u92`, even when its localized display name is Grok Build. Claude Desktop is `com.anthropic.claudefordesktop`. ChatGPT is `com.openai.chat` (Classic) or `com.openai.codex` (the newer app).
- **Model:** a string such as a model name, recorded only if the source reported it. Never inferred.
- **Workspace:** the folder an application has open. It is not a client id.
- **MCP client:** the credential's `clientId`. A credential for `cursor` cannot read a session created for `claude-desktop`.

The client ids are `chatgpt`, `claude-code`, `claude-desktop`, `codex`, `cursor`, and `grok` (`packages/protocol/src/clients.ts`). `claude-code` is the coding agent, not the desktop app.

## macOS app and Core lifecycle

On launch, the app checks `127.0.0.1:47321/api/v1/health`:

- If a healthy Core answers and reports schema migration 10 or newer, the app reuses it.
- If a healthy Core is older than this app, the app restarts a Core it started, or a leftover Core from this app bundle. It does not use an incompatible Core started from somewhere else.
- If the port is open, health failed, and `core.pid` names a live process, the app leaves that process alone.
- If the port is open and health failed with no live recorded process, the app reports a conflict.
- If the port is closed, the app starts `contextbridge serve`, even when `core.pid` names a live pid. A live pid with a closed port is treated as stale, including pid reuse.
- After starting a Core, the app waits for health and reports a recovery action if health never arrives.

Quitting the app stops only a Core it started. The app reads the dashboard token from the store and does not display it.

Host checks that list processes or read application config files run in `HostProbe` on a detached task. They drain the command output while the process runs, and they stop a command that exceeds its timeout. The main actor does not wait on that pipe.

A Core update and a native-app rebuild are separate. `install-runtime` replaces the installed Core that MCP launchers start. Rebuilding the macOS app is required only when Swift source changes. An ad-hoc rebuild changes the app's signature hash and can drop an Accessibility grant. MCP clients keep using the installed runtime until their own configuration is reloaded.

## Differences from the research notes

The notes in [`docs/research/`](../research/) are the original design. The code differs in these places:

- **Exchange paths.** Packet files go to `outbox/<destination>/`, not `exchange/<packet-id>.json`, so two destinations never share a file name.
- **Transfer states.** The notes used `draft`, `staged`, `presented`, and `closed`. The code uses verification milestones instead. "The person marked this submitted" is a receipt, not a state.
- **Empty custom selection.** `selectMessages` falls back to the last 10 messages, as AI Relay did. `packet create` does not use it, and it rejects an empty list.
- **Privacy findings.** Any scanner finding blocks confirmation until it is acknowledged or redacted into a child packet, not only high-severity findings.
- **Project memory and sessions.** Memory records, context sessions, conversation bindings, and the macOS app were added after the notes (migrations 4 through 7).
- **Database.** The Core uses Node's built-in `node:sqlite`, with no native addon.
