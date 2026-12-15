# ContextBridge data schemas and transfer protocol

Status: draft for review.

Date: 2026-12-15

Protocol id: `contextbridge.packet/1`

## Two objects people confuse

A context packet is the bytes of one selection, plus the hashes of any files in it. The Core stores those bytes once and does not send them by storing them.

A transfer is one decision to offer that packet to one destination. The same packet can have a transfer to Claude Code and later a transfer to Codex. Cancelling a transfer leaves the packet in the store.

A receipt records one check on one transfer. One transfer can have several receipts. A hash receipt records that two copies match. It does not record that a model accepted the work.

## Entities

### Project

| Field | Rule |
| --- | --- |
| `id` | UUID, assigned by the Core |
| `name` | Person's label |
| `created_at` | ISO-8601 UTC |
| `root_path` | Absolute path, optional. Empty until they bind a checkout |

### Client

Static rows, shipped in `clients.json`, not discovered on the machine.

| `id` | Kind | First release |
| --- | --- | --- |
| `chatgpt` | browser | capture and composer insert |
| `claude-code` | coding-agent | file copy and skill |
| `codex` | coding-agent | file copy and skill |
| `grok` | coding-agent | listed, no adapter in the first release |

Each row has capability flags: `capture_page`, `insert_composer`, `read_packet_file`, `write_reply_file`. Flags describe the adapter. They do not grant the Core permission to use that capability by itself.

### Session

| Field | Rule |
| --- | --- |
| `id` | UUID |
| `project_id` | Required |
| `client_id` | Required |
| `external_ref` | ChatGPT URL, or a label the person typed for a coding-agent chat. The Core does not search the disk for it |
| `title` | From the page title or from the person |
| `created_at` | When the person first saved from this chat |

### Message

| Field | Rule |
| --- | --- |
| `id` | UUID |
| `session_id` | Required |
| `role` | `user` or `assistant` or `unknown` |
| `text` | The text the person selected |
| `ordinal` | Order in the source chat at capture time |
| `source_message_id` | Id from the page when one exists, otherwise empty |
| `captured_at` | ISO-8601 UTC |

Messages are rows so the dashboard can show them. The packet also embeds the selected messages, so a copied JSON file stays readable with the database closed.

### ContextPacket

Immutable. The Core inserts a row and the canonical bytes once. An update is a new id.

| Field | Rule |
| --- | --- |
| `id` | UUID |
| `project_id` | Required |
| `parent_packet_id` | Empty for a new line, or the packet this one answers or revises |
| `created_at` | ISO-8601 UTC |
| `media_type` | `application/vnd.contextbridge.packet+json` |
| `canonical_sha256` | Lowercase hex of the canonical body defined below |
| `body` | Canonical bytes |

The body contains `schema`, `id`, `parent_id`, `created_at`, `source_client`, `source_ref`, `messages`, `artifacts`, and `selection`. The hash field is not inside the body. It is stored beside the body and repeated in export envelopes.

`selection` lists the message ids and artifact ids the person kept. A packet may contain only some messages from a session.

### Revision

A revision is a lineage edge, not a second copy of the text.

| Field | Rule |
| --- | --- |
| `id` | UUID |
| `from_packet_id` | Parent. Empty when the packet starts a line |
| `to_packet_id` | The new packet |
| `branch_label` | Short text the person can set. Two children of one parent are two branches |
| `via_transfer_id` | The transfer that produced the child, when there was one |

Branching handoff: two Revision rows with the same `from_packet_id` and different `to_packet_id`. Neither row changes the parent packet.

### Transfer

| Field | Rule |
| --- | --- |
| `id` | UUID |
| `packet_id` | Required. The packet is not edited |
| `destination_client_id` | Chosen by the person |
| `destination_session_id` | Optional. For the return to ChatGPT, this is the session captured with the source chat |
| `state` | See below |
| `exchange_path` | Set when a file copy was written |
| `created_at` | ISO-8601 UTC |

States, in order, and only forward except `cancelled`:

1. `draft` means the person picked a destination and has not confirmed.
2. `confirmed` means they confirmed destination, packet id, and path or tab.
3. `staged` means the bytes were written to a file or prepared as a download.
4. `presented` means the composer insert saw the sentinel, or the dashboard showed the path and the paste sentence.
5. `closed` means the person marked that they submitted in the destination app, or they cancelled.

The Core has no state named submitted-to-model. `closed` is a mark the person makes. A missing mark means ContextBridge does not know whether they pressed Send.

### Receipt

| Field | Rule |
| --- | --- |
| `id` | UUID |
| `transfer_id` | Required |
| `check` | One of the names below |
| `result` | `pass` or `fail` |
| `detail` | Short text, no message body |
| `created_at` | ISO-8601 UTC |

Checks and what a pass actually means:

| Check | A pass means | A pass does not mean |
| --- | --- | --- |
| `canonical_hash` | Export or import bytes match `canonical_sha256` | The selection was wise or complete |
| `path_confined` | The exchange path resolved inside the confirmed root and was not a symlink escape | The coding agent will only read that file |
| `gitignore_present` | `.contextbridge/` is ignored in that checkout | Nobody can force-add the file later |
| `composer_sentinel` | The composer text contained the first 30 characters of the insert | The person pressed Send, or ChatGPT stored the message |
| `destination_confirmed` | The person confirmed the client id, session ref, and path shown on screen | They will not paste into a different window anyway |
| `user_marked_submitted` | The person said they submitted | ContextBridge observed the submit |
| `reply_parent_linked` | An imported reply names this packet as `parent_id` and its hash matches | The reply is a correct solution |

### Artifact

| Field | Rule |
| --- | --- |
| `id` | UUID |
| `packet_id` | Required |
| `relative_path` | Path relative to the project root, no `..` |
| `sha256` | Hash of the bytes at pack time |
| `media_type` | From the extension the person sees, or `application/octet-stream` |
| `byte_length` | Required |

The first release stores artifact bytes only when the person selects a local file. Chat images that exist only as remote URLs are recorded as a note in the message text when the page shows a filename. The Core does not download them.

## Canonical JSON

UTF-8. Object keys sorted at every level. Arrays keep their selection order. No insignificant whitespace. Numbers that this schema uses are integers only, so there is no float formatting dispute. The hash is SHA-256 over those bytes.

Export envelope, which is what a coding agent and the manual download see:

```json
{
  "schema": "contextbridge.packet/1",
  "canonical_sha256": "<hex>",
  "body": {}
}
```

`body` in the file is the canonical object, not a string. The Core hashes the canonical form of `body` and compares it to `canonical_sha256`. A mismatch is a failed import. The Core does not repair it.

## Selective sharing

The person can keep all captured messages, the last 5, 10, or 20, only their own messages, only messages that contain a fenced code block, or an explicit checkbox list. Those scopes match AI Relay's `selectMessages` names: `all`, `last5`, `last10`, `last20`, `userOnly`, `codeOnly`, `custom`. The `smart` scope from AI Relay is a keyword heuristic. The first release omits it so a packet is exactly the set the person saw ticked.

Redaction does not edit a packet. Applying a redaction writes a new packet whose parent is the unredacted one, and the transfer uses the new id. The unredacted packet stays in the personal store.

## Source attribution

Every packet body includes `source_client` and `source_ref`. Every message includes `source_message_id` when the page had one, and `ordinal`. A reply packet's `parent_id` points at the packet the person says it answers. The dashboard shows that chain. None of these fields proves the assistant in the middle followed the source.

## Integrity

`canonical_sha256` detects a torn write, a partial copy, and a hand edit that forgot to recompute the hash. It does not detect a hand edit that recomputes the hash. The personal store is the copy the person made at confirm time. An agent can still write a different reply file. Import treats that file as a new body and checks only that its envelope is internally consistent.

## Verified, proposed, assumed

Verified: Concord's message row uses `pending`, `delivered`, `replied`, and `failed`, and migration 013 adds `seen_at` because handing a message to a harness is not the same as the agent seeing it. This schema uses a different state list on purpose, so that ContextBridge never claims the destination agent saw the text unless the person says so.

Proposed: the entities and the envelope above.

Assumption: UUID strings and canonical JSON are stable enough for one implementation to import what another wrote. No second implementation exists yet.
