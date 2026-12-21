# Security and privacy

The person trusts their OS account. Another process running as that user can read `~/.contextbridge/`. The controls below are aimed at websites, hostile packets, symlink tricks, over-sharing, and mistakes.

ContextBridge deliberately stores no AI account password, session cookie, or API key. A message the person includes can still contain one, and the privacy scanner exists to catch that, without guaranteeing it will.

## Data handling

- **Packets and replies are data.** Imported packets, attachment bytes, reply files, and memory text are never executed, and the Core never spawns a shell because of their contents.
- **Storage.** `context.db` is mode `0600` in a `0700` directory. SQLite runs in WAL mode. Confirm, import, and receipt writes run in transactions. Packet rows cannot be updated or deleted. Migrations never rewrite packet bodies.
- **No outbound calls.** The Core makes no network request to a model provider. A repository test fails if a model SDK, embedding library, or vector database is added.

## Privacy scanner

- **Coverage.** The scanner is heuristic. It flags likely secrets and personal data in packets, previews, and context session delivery text.
- **Blocking.** Any unacknowledged finding blocks transfer confirmation, read grants, reply draft approval, and session activation.
- **Acknowledgement** stores the categories, not the matched text.
- **Redaction** writes a new packet. It never edits in place.
- **Limits.** A clean scan does not mean there is no secret. Novel formats are missed, and examples can be flagged.

## Network boundary

- **Loopback only.** `contextbridge serve` binds `127.0.0.1`. `Host` must be loopback. A foreign `Origin`, including `null`, is rejected even when the token is valid. CORS is never `*`.
- **Dashboard.** The cookie is `HttpOnly` and `SameSite=Strict`, and the HTML never contains the token.
- **macOS app.** It reads `config/auth-token` to call the loopback API and never displays it.
- **Logs** record method, path, and status only.

Details are in the [HTTP API](http-api.md).

## Application access (MCP)

- **Two token types.** MCP credentials are separate from the dashboard token, and each is refused on the other's endpoint.
- **Credential storage.** The database keeps only a SHA-256 of each MCP token. The token is printed once and never logged. Revocation sets `revoked_at`.
- **Packet access** needs the project in the credential's scope and a person's approval for that client.
- **Memory access** needs an active, unexpired context session whose target matches the credential's client id and whose project is in scope. Only the session's selected ids are returned. Switching applications does not reuse another application's session or credential.
- **No self-authorization.** No MCP tool can approve a draft, activate a session, or widen a session.
- **Handshake recording.** An authenticated MCP request records the client id, method, time, and last tool name. The token, arguments, and message text are not stored. A recorded handshake is not memory retrieval.
- **Drafts.** `save_reply_draft` and `save_interaction_draft` store drafts and nothing else.
- **Ending access.** Closing, revoking, or expiring a session stops later retrieval. It does not delete text the application already received.
- **Grants are separate.** A packet read grant is a row in `transfers`. Activating a session does not create one, and closing a session does not remove one.

Details are in [MCP integration](mcp-integration.md) and the [memory system](memory-system.md).

## Files written into projects

- **Path confinement.** No absolute path, no `..`, and no symlink component. The real path must stay inside the confirmed root, and the root itself must not be a symlink.
- **No overwrites.** Packet files are published with `link(2)`. If the name exists, the write fails and the existing bytes stay.
- **Git checkouts.** A checkout receives an exchange file only if `.gitignore` lists `.contextbridge`, or the person passes `--accept-git-risk`, which is recorded as a receipt.
- **Recovery.** Export operations are stored before the file is linked. `contextbridge recover` finishes receipts for a file already on disk and never treats a missing file as delivered.

## Desktop observation

- **Accessibility diagnostic.** `apps/macos-accessibility-diagnostic` counts Accessibility roles and lists window titles. It does not print message text, type, or press Send. Granting it Accessibility lets it see UI structure. That does not authorize a session or an MCP read.
- **Sending.** ContextBridge never inserts text into a composer and never presses Send. Clipboard delivery is recorded only for the session's target application. A request for any other delivery mechanism is refused and does not fall back to the clipboard.

## Not solved

- **Prompt injection.** A packet or memory record can contain instructions aimed at an AI application. The paste sentence asks the agent to treat the file as data, but that is not a control. The controls are that the Core never spawns an agent and never runs commands from the text. An application can still follow the text once the person submits it.
- **Scanner limits.** It misses novel secrets and flags examples.
- **Modified exports.** A person who recomputes `canonical_sha256` can change an exported file without failing the hash check. The personal store keeps the copy made at confirmation. A reused id with different bytes is rejected on import.
- **Git detection.** Only the project's `.gitignore` is checked, not a global gitignore. A later `git init` is not covered by an earlier "not a git checkout" receipt.
- **Browser path.** Chrome host permissions, composer insertion, and live ChatGPT state are not part of the production path. The browser experiment is not a review of the live site.
- **Same-user threats.** Malware running as the same user, a copied extension, and a force-added ignored file are outside what this program can stop. Such a process can read the token files.
