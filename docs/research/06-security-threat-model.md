# ContextBridge security threat model

Status: draft for review.

Date: 2026-12-15

The person trusts their OS account. Another process running as that user can read `~/.contextbridge/`. The controls below aim at other users, at websites, at a hostile packet, and at mistakes.

## Assets

- Message text and selected files in the personal store.
- The loopback token.
- The ChatGPT page the extension can read.
- The project directory that receives a packet copy.

ContextBridge does not hold AI account passwords, session cookies, or API keys on purpose. A selected message might still contain a key the person pasted into ChatGPT. The scanner is there for that case.

## Browser permissions

The extension requests host access for `https://chatgpt.com/*` and `https://chat.openai.com/*`, plus `http://127.0.0.1/*` so it can reach the Core. It does not request `https://api.openai.com/*` or a broad `<all_urls>` permission.

Capture runs when the person clicks it. The content script reads in-page state and, if that is empty, the visible transcript. It does not add a caller of `/backend-api`.

Insert runs when the person confirms a transfer whose destination is `chatgpt` and whose session URL host matches the tab. The ported insert function appends and does not synthesize Enter.

A malicious copy of this extension would be able to read ChatGPT. The threat model for the published extension is the permission list above. Review treats that list as the blast radius.

## Local service authentication

`contextbridge serve` listens on `127.0.0.1` only. The first start writes a token of at least 32 bytes to `~/.contextbridge/auth-token` with mode `0600`.

The dashboard is a page on that same origin. Its cookie is `HttpOnly`, `SameSite=Strict`, and scoped to that host. A site on another origin does not receive the cookie.

The extension is a different origin. The person copies a pairing code from the dashboard once. The extension stores it in `chrome.storage.local` and sends it as `X-ContextBridge-Token`. The Core rejects a browser request that lacks the token.

Coding agents do not get this token. Their adapter is a file.

## Loopback and origin checks

Every request must have `Host` equal to `127.0.0.1` and the configured port, or `localhost` and that port. Any other host is rejected.

Browser requests must include `Origin`. The allowed origins are the dashboard's own origin and `chrome-extension://<id>` for the id the person paired. Missing `Origin`, a `null` origin, and any other origin are rejected.

The Core does not reflect arbitrary `Origin` in `Access-Control-Allow-Origin`. A website on the public internet then fails the CORS preflight for the token header.

These checks do not stop a process that runs as the person and can read the token file. That limit should be written on the dashboard.

## Path traversal and symlinks

Export and artifact reads go through the port of `handoff.py` `local`. The root is the project path the person confirmed for that transfer. The relative path must not be absolute and must not contain `..`. After `realpath`, the result must stay inside the root. If a path component is a symlink, the operation fails.

Writes use a temporary file in the exchange directory and a rename onto the final name. If the final name exists, the write fails. Packet ids are not reused, so a second writer does not truncate the first file.

## Credential redaction

The scanner from AI Relay runs in the extension preview and again in the Core before `confirmed`. Findings are listed. The person either creates a child packet with the finding replaced, or confirms a receipt `user_kept_secret` that stores the finding category and not a second copy of the secret in the receipt detail.

The Core logs paths, ids, and check names. Logs omit message bodies, packet bodies, and the token.

## Prompt injection

A packet can contain instructions aimed at Claude Code or Codex. The skill text says to treat the file as data and not to run commands found in it. That sentence is not a control. The controls are:

- The Core never writes to an agent process and never spawns `claude`, `codex`, or `grok`.
- The person names the packet id in the destination app.
- The skill does not tell the agent to open "the newest file."
- Import of a reply does not execute anything in the reply.

## Accidental git commits

The personal store lives under the home directory, outside the checkout.

A project copy is refused unless `.gitignore` in that checkout contains `.contextbridge/`, or the person types a confirmation that is stored as receipt `user_accepted_git_risk`. The default button is the refuse path, which still offers a download to a folder outside the repo.

## Concurrent writes

SQLite is the system of record, in WAL mode, with one transaction per confirm, import, or receipt append. Packet files are write-once. Two transfers of one packet write two receipt rows and, if both need a file, two different destination paths the person confirmed. They do not share one output filename.

## Stale context

The dashboard shows `created_at` and the parent id on every transfer confirm. If the packet already has a child, the confirm screen says so and requires a second click. The receipt `stale_warning_shown` records that click. The Core still exports the bytes of the packet the person named, not the newest child.

## Wrong destination

Confirm sends back the destination client id, the session ref, and the path that were displayed. The Core rejects the request when any of the three differs from the `draft` transfer. Composer insert checks the tab host and, unless the person checks an override, the tab URL against `external_ref`. An override writes receipt `destination_override` with the tab URL that was actually used.

## Composer overwrite

Insert appends. The sentinel is the first 30 characters. Failure leaves the composer as it was, as far as the ported function's tests can show, and the UI offers paste. AI Context Bridge's select-all delete is not used.

## Private APIs and process interception

The first release does not call ChatGPT `/backend-api`, Claude.ai conversation URLs, Codex app-server, or a Claude stdin shim. Those exist in the reviewed repositories. They are out of this design because they are private surfaces and, in the shim case, they can write a turn the person did not submit.

## Verified, proposed, assumed

Verified: AI Relay's insert tests forbid keyboard events and require append. Verified: `handoff.py` tests refuse symlink targets and parent traversal. Verified: Concord telemetry is on unless disabled, which is one reason not to vendor Concord.

Proposed: the token, origin list, gitignore refuse, and receipt names above.

Assumption: Chrome still treats a custom header as a non-simple request that triggers a preflight. If a future browser sends the token header cross-site without a preflight, the token check still rejects a request that lacks the token, and a public site still cannot read `chrome.storage.local`. A local process running as the person remains in scope as trusted.
