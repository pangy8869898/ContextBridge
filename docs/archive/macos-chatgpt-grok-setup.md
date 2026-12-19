# macOS: ChatGPT and Grok on one Core

ChatGPT and Grok meet in the Core that is already running at `http://127.0.0.1:47321/`. There is no second API and no clipboard read. A packet is in that store. Each app sees it only after you approve that app's client.

Two web apps cannot open this address. chatgpt.com reaches a public HTTPS plugin or OpenAI's tunnel, and grok.com rejects `127.0.0.1`. This setup does not publish the server. The apps that can join are the ones that run MCP on this Mac:

- Grok in Cursor uses the client id `cursor`.
- The ChatGPT Mac app uses the client id `chatgpt`. It shares `~/.codex/config.toml` with Codex. Checked against the ChatGPT MCP docs on 2026-12-16.

A direct HTTP call from this repository is not either app calling a tool. Restart Cursor and the ChatGPT app before their tool lists can change. This chat does not gain the tools.

## What is on this Mac

The store is `~/.contextbridge`. The demonstration project is `79fa7b9c-6b1b-42f3-a7f7-1cbf980360d0` ("Cursor round trip", root `handoffs/cursor`).

| App                                  | Client id | Credential file                           | Config                                      |
| ------------------------------------ | --------- | ----------------------------------------- | ------------------------------------------- |
| Cursor, where this Grok session runs | `cursor`  | `~/.contextbridge/config/cursor-mcp.env`  | `.cursor/mcp.json` in this repo, gitignored |
| ChatGPT Mac app                      | `chatgpt` | `~/.contextbridge/config/chatgpt-mcp.env` | `~/.codex/config.toml`                      |

Both files are mode `0600`. Each holds that client's bearer token. The database stores SHA-256 only. Neither file is in Git.

Cursor's project config is stdio. `type` is `stdio`, `command` is the absolute `node` path, and `envFile` points at the cursor env file. A Dock-launched Cursor does not inherit a shell export, and `envFile` is not available on a remote `url` entry. The stdio process forwards to the loopback Core. It does not open the database.

The ChatGPT entry starts the same adapter with `CONTEXTBRIDGE_MCP_TOKEN_FILE` set to the chatgpt env file. The token is not written into `config.toml`.

`contextbridge serve` has to be running before either adapter can forward. The CLI leaves that process open. Quit Cursor does not by itself keep a server that was started inside Cursor.

## Same store, separate approval

Approving destination `cursor` lets Cursor's Grok call `get_inbox` and `get_packet`. Approving destination `chatgpt` does the same for the ChatGPT app. One approval does not cover the other client. `save_reply_draft` stores an unapproved draft and does not send it. Approve the draft in the dashboard, then approve the child packet for the other client, before that client can read the reply.

Remove Cursor's entry by deleting the `contextbridge` key in `.cursor/mcp.json`, or revoke credential `f4291d1e-a4c7-4965-abd0-6940d57fc301`. Remove the ChatGPT entry by deleting the `mcp_servers.contextbridge` tables in `~/.codex/config.toml`, and revoke credential `f1f05a46-adea-43eb-9e2f-a7e8fab8f306`.
