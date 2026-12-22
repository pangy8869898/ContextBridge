# Workspace redesign

On 2026-12-21 this workspace redesign was paused. The main macOS window now sends selected text between the installed ChatGPT and Cursor applications. The workspace experiments remain in the tree for reference. This page describes the paused design.

This page is the architecture and feasibility assessment for the unified workspace. It starts from commit `08aa6da`. The Core, SQLite memory, sessions, and MCP authorization stay the shared-memory infrastructure. The change is the macOS experience around that infrastructure.

On 2026-12-21 this redesign was revised to the hybrid workspace: ChatGPT and Grok use official top-level WKWebView panels. Cursor and Claude Desktop stay native. iframe embedding remains unsupported.

Status words match the [capability matrix](../integrations/capability-matrix.md). A panel in ContextBridge is not an AI chat.

## Product shape

One workspace. Multiple applications. Shared project memory.

The main window is a workspace: a persistent sidebar, a project selector, application toggles, one to three application panels, a compact memory indicator, and a secondary settings surface. Technical MCP, session, runtime, and diagnostic detail stays in Settings.

The person still authorizes memory. An application that already has a matching active session is not asked again. Authorization is never widened silently.

## What a panel is

Each panel represents one real application the person already uses. A ChatGPT or Grok panel hosts the official page. A Cursor or Claude Desktop panel coordinates the native application.

The panel can:

- Show whether that application is running, or load the official web page.
- Open or bring a native application forward.
- Reopen or link a stored conversation URL where the platform documents one.
- Authorize already-approved project memory for that application.
- Copy the authorized text, or insert it into a linked official composer without pressing Send.
- Report whether retrieval has been recorded.

ContextBridge does not draw a substitute chat and does not claim that a panel is connected to a model.

These states stay separate:

| State | Meaning |
| --- | --- |
| Real AI interaction | The person works in ChatGPT, Cursor, Grok, or Claude Desktop itself. |
| Native application orchestration | ContextBridge opens, focuses, and, with Accessibility, can arrange Cursor and Claude Desktop windows. |
| Official web panel | ChatGPT and Grok load as top-level pages. iframe embedding is unsupported. |
| Shared memory availability | Approved records exist in the selected project. |
| Actual memory retrieval | Recorded only after that application calls a ContextBridge tool. |
| Simulated interface | Not used. |

Copied is not inserted. Inserted is not submitted. Available is not retrieved.

## Feasibility by application

Checked 2026-12-21. Official web embedding, native window orchestration, and supported adapters were evaluated separately.

### ChatGPT

| Approach | Result |
| --- | --- |
| Official web embedding | **iframe unsupported.** [chatgpt.com](https://chatgpt.com) sends `X-Frame-Options: SAMEORIGIN` and `Content-Security-Policy: frame-ancestors 'self'`. A top-level WKWebView is a different mechanism: on 2026-12-21 the logged-out home page and login dialog loaded in the workspace. Signed-in chat is not verified. The paid API is not added. See [urlscan headers](https://urlscan.io/result/01a01bb3-3d78-742e-9c19-e60486cc62c0/) and the [OpenAI community reply](https://community.openai.com/t/embedded-chatgpt-to-iframe-or-similar-functionality/1005221/2). |
| Native window orchestration | **Supported.** Open `ChatGPT.app` (`com.openai.codex`) or ChatGPT Classic (`com.openai.chat`). Reopen a pasted `codex://threads/<id>` link. Window tiling needs Accessibility. |
| Supported adapters | Clipboard import and copy work. Local MCP is limited to approved desktop partners and has not been observed. ChatGPT on the web cannot reach `127.0.0.1`. |

Conversation history, model selection, composition, attachments, streaming, Markdown, code blocks, and ChatGPT tools stay inside ChatGPT.

### Cursor

| Approach | Result |
| --- | --- |
| Official web embedding | **Unsupported.** Cursor is a desktop IDE. There is no documented embed of the editor or agent chat. |
| Native window orchestration | **Supported.** Open `Cursor.app` (`com.todesktop.230313mzl4w4u92`). Some builds localize the name as Grok Build; that is still Cursor. Documented deeplinks are prompt, command, rule, and MCP install under `cursor://anysphere.cursor-deeplink/`. None reopens an existing agent chat. See [Cursor deeplinks](https://cursor.com/cn/docs/reference/deeplinks). |
| Supported adapters | Local stdio MCP and clipboard. Live installed-runtime reload still needs the person to toggle the server. |

A Grok model running inside Cursor is the Cursor client, not client id `grok`.

### Grok

| Approach | Result |
| --- | --- |
| Official web embedding | **iframe unsupported.** [grok.com](https://grok.com) sends `X-Frame-Options: DENY`. `frame-ancestors` allows `https://x.com` and `https://starfleet.teachx.ai`, not a third-party Mac app. A top-level WKWebView loaded the logged-out home page, login dialog, and GitHub login page on 2026-12-21. Signed-in chat is not verified. |
| Native window orchestration | **Partial.** xAI's Mac downloads are Grok Bot and Grok Build, not the grok.com chat. This Mac has `Grok Bot.app` (`com.anysphere.sand`). That product is not Grok chat. The workspace uses the official grok.com panel. It does not spawn the `grok` CLI, and it does not treat Grok Bot as Grok chat. |
| Supported adapters | Clipboard fallback. Client id `grok` has no local MCP path and cannot receive a packet file. grok.com cannot reach `127.0.0.1`. |

Grok Bot's documented deep link `grokbot://app/v1/prompt` is for Grok Bot, not for grok.com chat. ContextBridge does not use it as a Grok conversation identifier. See [Grok download](https://grok.com/product/download) and [Grok Bot deep links](https://docs.grok.com/grok-bot/deep-links).

### Claude Desktop

| Approach | Result |
| --- | --- |
| Official web embedding | **Unsupported.** [claude.ai](https://claude.ai) sends `X-Frame-Options` and `frame-ancestors 'self'`. Anthropic's embed path is for published artifacts, not the live Claude chat. MCP Apps embed a third-party site into Claude, not Claude into another app. |
| Native window orchestration | **Supported.** Open `Claude.app` (`com.anthropic.claudefordesktop`). Reopen a pasted `claude://claude.ai/chat/{uuid}` link. |
| Supported adapters | Local stdio MCP, clipboard, and conversation binding. Claude remains available as an optional workspace application. |

## Chosen implementation

The workspace uses official top-level web panels for ChatGPT and Grok, native application orchestration for Cursor and Claude Desktop, and the existing memory adapters.

It does not:

- Put ChatGPT, Grok, Claude, or Cursor in an iframe, or strip frame headers.
- Draw a fake composer.
- Call a model API.
- Read cookies, tokens, or `~/.claude`, `~/.codex`, or `~/.grok`.
- Press Send.
- Treat a window title as a conversation id.
- Treat Grok Bot as Grok chat.

Window arrangement is best-effort. Without Accessibility, the workspace can still open each application. Arrangement is then unavailable, and Settings shows that one action.

## Layout and persistence

The app restores, from local preferences:

- The last project.
- Enabled applications. Default: ChatGPT, Cursor, and Grok. Claude Desktop is optional and off until enabled.
- Panel order, split sizes, single / dual / triple view, and focus mode.
- Existing authorization for the selected project.

Approved memory is selected by default. Continue on a panel authorizes that application only when it has no matching active session.

## What stays in Settings

Memory review, clipboard import, conversation links, session revoke, application diagnostics, Core recovery, and Accessibility. The previous management panes remain available there so the working Alpha workflow is not removed.

## Sources

- [chatgpt.com headers on urlscan](https://urlscan.io/result/01a01bb3-3d78-742e-9c19-e60486cc62c0/)
- [OpenAI community: embedding ChatGPT](https://community.openai.com/t/embedded-chatgpt-to-iframe-or-similar-functionality/1005221/2)
- [Cursor deeplinks](https://cursor.com/cn/docs/reference/deeplinks)
- [Grok download](https://grok.com/product/download)
- [Grok Bot deep links](https://docs.grok.com/grok-bot/deep-links)
- [claude.ai headers](https://dns.pizza/domain/claude.ai/headers)
- [Claude MCP Apps embedded sites](https://claude.com/docs/connectors/building/mcp-apps/embedded-sites)
