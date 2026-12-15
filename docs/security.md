# Security

The person trusts their OS account. Another process running as that user can read `~/.contextbridge/`. The controls below are aimed at websites, hostile packets, symlink tricks, and mistakes.

## Implemented in this slice

- Imported packets, attachment bytes, and reply files are data. The Core does not execute them and does not spawn a shell because of their contents.
- Export and artifact reads go through path confinement: no absolute path, no `..`, no symlink component, and the real path must stay inside the confirmed root. The project root itself must not be a symlink.
- Packet files are published with `link(2)`. If the name exists, the write fails and the existing bytes stay. A failed commit deletes the temp file.
- The manifest index may be replaced. It is not a packet.
- A Git checkout does not receive an exchange file unless `.gitignore` contains a `.contextbridge` entry, or the person passes `--accept-git-risk`. That acceptance is a receipt. It does not make the file ignored.
- The scanner is heuristic. Findings are shown by `privacy scan`. Confirm refuses while any finding is unacknowledged. Acknowledgement stores categories, not the match. Redaction writes a new packet. A clean scan does not mean there is no secret.
- Receipt text is capped and is not the message body. Logs from the CLI print findings only when the person asked to scan.
- Database writes for confirm, import, and receipt append run in a transaction. Packet rows cannot be updated or deleted. SQLite is WAL mode. `context.db` is mode `0600`. The storage directory is mode `0700`.
- `contextbridge serve` binds `127.0.0.1` only. The dashboard cookie is `HttpOnly` and `SameSite=Strict`. A foreign `Origin` is rejected even if the bearer token is presented. Request logs are method, path, and status. Details are in `docs/api.md`.
- Export operations are stored before the exchange file is linked. `contextbridge recover` can finish receipts for a file that is already on disk. It does not treat a missing file as a successful delivery.
- MCP credentials are separate from `config/auth-token`. The database stores SHA-256 of the MCP bearer token. The token is printed once by `mcp-client create`. Revocation is `revoked_at`. An MCP tool can read a packet only after that client and project were approved. `save_reply_draft` does not approve or forward the text. Details are in `docs/mcp.md`.

These checks do not stop a process that runs as the person and can read the token file. The token must not be placed in a ChatGPT page or in the extension's MAIN world. Pairing records an extension id. It does not grant that extension the token by itself.

## Not solved

- Prompt injection. A packet can contain instructions aimed at Claude Code or Codex. The paste sentence says to treat the file as data. That sentence is not a control. The controls are that the Core does not spawn the agent and does not run commands from the packet. The agent can still follow the text if the person submits it.
- The scanner misses novel secrets and flags examples.
- A person who recomputes `canonical_sha256` can change an exported file without failing the hash check. The personal store is the copy made at confirm time. Import of a modified file is a new body only when its envelope is internally consistent, and a reused id with different bytes is rejected.
- `.gitignore` in the project is the check. A global gitignore is not consulted. A later `git init` in a directory that was not a checkout is not covered by an earlier "not a git checkout" receipt.
- Chrome host permissions, composer insertion, and live ChatGPT state are not part of the production path. The experiment must not be treated as a review of the live site.
- Same-user malware, a copied extension, and a force-add of an ignored file are outside what this program can stop.

No AI account password, session cookie, or API key is stored on purpose. A message the person includes can still contain one. That is what the scanner is for, and it is not a guarantee.
