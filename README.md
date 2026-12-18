# ContextBridge

ContextBridge stores and moves text a person already has in ChatGPT, Claude Code, Codex, or Grok. The person keeps those products. ContextBridge does not call a model, choose a model, store an AI account credential, or press Send.

Different AIs. One shared context.

This repository is a local protocol, a SQLite store, a privacy scanner, a CLI, and a dashboard served by one process on `127.0.0.1`. A production browser extension and coding-agent skills are not in this tree yet.

## What you can do now

1. Create a project.
2. Create or import a context packet.
3. Read the selected messages.
4. Review heuristic sensitive-information findings.
5. Confirm a destination.
6. Export the packet as canonical JSON and Markdown into a project directory you name.
7. Verify the exported bytes.
8. Import a reply and link it to the parent packet.
9. Read the packet history and the transfer receipts.

A verified file means the bytes on disk match the stored hash. It does not mean a coding agent has read the file. A verified composer, once that path exists, would not mean the person pressed Send.

## Install

Node.js 22.13 or newer is required. The suite was run on Node.js 24.24.0 and Node.js 25.9.0. Both provide `node:sqlite` without an experimental flag. pnpm 10 is the package manager.

```bash
corepack enable
corepack prepare pnpm@10.15.1 --activate
pnpm install
pnpm build
```

If `corepack` is not on your `PATH`, `npx pnpm@10.15.1 install` and `npx pnpm@10.15.1 build` do the same work.

The personal store defaults to `~/.contextbridge/` (`context.db`, `attachments/`, `config/`). Pass `--storage` to put it somewhere else. Tests do that. They do not write the home-directory store.

## Use

```bash
node packages/core/dist/cli.js --storage "$HOME/.contextbridge" init
node packages/core/dist/cli.js --storage "$HOME/.contextbridge" project create --name Demo --root /path/to/repo
node packages/core/dist/cli.js --storage "$HOME/.contextbridge" packet create \
  --project PROJECT_ID --client chatgpt --ref "https://chatgpt.com/c/example" --title Parser \
  --message "user:Write a small parser." --message "assistant:Use recursive descent."
node packages/core/dist/cli.js --storage "$HOME/.contextbridge" privacy scan PACKET_ID
node packages/core/dist/cli.js --storage "$HOME/.contextbridge" transfer prepare \
  --packet PACKET_ID --destination claude-code --root /path/to/repo
node packages/core/dist/cli.js --storage "$HOME/.contextbridge" transfer confirm TRANSFER_ID --confirm
node packages/core/dist/cli.js --storage "$HOME/.contextbridge" transfer export TRANSFER_ID
```

`--confirm` is required. A scan finding requires `--acknowledge-findings` or a redaction into a child packet (`privacy redact PACKET_ID --finding FINDING_ID`). A Git checkout must ignore `.contextbridge/` or you must pass `--accept-git-risk`. If the packet already has a child, confirm also requires `--acknowledge-child`. The export still writes the packet you named.

The export lands in `/path/to/repo/.contextbridge/outbox/<destination>/<packet-id>.json` plus a Markdown sibling. `inbox/` is created and is not read. Nothing in an outbox is imported, executed, or forwarded until you run `reply import` or `packet import` on a file you name.

Import a reply that names the parent:

```bash
node packages/core/dist/cli.js --storage "$HOME/.contextbridge" reply import --file /path/to/reply.json
node packages/core/dist/cli.js --storage "$HOME/.contextbridge" history --project PROJECT_ID
```

`history` prints each receipt with the sentence that says what a pass does not mean.

Grok is listed and has no file export in this release. There is no Claude Code skill and no Codex skill in this tree. You open those applications yourself and paste the sentence the CLI prints.

Start the dashboard and API in the same process:

```bash
node packages/core/dist/cli.js --storage "$HOME/.contextbridge" serve
```

Open `http://127.0.0.1:47321/`. The page sets an HttpOnly cookie. The token file is `~/.contextbridge/config/auth-token` and is not printed. Routes are in `docs/api.md`.

The Clipboard view takes a paste you make yourself. It does not read the system clipboard. After you approve a destination, that client can read the packet at `POST /mcp` with its own credential. `docs/mcp.md` has the Cursor, Claude Code, and Codex configuration. The dashboard token is not an MCP credential. On macOS, the ChatGPT desktop app and Grok inside Cursor can both use that same loopback server; `docs/macos.md` is the setup. chatgpt.com and grok.com cannot open `127.0.0.1`.

If an export is interrupted, `contextbridge recover` finishes receipts when the file hash already matches. It does not invent a missing file. `docs/claude-code-handoff.md` is a workspace waiting for a person to open Claude Code.

## Checks

```bash
pnpm run format:check
pnpm run lint
pnpm run typecheck
pnpm test
```

## Layout

`packages/protocol` is canonical JSON, schemas, and hashes. It does no I/O. `packages/privacy` is the scanner. `packages/core` is SQLite, path checks, and the CLI. `experiments/browser-compatibility` is a fixture-level ChatGPT extraction and composer experiment. The Core does not import it.

`docs/research/` is an unmodified copy of the architecture notes. `docs/architecture.md` and the other implementation docs describe this tree, including where it differs from those notes.

## License

MIT. Ported files keep their original copyright notices. See `THIRD_PARTY_NOTICES.md`.
