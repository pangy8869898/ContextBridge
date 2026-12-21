# Provider capability matrix for the workspace study

This is a new 2026-12-21 study. It is not one of the unmodified notes copied into this folder on 2026-12-15. Live ContextBridge status remains in [the product capability matrix](../integrations/capability-matrix.md).

Evidence from this study: cloned source, live frame-header probes, a WKWebView load of the official home pages, and a native process check. A loaded home page is not a signed-in conversation.

## ChatGPT

| Capability | Result |
| --- | --- |
| Official web interface | Yes. `https://chatgpt.com/`. WKWebView loaded the home page on 2026-12-21. Title was the public ChatGPT title. Cookies were not read. |
| iframe embed | No. Live probe: `X-Frame-Options: SAMEORIGIN`, `frame-ancestors 'self'` plus listed extensions. |
| Native Mac app | Yes. Orchestration can detect and open it. The window cannot be embedded. The process check saw ChatGPT Classic `com.openai.chat`. |
| Existing subscription | In the official web view, only if the person signs in there. In the Mac app, the app's own login. ContextBridge must not copy cookies. |
| MCP | Mac app path is still unverified. chatgpt.com cannot reach `127.0.0.1`. |
| Conversation identity | Web `/c/<id>` or pasted `codex://threads/<id>`. Window title is not an id. |
| Capture | Possible later from an authorized web conversation. Not enabled. |
| Context delivery | Clipboard today. Composer insert only after identity and authorization. Never Send. |

## Grok

| Capability | Result |
| --- | --- |
| Official web interface | Yes. `https://grok.com/`. WKWebView loaded the home page on 2026-12-21. Title `Grok`. Cookies were not read. |
| iframe embed | No. Live probe: `X-Frame-Options: DENY`, `frame-ancestors https://x.com https://starfleet.teachx.ai`. |
| Native Mac chat app | No official grok.com chat app was used. Grok Bot `com.anysphere.sand` was running and is a different product. |
| Existing subscription | Sign-in inside the official web view or the person's browser. |
| MCP | None for client id `grok`. grok.com cannot reach `127.0.0.1`. Grok inside Cursor is client `cursor`. |
| Conversation identity | Web `/chat/<id>` or `/c/<id>`, once a real conversation URL is observed. Not live-tested beyond the home page. |
| Capture | Not enabled. |
| Context delivery | Clipboard. |

## Cursor

| Capability | Result |
| --- | --- |
| Official web embed | No. Cursor is a native IDE. |
| Native application | Yes. Process check saw `com.todesktop.230313mzl4w4u92` running. |
| Existing subscription | Cursor's own login. |
| MCP | Implemented. Live installed-runtime reload still needs the person to toggle the server. |
| Conversation identity | None documented. |
| Capture | Automatic capture unsupported. |
| Context delivery | MCP retrieval where the session is active; otherwise clipboard. |
| Simultaneous panel | Native window beside the workspace. Not an embedded editor. |

## Claude Desktop

| Capability | Result |
| --- | --- |
| Official web embed | claude.ai refuses framing. The verified integration is the native app. |
| Native application | Yes. Process check saw `com.anthropic.claudefordesktop` running. |
| Existing subscription | Claude Desktop's own login. |
| MCP | Implemented and previously verified. |
| Conversation identity | Pasted chat URL or `claude://claude.ai/chat/<uuid>`. |
| Capture | Off until a confirmed binding and authorization exist. |
| Context delivery | MCP retrieval; clipboard fallback. |
| Simultaneous panel | Native window beside the workspace. Optional in the workspace. |

## Cross-cutting

| Capability | ChatGPT | Grok | Cursor | Claude Desktop |
| --- | --- | --- | --- | --- |
| Independent interaction | Official web or native app | Official web | Native app | Native app |
| Shared project memory | Core, after authorization | Core, after authorization | Core, verified MCP path | Core, verified MCP path |
| Persistent layout | Local preference | Local preference | Local preference | Local preference |
| Persistent conversation binding | URL or pasted link | URL, once observed | Unsupported | Pasted link, verified reopen |
| Authorized automatic capture | Blocked until identity | Blocked until identity | Unsupported | Blocked until identity |
| Minimal delivery | Copy, later insert | Copy, later insert | MCP | MCP |

## Technique classification

| Technique | Source | Class |
| --- | --- | --- |
| Top-level official web load | This study's WKWebView experiment | Directly reusable as an approach. Original code. |
| Native process detect and open | ContextBridge plus this study | Directly reusable |
| Persistent web data store for a login the person performs | allai-chat partitions; WKWebView equivalent | Adaptable. Do not copy allai-chat. |
| Content scripts on an existing official tab | multi-ai-chat, Council | Adaptable later, MIT, no Send click |
| URL conversation ids | openteam `extractSupportedConversationId` | Architecture reference only. License incompatible. Reimplemented originally in the experiment. |
| iframe plus header stripping | openteam frame rules | Incompatible |
| Electron cookie import | sync-multi-chat, allai-chat | Incompatible |
| ChatGPT `/backend-api` | chathub, allai-chat search | Incompatible |
| mem0 embeddings | mem0 | Incompatible |
| Exact-text hash dedup | ContextBridge Core | Directly reusable |
| MCP retrieval | ContextBridge Core | Directly reusable |
