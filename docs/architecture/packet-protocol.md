# Packet protocol

Protocol id: `contextbridge.packet/1`

JSON is authoritative. Markdown is a deterministic rendering for a person. Neither is produced by a model.

## Three objects

A **packet** is one immutable selection: messages, artifact hashes, source attribution, and an optional parent id. The Core stores the canonical bytes once.

A **transfer** is one explicit choice to offer that packet to one destination. The same packet can have a transfer to `claude-code` and another to `codex`. Cancelling a transfer leaves the packet.

A **receipt** is evidence of one check on one transfer. A hash receipt does not say a model accepted the work. The check names and the limits of each pass are in `packages/protocol/src/receipts.ts`.

## Packet body

The hashed body contains only:

`schema`, `id`, `parent_id`, `created_at`, `source_client`, `source_ref`, `messages`, `artifacts`, `selection`.

`canonical_sha256` is stored beside the body and repeated in the export envelope. It is not inside the body.

Messages have `id`, `role` (`user`, `assistant`, or `unknown`), `text`, `ordinal`, `source_message_id`, and `captured_at`. Ordinals are unique and ascending. `selection.message_ids` is that id list in the same order. The same rule applies to artifacts.

On the committed source, `source_client` is `chatgpt`, `claude-code`, `codex`, `cursor`, or `grok`. A local uncommitted change also accepts `claude-desktop`, the Claude Desktop application. It is not Claude Code and not a model name. `source_ref` is a URL or a label the person supplied. The Core does not search the disk for it.

A parent id is either null or the id of an existing packet in the same project. Two children of one parent are two revision rows. Neither write changes the parent body.

Artifact records are `id`, `relative_path`, `sha256`, `media_type`, and `byte_length`. The path is relative, with no `..` and no backslashes. The bytes live in the personal store under `attachments/<sha256>`, not in the envelope. An import of metadata does not invent missing bytes. Reading them later fails if the hash does not match.

## Canonical JSON

Applied by `canonicalize` in `packages/protocol/src/canonical.ts`:

1. Values must be null, boolean, string, finite integer, array, or a plain object. `undefined`, NaN, Infinity, bigint, Date, Map, class instances, and functions are rejected rather than dropped.
2. `-0` becomes `0`. No other number is rewritten.
3. Array order is kept. Holes and `undefined` elements are rejected.
4. Object keys are the object's own enumerable string keys, sorted by UTF-16 code unit order (`Array.prototype.sort` on strings).
5. `JSON.stringify` emits the result with no insignificant whitespace. Non-ASCII characters stay as Unicode characters. Newlines inside strings use the JSON escape `\n`.
6. The hash is SHA-256 over the UTF-8 bytes of that string, lowercase hex.

Known vector: the canonical form `{"a":1,"b":"café\nline"}` hashes to `e80a8ffdb5bc8ba4fefae6f2a992932ceef5602db51535e8dc77d756859fb7cd`.

## Export envelope

```json
{ "body": {}, "canonical_sha256": "<hex>", "schema": "contextbridge.packet/1" }
```

On disk the envelope is itself canonical JSON, so key order is `body`, `canonical_sha256`, `schema`. Import hashes the canonical form of `body` and compares it to `canonical_sha256`. A mismatch is an error. The file is not repaired.

Limits: an envelope over 8 MiB is rejected. An attachment over 32 MiB is rejected.

## Markdown

`renderPacketMarkdown` always emits the same string for the same body and hash, using `\n` only. The header says the JSON is authoritative and that a file hash does not mean an agent read the file. The Markdown file is not hashed.

## Clients

Shipped as data in `packages/protocol/src/clients.ts`. Flags describe a future adapter. They do not authorize the Core to capture a page or start an application.

- **File handoff.** `chatgpt`, `claude-code`, `codex`, and `cursor` can receive a file the person carries. `grok` cannot. The uncommitted `claude-desktop` client also cannot.
- **MCP.** Any client with an MCP credential can read a packet the person approved for that client. See [MCP integration](mcp-integration.md).

## Selection scopes

The scopes are `all`, `last5`, `last10`, `last20`, `userOnly`, `codeOnly`, and `custom`. There is no `smart` scope.

- **`codeOnly`** looks for a fence, a code-block flag, or a keyword. It can miss code, and it can match a sentence that only mentions `git`.
- **Empty `custom` list.** It falls back to the last 10 messages, inside `selectMessages` only.

Callers must show the resolved list before confirmation. The CLI stores the messages it was given.
