# Changelog

All notable changes. Dates are commit dates. Live observations with real applications are recorded separately in [integration results](docs/validation/integration-results.md).

## Unreleased

### Added

- **Claude Desktop support.** Client id `claude-desktop`, an adapter declaration, and Chats pane support in the macOS app for opening `claude://` links and storing a pasted chat link. A test shows that Claude Desktop sessions follow the same session boundary as Cursor sessions.
- **Showcase site.** `apps/showcase`, a React, Vite, and Tailwind product site with a browser-only simulated demo and an architecture visualization.
- **Showcase workflow.** `.github/workflows/showcase.yml` builds the site on relevant pull requests. Publishing stays a manual `workflow_dispatch` after GitHub Pages is enabled.

### Changed

- **macOS Chats pane.** The pane covers ChatGPT, Claude Desktop, and Cursor, and it opens a new conversation only when no link is saved.
- **Diagnostics and dashboard.** Diagnostics report a Claude Desktop MCP state, which is still declared, not observed. The dashboard labels the new client.
- **README.** The public README leads with the product headline and the four themes, and it separates verified, experimental, and planned capabilities.

## Documentation consolidation

- Documentation is consolidated into `docs/product`, `docs/architecture`, `docs/integrations`, `docs/development`, `docs/validation`, and `docs/archive`, with a single [capability matrix](docs/integrations/capability-matrix.md). The README is rewritten. This changelog is new. Historical logs are archived with machine-specific identifiers replaced by placeholders.

## 2026-12-18

- `ddb22f9`: The macOS app records a user-pasted ChatGPT link. `mcp-stdio` accepts `--token-file`, because Cursor's Agents Window does not apply `envFile`.
- `0b1095d`: Conversation bindings (`user_declared` only) and session capture into drafts (migration 5). The macOS app starts a Core only when nothing healthy is already listening.
- `a4cd0a9`: Project memory with FTS5 keyword search, drafts and approval, and context sessions with review, activation, expiry, close, and revoke (migration 4). Six session-scoped MCP tools. The SwiftUI macOS app, with clipboard import and copy.

## 2026-12-15

- `8faffcd`: Streamable HTTP MCP on the Core, with per-client, per-project credentials stored as SHA-256 hashes. Six packet tools, reply drafts, the stdio proxy, and the dashboard clipboard paste box (migration 3).
- `647eaa8`: The first Core. Packet protocol with canonical JSON and SHA-256, the SQLite store, privacy scanner, file transfers and receipts, recovery (migration 2), the CLI, the loopback HTTP API, and the dashboard.
