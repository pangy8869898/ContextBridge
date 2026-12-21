# Workspace v2 proposal

This proposal follows the 2026-12-21 source study. It does not change the stable application. The Core, sessions, MCP authorization, and verified Cursor and Claude Desktop transfers stay the memory foundation.

## Goal

One workspace. Multiple AIs. Shared memory.

The person keeps ChatGPT, Grok, Cursor, and Claude Desktop, including existing subscriptions. ContextBridge keeps project memory, authorization, and provenance.

## What the study ruled out

- iframe embedding of chatgpt.com, grok.com, or claude.ai. Live headers refuse it.
- Stripping `X-Frame-Options` or CSP to force an iframe.
- Embedding Cursor.app or ChatGPT.app as a child window.
- ChatHub-style private APIs and cookie or CSRF extraction.
- mem0-style model extraction.
- Pressing Send.
- Treating a window title as a conversation id.
- Copying GPL or PolyForm Noncommercial source.

## Recommended architecture

```text
ContextBridge workspace window
  sidebar: project, enabled apps, memory status
  panel: ChatGPT official web, top-level WKWebView
  panel: Grok official web, top-level WKWebView
  panel: Cursor orchestration, native window + MCP
  optional panel: Claude Desktop orchestration, native window + MCP
Core on 127.0.0.1
  approved project memory
  per-app sessions
```

ChatGPT and Grok panels are real official pages, not simulated chats. Cursor and Claude panels do not pretend to contain those applications. They open the native apps and show authorization and retrieval state.

WKWebView is the shortest path because the current app is Swift. Electron would also work for top-level official pages, and would add a second runtime. A browser extension can reuse a Chrome login for chatgpt.com and grok.com, and cannot host Cursor.

Use a persistent website data store only so a login the person performs in that view can remain. Do not read, copy, or export cookies.

## Memory and authorization

Keep the Core unchanged unless a later approved change is required.

- Project isolation stays.
- Each application still needs its own session.
- Drafts stay drafts until approval.
- Duplicate clipboard or manual text stays the original record.
- Retrieval is recorded only after a tool call.
- Automatic capture stays off until a conversation id and explicit authorization exist.
- Revocation stops later retrieval and later capture.

## Delivery

After Continue:

1. Reuse an already matching session. Do not ask again.
2. If no matching session exists, authorize only that application.
3. For Cursor or Claude Desktop, open the native app and let MCP retrieve, or copy if MCP is unavailable.
4. For ChatGPT or Grok, copy, or later insert into the authorized composer.
5. Never press Send.
6. Never report retrieval because text was available or copied.

## Layout and bindings

Persist enabled apps, order, split or focus mode, last project, and conversation bindings locally. Restore them on launch. Do not restore a wider authorization than the Core already has.

## Implementation order

1. Keep the current Alpha app working.
2. Add optional top-level WKWebView panels for ChatGPT and Grok, using a persistent data store, with no script injection at first.
3. Keep Cursor and Claude Desktop as native orchestration plus MCP.
4. Bind conversations only from URLs or pasted links the person supplies.
5. Add authorized completed-turn capture for an identified web conversation.
6. Add composer insert without Send, after a live check.
7. Leave Settings as the place for revoke, diagnostics, and Accessibility.

## Experiments already run

`experiments/workspace-v2/run.mjs` passed on 2026-12-21:

- chatgpt.com and grok.com frame headers block third-party iframes.
- Window titles are rejected as conversation ids.
- ChatGPT, Grok, and Claude URL or deep-link shapes parse.
- Streaming assistant text is ignored; completed authorized text becomes a draft.
- Layout and a binding persist.
- Native ChatGPT, Cursor, and Claude Desktop processes were detected; embedding was reported unsupported.
- WKWebView loaded `https://chatgpt.com/` and `https://grok.com/` as top-level pages. Cookies were not read. Send was not pressed.

Those loads were logged-out home pages. They do not prove conversation capture, composer insert, or memory retrieval.

## Approval recorded

On 2026-12-21 the person approved official ChatGPT and Grok web panels, persistent WKWebView data stores for a login performed in those panels, and revision of the workspace redesign to this hybrid architecture.

Implementation status is in the [capability matrix](../integrations/capability-matrix.md) and [integration results](../validation/integration-results.md). Signed-in ChatGPT and Grok interaction is not verified.
