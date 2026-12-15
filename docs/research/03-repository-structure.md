# ContextBridge repository structure

Status: draft for review. No repository has been created.

Date: 2026-12-15

Proposed license for the new project: MIT. The files ported from AI Relay, ChatArchive, and cross-agent-handoff are MIT, and each ported file keeps that copyright notice. No Apache-2.0 code from the MCP Gateway is copied. No file from ai-chat-exporter is copied.

```text
contextbridge/
  LICENSE
  README.md
  package.json              workspaces
  tsconfig.base.json
  packages/
    protocol/               canonical JSON, schemas, hash, ids
      src/
      test/
    privacy/                secret scanner, no Chrome APIs
      src/
      test/
    core/                   SQLite, transfers, receipts, path guard, HTTP
      src/
      test/
  apps/
    dashboard/              one HTML page and a small script, served by the Core
    extension/              Manifest V3, ChatGPT capture and composer insert
      src/
      test/
  adapters/
    claude-code/            SKILL.md and a reply-file example
    codex/                  SKILL.md and the same reply-file example
  fixtures/
    chatgpt/                HTML fixtures for the state walk and the DOM fallback
```

## Why these packages and no others

`protocol` has no I/O. Tests can hash a packet without a browser or a database.

`privacy` has no I/O. The extension can preview findings, and the Core repeats the scan before it stores a transfer as confirmed. Two callers, one implementation.

`core` is the only package that opens SQLite, opens files, and listens on a port.

`dashboard` is not a second application server. The Core reads those files and responds on the same port.

`extension` is the only package with Chrome APIs and DOM code.

`adapters` are markdown the person installs. They are not executed by the Core.

No `services/` directory. No Python package. No Docker compose.

## Process and files the Core owns

```text
~/.contextbridge/
  context.db
  auth-token          mode 0600, created on first start
  attachments/        bytes the person included, named by hash
```

Project exchange, only after confirm:

```text
<project>/.contextbridge/exchange/<packet-id>.json
<project>/.gitignore      must contain a `.contextbridge/` line before the write
```

## Commands the future CLI would expose

Proposed, not built:

- `contextbridge serve` binds `127.0.0.1` and a port printed on startup.
- `contextbridge export <packet-id> --out <file>` writes one file and exits.
- `contextbridge import <file>` checks the hash and stores a packet.

`serve` is the dashboard and the extension's writer. `export` and `import` work when `serve` is stopped.

## What does not go in this repo

Concord's server, database, cloud client, and telemetry. cross-agent MCP's shims. AI Relay's Ollama provider. The MCP Gateway. Session parsers from ai-chat-exporter.
