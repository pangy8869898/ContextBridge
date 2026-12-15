# ContextBridge system architecture

Status: draft for review. No implementation is authorized by this document.

Date: 2026-12-15

## Decision

Build a TypeScript monorepo with one local process. That process is the Context Core. It keeps the personal store, checks paths, scans for secrets, writes packet files, and serves a small dashboard on `127.0.0.1`. The browser extension captures and inserts. Claude Code and Codex only read and write files the person names. They do not call the Core.

A mixed Python and TypeScript tree would add a second runtime for two jobs that are small in TypeScript: refuse a path outside a root, and hash a file. Those behaviors come from `handoff.py` and should be ported, with the MIT notice, rather than kept as a Python helper. `snapshot.py` is a larger Python program and watches the worktree when a host hook fires. The first release does not want a hook that runs because an agent stopped. The person picks files. Leaving `snapshot.py` out removes the reason to ship Python.

The Core is one process, not a set of services. A second process would be justified only if the extension could not reach the disk any other way and the manual file path was also impossible. Manual import and export already cover a stopped Core. The Core exists because the person should be able to save a selection without dragging a download into a folder, and because the dashboard has to show packets, transfers, and receipts together.

## Parts

| Part | What it does | Where it runs |
| --- | --- | --- |
| Context Core | Transactions, path checks, hashing, import and export | One Node process, loopback |
| Personal store | System of record for projects, messages, packets, transfers, receipts | SQLite file under `~/.contextbridge/` |
| Project exchange | A copy of one packet in a folder the person confirms, for a coding agent to read | Files under a project directory they choose |
| Extension | Read the open ChatGPT tab, let the person tick messages, insert a reply into the composer | Chrome Manifest V3 |
| Coding-agent adapters | Skill text the person invokes. The skill reads one packet path and writes one reply file | Claude Code and Codex skill directories |
| Client registry | A static list of clients and what each adapter can do | JSON in the repo, loaded by the Core |
| Packet protocol | Canonical JSON and the hash rule | Shared TypeScript package |
| Transfer manager | Creates a transfer when the person picks a destination. It does not submit | Inside the Core |
| Receipt manager | Appends a receipt for each check that passed or failed | Inside the Core |
| Versioning | Parent links and branch rows. Packets stay immutable | Inside the Core |
| Privacy scanner | Finds likely secrets and shows them before confirm | Library called by the Core and the extension preview |
| Dashboard | Lists projects, packets, transfers, and receipts. Confirmations happen here or in the extension | HTML served by the Core |

## How a hop works

Saving a ChatGPT selection writes messages and one new packet. It does not create a transfer.

Choosing Claude Code creates a transfer whose destination is `claude-code`. After the person confirms the folder, the Core writes the canonical packet bytes into that folder and appends a receipt that the bytes on disk match the stored hash. The dashboard then shows a sentence the person can paste into Claude Code. The Core does not paste it and does not spawn `claude`.

Claude Code, because the person asked, writes a reply JSON file. The person clicks Import reply and selects that file. The Core checks the hash and the parent id, stores a new packet, and records a revision edge.

Choosing the original ChatGPT chat creates another transfer. The extension inserts into a tab whose URL matches the stored chat URL. The insert appends. It does not clear the composer and it does not press Send. A receipt records whether a short sentinel from the inserted text was visible afterward.

Choosing Codex creates another transfer of the same packet or of a newer one. The effect is another file and another paste sentence. The Core does not spawn `codex`.

## What is deliberately absent

No model client. No embedding index. No background daemon that resumes sessions. No shim on a coding-agent process. No call to `api.openai.com`, `api.anthropic.com`, `api.x.ai`, or ChatGPT `/backend-api`.

Concord's relay and cross-agent MCP's `send_to_*` tools start or steer a turn. Those are the wrong shape here because the person must be the one who submits.

## Store split

The personal store is outside any git checkout. It is the copy that survives if a project folder is deleted.

The project exchange file is optional and exists so Claude Code can read a normal file. It is a copy. Editing it does not change the stored packet. A later import of a modified file is a new packet only when the person imports it, and the hash in the file must match the body or the import fails.

## One language

Shared types live in `packages/protocol`. The Core, the extension, and the dashboard import them. A Python sidecar would need a second schema and a second hash implementation. The failure mode is a packet the Core accepts and the sidecar rejects.

Node version for the future implementation should be current Node 22 or newer, matching the donor extensions (AI Relay and ChatArchive both expect Node 22). That choice is proposed, not a runtime this design starts.

## Verified, proposed, assumed

Verified: Chrome extensions cannot write an arbitrary project path by themselves. Verified: AI Relay's insert path appends and checks the composer. Verified: Concord separates delivery from the agent having seen the message (`schema.ts` migration 013).

Proposed: one Node process, SQLite, file copies, skill files, and a static dashboard.

Assumption: the person can install a Claude Code skill and a Codex skill on the same machine. The handoff project documents those install paths and also says several hosts were not live-tested. This design does not treat those docs as a live test of Claude Code or Codex on 2026-12-15.
