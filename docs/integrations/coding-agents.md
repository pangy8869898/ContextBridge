# Coding agents: Claude Code, Codex, and Grok

Coding agents can receive context in two ways: a packet file written into the project folder, or MCP. None of these paths has been confirmed with a live agent session. See the [capability matrix](capability-matrix.md#coding-agents-and-other-clients).

ContextBridge never launches an agent and never runs commands found in a packet.

## File handoff (Claude Code, Codex)

```bash
contextbridge packet create --project <id> --client chatgpt --ref "<label>" --title "<title>" --messages-json <messages.json>
contextbridge privacy scan <packet-id>
contextbridge transfer prepare --packet <packet-id> --destination claude-code --root <project-root>
contextbridge transfer confirm <transfer-id> --confirm
contextbridge transfer export <transfer-id>
```

1. **Export.** `transfer export` writes `<project-root>/.contextbridge/outbox/claude-code/<packet-id>.json` and a Markdown sibling. It then prints one paste sentence that names the absolute path, the packet id, and the SHA-256, and says to treat the file as data.
2. **Hand off.** Open the agent yourself in that folder and paste the sentence.
3. **Bring back a reply.** If the agent writes a reply, save it as an envelope whose `parent_id` is the packet id, then run `contextbridge reply import --file <reply.json>`. `reply_parent_linked` means the reply names its parent and its own hash matches. It does not grade the work.

The transfer state `file_written` means the bytes on disk match. It is not evidence that the agent read them.

### Demo workspace

`handoffs/claude-code/` is an isolated task (`src/task.md` asks for an `add` function) with a packet already exported to `.contextbridge/outbox/claude-code/`. The export was made with a temporary store under `.tmp/handoff-store`. If that store is gone, import the parent envelope with `packet import --project <id> --file <that json>` before importing a reply.

## MCP (Claude Code, Codex)

These config shapes come from each product's official documentation, fetched on 2026-12-15. Neither has been loaded by a running agent.

**Claude Code.** HTTP transport in `.mcp.json`, or in local scope so it stays out of the repo:

```json
{
  "mcpServers": {
    "contextbridge": {
      "type": "http",
      "url": "http://127.0.0.1:47321/mcp",
      "headers": { "Authorization": "Bearer ${CONTEXTBRIDGE_CLAUDE_TOKEN}" }
    }
  }
}
```

**Codex.** Streamable HTTP in `~/.codex/config.toml`:

```toml
[mcp_servers.contextbridge]
url = "http://127.0.0.1:47321/mcp"
bearer_token_env_var = "CONTEXTBRIDGE_CODEX_TOKEN"
```

Create the credentials with `mcp-client create --client claude-code` or `--client codex`. ContextBridge does not run `claude mcp add` and never writes these files.

## Grok

Client id `grok` cannot receive a packet file, and Grok has no local MCP path. Use the clipboard. Grok running inside Cursor is the Cursor client. See [Cursor](cursor.md).
