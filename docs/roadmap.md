# Roadmap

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
- A live Cursor, Claude Code, or Codex MCP session. Setup is in `docs/mcp.md` and `handoffs/cursor/README.md`.
- A production extension, Claude Code or Codex skills, and Grok export. Grok text enters through the clipboard box.
- Redaction of attachment bytes.
- Phone sync, semantic search, multi-user stores.

## Suggested Phase 3

Run the unpacked check on a real ChatGPT tab and write down the DOM count and whether `__NEXT_DATA__` listed the messages. Only then decide whether a production extension is worth building. Separately, complete the Claude Code handoff in `docs/claude-code-handoff.md` by importing the reply the person saves. Do not register a Stop hook.
