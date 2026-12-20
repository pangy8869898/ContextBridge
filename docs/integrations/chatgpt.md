# ChatGPT

Client id `chatgpt`. There are two Mac apps, and they are separate bundles:

- **ChatGPT**, `com.openai.codex`. This is the newer app. It shares its MCP configuration (`~/.codex/config.toml`) with Codex.
- **ChatGPT Classic**, `com.openai.chat`.

The chatgpt.com website cannot reach `127.0.0.1`, so it cannot use the local Core.

Status: no ChatGPT tool call has been observed. The clipboard path works today. See the [capability matrix](capability-matrix.md).

## Clipboard (works today)

1. Copy text from ChatGPT yourself.
2. In the ContextBridge macOS app, choose the project, open Capture, and choose **Import clipboard into this project**. The app reads the clipboard once, when you press the button. It never watches the clipboard.
3. To send context to ChatGPT, create a session with target ChatGPT. Then review, activate, and choose **Copy approved text**. Paste it and press Send yourself.

## MCP (in progress)

The ChatGPT app reads stdio MCP servers from the Codex configuration. A configuration would start the same proxy:

```toml
[mcp_servers.contextbridge]
command = "<absolute path to node>"
args = ["<repo>/packages/core/dist/cli.js", "mcp-stdio", "--token-file", "<home>/.contextbridge/config/chatgpt-mcp.env"]
```

Create the credential with `mcp-client create --client chatgpt …`. ContextBridge does not write `~/.codex/config.toml`.

**Blocker.** No ChatGPT tool call has been recorded, so neither retrieval nor drafts are verified.

## Conversations

- **New chat.** ChatGPT.app documents `codex://threads/new`. It has no title parameter. The macOS app opens a new chat only if no link is saved for the project.
- **Reopen.** `codex://threads/<thread-id>` reopens a chat. Copy the link with `Cmd+Option+L` and paste it into ContextBridge to store a binding. Reopening has not been live-tested.
- **Classic.** ChatGPT Classic's `chatgpt://` scheme has no documented thread route.

## Browser experiment

`experiments/browser-compatibility` holds fixture-level page extraction and composer checks for chatgpt.com. They have not been run on a live tab, use no private API, and are not imported by the Core.
