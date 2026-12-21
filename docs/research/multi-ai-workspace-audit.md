# Multi-AI workspace audit

This is a new 2026-12-21 study. It is not one of the unmodified notes copied into this folder on 2026-12-15.

The clones were inspected from source, manifests, tests, and LICENSE files. README text was not used as evidence. Exact commits are in [license compatibility](license-compatibility.md).

## Question

Can ContextBridge host ChatGPT, Grok, Cursor, and Claude Desktop as independently interactive panels while keeping native experiences, existing subscriptions, and shared project memory?

## Finding

A website can be shown as a top-level page. A native application window cannot be embedded as a child view. Those are different mechanisms.

The shortest reliable path is:

1. Keep the ContextBridge Core as shared project memory.
2. Keep Cursor and Claude Desktop as native applications, with MCP where it already works.
3. Show ChatGPT and Grok through their official web interfaces as top-level pages, not iframes.
4. Do not press Send, extract cookies, strip frame headers, or call private provider APIs.

Isolated experiments on 2026-12-21 confirmed the live constraints: chatgpt.com and grok.com refuse third-party framing; WKWebView can load both official home pages as top-level documents; native ChatGPT, Cursor, and Claude Desktop can be detected as running processes and cannot be embedded.

## How the six workspace repositories work

### sync-multi-chat

Commit `4eeb24dd29c8aeacab552c24b72cb5b381257e35`. PolyForm Noncommercial.

- Embedding: Electron `WebContentsView` per service in `src/main/main.js` `createServiceView`, partition `persist:service-${service}`.
- Sessions: persistent partitions, plus Puppeteer cookie copy in `syncCookiesToElectron`. Also stores ChatGPT subscription tokens.
- Simultaneous AIs: one view per enabled service; `send-prompt` fans out.
- Detection: selector lists in `src/config/selectors.json`; `startResponseObserver` in `src/preload/service-preload.js` waits for a stable signature.
- Identity: SPA URL hooks, not window titles.
- Streaming: web path waits for completion, then copies text.
- Insertion: `injectPrompt` writes the composer; `clickSendButton` presses Send unless files are pending.
- Memory: IndexedDB history, not project-scoped authorization.
- Adaptation: hardcoded selectors.
- Tests: none.
- Private APIs: cookie harvest; task mode calls `chatgpt.com/backend-api/codex/responses`.

Classification: architecture reference only for multi-view layout. Cookie copy, Send click, backend-api, and the license are incompatible.

### multi-ai-chat

Commit `ed7953d0d634caf148376e89a432222f32cc44b7`. MIT.

- Embedding: Chrome MV3 content scripts on the person's existing tabs. No iframe.
- Sessions: the existing Chrome profile. No cookie extraction.
- Simultaneous AIs: one owned tab per provider in `src/background/providerTabOwnership.ts`.
- Detection: `createContentScript` in `src/content/base.ts`; Grok selectors in `src/content/grokDom.ts`; `observeResponses` plus polling.
- Identity: tab URL via `getProviderFromUrl`. App conversation ids are local UUIDs.
- Streaming: `RESPONSE_CHUNK` while generating; completion when stop UI clears.
- Insertion: `defaultInjectInput`, then `activateSend` clicks Send.
- Memory: `chrome.storage.local` conversation replay, not authorized project memory.
- Adaptation: per-provider selector lists and fixture tests.
- Tests: Node tests for ChatGPT DOM, Grok DOM, streaming, and send confirmation.
- Private APIs: none found.

Classification: adaptable as a reference for official-tab observation and Grok selectors. The Send click is incompatible. No code was copied.

### allai-chat

Commit `e023d28b3ff605e3c2a14b86c41fae7dc362b069`. MIT.

- Embedding: Electron `<webview>` in `ServiceHost.tsx` `ServiceWebview`.
- Sessions: `persist:service-${id}` in `src/shared/tabs.ts`. Also Safari cookie file read in `readSafariCookies` and cookie paste import.
- Simultaneous AIs: several webviews stay mounted.
- Detection: page-text snapshot in `capturePage`, not per-message roles.
- Identity: canonical URL plus tab id. Page title is also recorded.
- Streaming: snapshot, not a stream observer.
- Insertion: `insertText`; optional Send click.
- Memory: local JSONL history.
- Adaptation: heuristic composer find, plus an undocumented ChatGPT `/backend-api/global/search` path.
- Tests: Vitest for cookies, capture, and partitions.
- Private APIs: Safari cookie files; ChatGPT backend search.

Classification: adaptable as a reference for persistent web partitions. Cookie import, backend search, and Send click are incompatible.

### chathub

Commit `852efba00ca7f2888093510b3add33f3ee01dc9b`. GNU GPL v3.

- Embedding: ChatHub's own UI. Provider pages are not shown.
- Sessions: browser cookies, then ChatGPT `getAccessToken` from `/api/auth/session`, then `POST https://chat.openai.com/backend-api/conversation`.
- Grok path uses Twitter cookies and `readTwitterCsrfToken`.
- Simultaneous AIs: several bot clients in one panel.
- Detection and streaming: private SSE APIs.
- Identity: provider conversation ids from those APIs.
- Insertion: ChatHub composer, not the provider composer.
- Memory: extension local history.
- Tests: none.
- Telemetry: Plausible and Sentry.

Classification: incompatible. GPL, private APIs, cookie/CSRF extraction, and a substitute chat UI.

### openteam

Commit `ac77aba6b154bfefbf966c1a88f97a4e3f7746b0`. PolyForm Noncommercial.

- Embedding: iframes in `iframeHost`, after `public/openteam-frame-rules.json` removes `X-Frame-Options` and CSP.
- Sessions: existing Chrome cookies inside those iframes.
- Simultaneous AIs: one iframe per role.
- Detection: site adapters and `createReplyObserver`.
- Identity: `extractSupportedConversationId` reads ChatGPT `/c/{id}`, Claude `/chat/{id}`, Grok `/chat/{id}` or `/c/{id}`.
- Streaming: debounce until generation stops.
- Insertion: `fillAndSend` clicks Send by default.
- Memory: `chrome.storage.local`.
- Tests: many Vitest site fixtures.
- Optional official model SDKs.

Classification: architecture reference only for URL conversation ids. Header stripping bypasses platform framing rules and is incompatible. The license is incompatible.

### Council

Commit `92845be5e8c1c30e2012c59fc51008aaaf11572e`. MIT.

- Embedding: content scripts on existing provider tabs.
- Sessions: existing Chrome profile.
- Simultaneous AIs: `Promise.allSettled` across selected providers.
- Detection: `DomProviderAdapter.observeResponse`.
- Identity: hostname match. No conversation URL persistence.
- Streaming: updates while text changes; complete when the stop button is gone.
- Insertion: `fillPrompt`, then `submitPrompt` clicks Send.
- Memory: IndexedDB runs.
- Tests: a small Vitest set.

Classification: adaptable as a small selector-adapter reference. Send click is incompatible. No code was copied.

## Embedding technologies

| Approach | What it can host | Subscriptions | ContextBridge fit |
| --- | --- | --- | --- |
| iframe of chatgpt.com / grok.com / claude.ai | Blocked by frame headers | Would have used browser cookies | Incompatible unless headers are stripped, which is a platform bypass |
| Electron `WebContentsView` or `<webview>` | Official web UIs as top-level guest pages | Persistent partition can keep a login the person performs in that view | Possible later. Adds a second runtime. Cookie import stays forbidden. |
| WKWebView | Official web UIs as top-level pages | Persistent `WKWebsiteDataStore` can keep a login the person performs in that view | Shortest path for a Swift Mac app. Live-tested as a load of the official home pages. |
| Browser extension | Official pages in the person's browser | Existing browser login | Useful for chatgpt.com and grok.com in Chrome. Does not host Cursor or Claude Desktop. |
| Native window orchestration | Real ChatGPT.app, Cursor.app, Claude.app | The application's own login | Required for Cursor and Claude Desktop. Cannot place those windows inside a ContextBridge panel. |

Embedding a native application is not equivalent to embedding a website. macOS does not provide a supported way to reparent Cursor or ChatGPT.app into another app's view hierarchy.

## Simultaneous panels

Independent interaction is available when each panel owns a real surface:

- A WKWebView or browser tab for ChatGPT or Grok.
- The native Cursor window, reached by MCP and clipboard.
- The native Claude Desktop window, reached by MCP and clipboard.

A ContextBridge panel that only draws buttons is orchestration, not the AI interface. The 2026-12-21 experiments did not draw a substitute chat.

## Conversation identity

Window titles are not identifiers. The isolated identity experiment rejected a title-only input.

Supported shapes observed in other products and in ContextBridge docs:

- ChatGPT web: `https://chatgpt.com/c/<id>`
- ChatGPT Mac: pasted `codex://threads/<id>`
- Claude: `https://claude.ai/chat/<uuid>` or `claude://claude.ai/chat/<uuid>`
- Grok web: `https://grok.com/chat/<id>` or `/c/<id>`
- Cursor: no documented conversation id

Automatic capture stays off until one of those identifiers is present and the person has authorized that conversation.

## Shortest path

Use native orchestration plus MCP for Cursor and Claude Desktop. Use top-level official web pages for ChatGPT and Grok. Keep clipboard and explicit authorization. Add authorized capture only after a conversation id exists. Do not adopt iframe header stripping, cookie import, private APIs, or Send automation.
