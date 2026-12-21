# Roadmap

> **Archived 2026-12-18.** Superseded by the [roadmap](../development/roadmap.md). Kept for history. Process ids, credential and record ids, hashes, and home-directory paths are replaced with placeholders. Paths such as `docs/mcp.md` refer to files that were merged during the documentation consolidation.

Phase 2 adds the local server, dashboard, and export recovery on top of the Phase 1 store. Later slices should not start by disabling a check that already passes.

## Done

- Phase 1 protocol, store, exchange, privacy scanner, and CLI.
- Migration 2 and idempotent recovery for an export that dies between the file and the receipt, or between the receipt and the manifest.
- `contextbridge serve` on `127.0.0.1`, `/api/v1`, and `apps/dashboard`.
- Composer checks that require the draft prefix and the full inserted string. A 30-character sentinel is partial.
- Suite run on Node.js 24.24.0 and Node.js 25.9.0.
- An unpacked ChatGPT check extension. It has not been run on a live tab in this session.
- Streamable HTTP MCP on the Core process, client-scoped credentials, and the dashboard clipboard paste box. `@modelcontextprotocol/client` 2.5.0 negotiated `2026-07-28` and `2025-11-25` in tests. Cursor, Claude Code, and Codex were not connected.

## Not done

- A live ChatGPT pass. Instructions are in `experiments/browser-compatibility/README.md`. Fixture results are not that pass.
- Proof that Claude Code read a packet. `docs/claude-code-handoff.md` is the handoff waiting on the person.
- A live Cursor, Claude Code, or Codex MCP session. Setup is in `docs/mcp.md` and `handoffs/cursor/README.md`. `docs/macos.md` points the ChatGPT Mac app and Cursor at the same loopback Core. Neither app has been observed calling a tool.
- A production extension, Claude Code or Codex skills, and Grok export. Grok text enters through the clipboard box.
- Redaction of attachment bytes.
- Phone sync, semantic search, multi-user stores.

## Suggested Phase 3

Run the unpacked check on a real ChatGPT tab and write down the DOM count and whether `__NEXT_DATA__` listed the messages. Only then decide whether a production extension is worth building. Separately, complete the Claude Code handoff in `docs/claude-code-handoff.md` by importing the reply the person saves. Do not register a Stop hook.

## Phase 4

The product direction is a local macOS project manager. The person picks a project and an existing AI app. ContextBridge does not become a chat window or a model router. `docs/product-vision.md` states that.

Phase 4A is in progress. The suite passed again on 2026-12-18 (74 tests). Cursor.app 3.34.23 is the app whose localized name is Grok Build. Grok Bot is a different bundle. Accessibility trust is still false, so capture and insertion are unverified. The Cursor MCP server is configured and the Core is listening, and the workbench state for `project-0-ContextBridge-contextbridge` is `disconnected`. No `mcp-stdio` process is running. Packet `<id>` is approved for client id `cursor`. Cursor has not retrieved it. Evidence is in `docs/live-integration-tests.md` and `docs/client-capabilities.md`.

The verified path is not enough for a native capture MVP. The next usable shape is hybrid: MCP retrieval inside Cursor after the disconnected server is enabled, user-triggered paste for text Accessibility cannot see, and the existing browser experiment only after a live ChatGPT tab is checked. A SwiftUI window can manage projects on the current Core. It should not pretend to read either app until the trusted probe returns role counts.

Phase 4B is in the Core and the SwiftUI window. Migration 4 stores project memory and context sessions. Manual, recent, and on-demand selection are deterministic. The Mac app imports and copies clipboard text. Cursor MCP is still disconnected, and Accessibility trust is still false, so the window does not claim either connection. A live ChatGPT-to-Cursor round trip through those channels is still open.
