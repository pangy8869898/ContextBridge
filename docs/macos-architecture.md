# macOS architecture

The Core stays the TypeScript process. It owns SQLite, packets, privacy checks, approvals, and MCP. A future SwiftUI app may start that process and show projects and sessions. That app is not in this repository yet.

`apps/macos` is a SwiftUI window that calls the Core on `127.0.0.1:47321`. It does not reimplement storage. The development bundle is built by `apps/macos/build-app.sh` into `.tmp/ContextBridge.app`. The token is read from `~/.contextbridge/config/auth-token` and is not shown.

`apps/macos-accessibility-diagnostic` remains the read-only AXUIElement probe. It is not linked from `packages/core` or from the SwiftUI app. The app asks `AXIsProcessTrusted` for its own process and does not prompt.

On 2026-12-18 the running apps were:

- ChatGPT Classic, bundle `com.openai.chat`, with WebKit helper processes.
- Cursor, displayed as Grok Build, bundle `com.todesktop.230313mzl4w4u92`.

ChatGPT's helpers are WebKit processes. Whether the conversation DOM is exposed through Accessibility is unverified, because the probe was not trusted.

Cursor MCP for this repo is stdio in `.cursor/mcp.json`, forwarding to `http://127.0.0.1:47321/mcp`. The ChatGPT Mac app entry, when present, is the same adapter configured from `~/.codex/config.toml`. The CLI does not write that file on its own.
