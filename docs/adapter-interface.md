# Adapter interface

An adapter is planned as a declaration of capabilities, not a grab of every app. The capabilities to declare are detection, conversation discovery, workspace discovery, input capture, output capture, selected-text capture, conversation binding, insertion without sending, MCP retrieval, file exchange, clipboard transfer, and activation.

## What exists

`packages/protocol/src/clients.ts` is a static list. Flags say whether a future adapter might capture a page, insert into a composer, read a packet file, or write a reply file. `adapter_shipped` is false for every client. Those flags do not authorize the Core to use them.

ChatGPT is `chatgpt`. Cursor is `cursor`. The model inside Cursor is not a client id. Adding Claude, Codex, Grok Web, or Gemini later should be a new adapter plus a client id, not a change to packet hashing.

These four identities stay separate:

- Application: bundle id and executable. On this Mac, Cursor is `com.todesktop.230313mzl4w4u92` even when the localized display name is Grok Build. Grok Bot is `com.anysphere.sand`. ChatGPT Classic is `com.openai.chat`. The other installed ChatGPT app is `com.openai.codex`.
- Model: a string such as `grok-4.7` when the host reports it. ContextBridge does not infer one.
- Workspace: the folder Cursor has open. It is not a packet and not a client id.
- MCP client: the credential's `clientId`. The Cursor credential is `cursor`. The protocol id `grok` does not receive that credential's inbox.

`packages/core/src/adapters.ts` reports ChatGPT and Cursor. Clipboard import and copy are `supported`. Cursor MCP is `disconnected`. Accessibility capture is `permission_required`. Insertion, browser capture, and ChatGPT MCP stay `unverified`. The Mac app may say a process is detected when the bundle id is running. That line is separate from the capability state. Grok Bot, Claude, Codex, and Gemini are not adapters in this phase.

The Accessibility diagnostic reports bundle path and executable, and, only when trusted, role counts. It does not yet have modes for selected text, role identification, or insertion. Those wait on a trusted run.
