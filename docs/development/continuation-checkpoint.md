# Continuation checkpoint

Last update: 2026-12-23. Branch `cursor/workspace-redesign`. Read `git log` for the newest commit. Display version `v0.1.0-alpha.8`. The product is not Alpha-ready. Alpha.8 product acceptance is not complete.

## What is true

- The installed app is `~/Applications/ContextBridge.app`, bundle `dev.contextbridge.macos`, display version `v0.1.0-alpha.8`, build 8, ad-hoc signed. The window title showed that version. Accessibility remained unverified after the rebuild. This Mac has no codesigning identity.
- SQLite remains the authoritative memory store. Compact MCP delivery, Recall/Remember/Transfer, the project Memory view, Continue working, capture policy, and Cursor project skills are in the installed alpha.8 copy.
- The automated suite is 115 tests. A passing suite is not live interoperability proof.
- Installing alpha.8 does not mean alpha.8 product acceptance has passed.
- Cursor 3.35.11 is running. The project MCP config is present. A local stdio probe listed 16 tools. Cursor itself was not running the ContextBridge proxy. This client did not have ContextBridge MCP tools.
- Claude Desktop still had a running ContextBridge MCP process. No context session was active. Live authorized memory exchange was not demonstrated.
- Existing user projects remained. Disposable projects stayed in the Development section.
- Cursor skills and rules are agent-guided. They are not hooks. Claude Desktop does not load Cursor skills or rules. Cursor `stop` follow-up messages are not used.

## Next independent work

1. If Accessibility is still missing, do not repeat Send to Cursor or Return to ChatGPT.
2. After Cursor loads ContextBridge tools in a new agent chat, run the natural recall question and the disposable Cursor/Claude exchange.
3. Do not install Cursor hooks or change application configuration without explicit authorization.
4. Do not treat a local MCP probe or a historical handshake as live application retrieval.

## User actions still required

- In Cursor Settings → MCP, confirm the project server `contextbridge` is enabled, then open a new agent chat in this workspace.
- Grant Accessibility to the current `~/Applications/ContextBridge.app` copy, then press Recheck. After a rebuild, remove any old ContextBridge entry, add this copy, turn it on, then recheck.
- A signing identity is unavailable, so a rebuild can drop that grant.
- Approve drafts in ContextBridge before another application can retrieve them.
- Claude Desktop asks before each tool call. Submit those prompts yourself.
- A Desktop-folder prompt was left unanswered. Do not grant or deny it from an agent.
