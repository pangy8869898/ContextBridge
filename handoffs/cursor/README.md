# Cursor clipboard round trip

This folder is a small project you can open yourself. ContextBridge does not start Cursor or Grok, and it does not submit a prompt.

The automated check for the MCP endpoint is `packages/core/test/mcp.test.ts`. It uses `@modelcontextprotocol/client` against loopback. It does not open Cursor.

## Prepare

From the repository root, with the store you want to use:

```bash
node packages/core/dist/cli.js --storage "$HOME/.contextbridge" serve
```

In another terminal:

```bash
node packages/core/dist/cli.js --storage "$HOME/.contextbridge" project create \
  --name "Cursor round trip" --root "$PWD/handoffs/cursor"
```

Copy the printed project id. Create a Cursor credential for that id:

```bash
node packages/core/dist/cli.js --storage "$HOME/.contextbridge" mcp-client create \
  --client cursor --label "Cursor round trip" --project PROJECT_ID
```

The token is printed once. Store it in a mode `0600` file and pass that file with `--token-file`. The recommended setup is in [docs/integrations/cursor.md](../../docs/integrations/cursor.md). Do not commit the token.

`mcp.json.example` is the older HTTP form. It reads an environment variable and does not contain a token. Cursor's Agents Window did not apply `envFile`, and a Dock-launched Cursor does not see a shell export, so stdio with `--token-file` is the setup that connected.

## Move text

1. In Grok, write or select a note that includes the phrase `CB-CURSOR-ROUNDTRIP-7f3a`, a Chinese sentence, and a code block. Copy it yourself.
2. Open `http://127.0.0.1:47321/`, choose Clipboard, select this project, and set the source to `grok`.
3. Paste into the box. Preview and scan. Create the packet only after the preview matches what you copied.
4. Choose destination `cursor` and approve sharing. If the scanner reported a finding, check the acknowledgement first.
5. In Cursor, with this folder open and the MCP server enabled, ask it to call `get_inbox` and then `get_packet` for the packet you approved. Cursor should ask before the tool runs.
6. Ask Cursor to call `save_reply_draft` with that packet id and its reply. The draft is not approved and is not sent to Grok.
7. Back on the Clipboard page, read the draft and its privacy findings. Approve the draft if you want it stored as a child packet. Copy the approved reply and paste it into Grok yourself.

A tool result means the Core returned bytes to the MCP client. It does not mean Cursor followed the packet, and the copy button does not mean Grok received the text.

## Remove

Delete `.cursor/mcp.json` from this folder, or leave it if it only names the environment variable. Revoke the credential:

```bash
node packages/core/dist/cli.js --storage "$HOME/.contextbridge" mcp-client revoke CREDENTIAL_ID
```

Unset `CONTEXTBRIDGE_CURSOR_TOKEN`. The file handoff for Claude Code is unchanged.
