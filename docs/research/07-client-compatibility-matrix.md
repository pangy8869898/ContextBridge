# ContextBridge client compatibility matrix

Status: draft for review.

Date: 2026-12-15

"Verified in donor code" means the cited repository contains that behavior at the commit from the reuse inventory. It does not mean ContextBridge has been run against a live client. No live client was opened for this design.

| Client | First release | How context moves | Donor evidence | ContextBridge limit |
| --- | --- | --- | --- | --- |
| ChatGPT in Chrome | Capture and insert | In-page state, DOM fallback, composer append | ChatArchive state walk at `23e30fc`. AI Relay insert at `1172237` | No `/backend-api`. No proof the 2026-12-14 selectors still match the live site. Insert does not press Send |
| Claude Code | File handoff | Person opens the app and names a packet path. Reply is a JSON file they import | cross-agent-handoff documents a Claude skill route and a live trial in that repo's docs. This design does not reuse the trial as its own test | Core does not spawn `claude` and does not install a Stop hook |
| Codex | File handoff | Same as Claude Code | The same handoff repo documents a Codex skill route | Core does not spawn `codex` and does not call app-server `turn/start` |
| Grok | Listed only | None in the first release | cross-agent MCP and Concord both have Grok adapters that inject into a live process | A later adapter should stay a file skill unless a new review accepts something else |
| Claude.ai, Gemini, Perplexity | Not in the first release | AI Relay and AI Context Bridge move text among browser chats | Those extensions do that with DOM | Adding a site means a new host permission and a new fixture. It is not required for the ChatGPT, Claude Code, and Codex loop |

## What each adapter is allowed to do

| Capability | ChatGPT extension | Claude Code skill | Codex skill |
| --- | --- | --- | --- |
| Read a page the person has open | Yes, after they click capture | No | No |
| Write a packet file | Through the Core, after confirm | Only the reply path the person gives in the prompt | Same |
| Start the vendor application | No | No | No |
| Press Send or start a turn | No | No | No |
| Read `~/.claude` or `~/.codex` | No | No | No |

## Manual fallback, all three shipped clients

Export writes one envelope file. The person can attach that file in ChatGPT or drop it in a folder and tell Claude Code or Codex to read it. Import accepts a reply envelope whose hash matches its body. This path does not need the extension and does not need `serve` to stay running. It does need the `import` command or a later click in the dashboard if the Core is up.

## Compatibility risks that are still open

Assumption: ChatGPT still puts conversation JSON on `window.__NEXT_DATA__` or in a JSON script tag. ChatArchive's extractor prefers that path and falls back to the DOM. Both can break on a frontend change.

Assumption: Claude Code and Codex will read a file when the person asks. The skill cannot force them. Acceptance is that the file is in the place the dashboard named, and that the person can complete the vendor's own prompt. A model that ignores the file is a failure of that session, and ContextBridge still has a packet and a receipt for the file write.

Assumption: the extension id is stable after the person loads the unpacked extension. A reload can change an unpacked id. Pairing has to be repeated when the origin no longer matches. That is proposed behavior.
