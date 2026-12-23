# MemPalace as a derived retrieval index

ContextBridge remains the application and orchestration layer. SQLite remains the authoritative store for original memory, approval, provenance, and project authorization. MemPalace is evaluated only as a local indexing and retrieval provider.

This page records the clone that was inspected and the isolated experiment. It does not replace [memory system](memory-system.md).

## Inspected clone

| Item | Value |
| --- | --- |
| Branch | `develop` |
| Commit | `cf4cbcad042e71bc20333d6afe71ee164ae92ef6` |
| Package version | `3.13.0` |
| License | MIT, copyright 2026 MemPalace Contributors |
| Changelog date | 2026-12-19 |
| Python requirement | 3.10 or newer |

The clone lives outside this repository. The Core does not import MemPalace, ChromaDB, or an embedding library.

## Record-level interface

Individual authorized records can be indexed without mining a directory or a conversation history.

- `add_drawer` files one drawer.
- MCP `tool_add_drawer` can also file one record and deduplicates by content-derived drawer id.
- `search_memories` returns hits with `source_file`, wing, room, and similarity.
- Delete removes drawers by id or by `source_file`.

The experiment stores the ContextBridge memory id in `source_file` as `cb:<id>`. Search hits are mapped back to that id. ContextBridge then reloads the SQLite row and drops anything that is missing, unapproved, deleted, or in another project.

## What is not a security boundary

Wings, rooms, halls, closets, and tunnels are organizational metadata. A wing filter reduced cross-project hits in the synthetic run. An unscoped search can still return another project's drawers. Namespace isolation is advertised only by some server-mode backends. The default Chroma backend is not a tenant boundary.

Project authorization stays in ContextBridge.

## Layers

MemPalace `MemoryStack` uses L0 identity, L1 essential story, L2 on-demand, and L3 deep search. ContextBridge implements its own builder:

- L0 project identity
- L1 current working context
- L2 query-relevant historical memory
- L3 original evidence, only when requested

The builder does not inject the full approved history. Retrieved text remains untrusted data.

## Cursor hooks

The clone contains Cursor `sessionStart`, `preCompact`, and `stop` hooks. The installer writes `~/.cursor/hooks.json` or a project hooks file. This Mac had neither file. ContextBridge did not install those hooks and did not change Cursor configuration.

Installed Cursor reported version 3.35.11. Hook compatibility with that version was not live-tested, because installing hooks needs explicit authorization.

ContextBridge keeps a separate uninstalled adapter in `adapters/cursor/`. Session start only asks the agent to call ContextBridge MCP tools. Completed-response capture stores a draft only for an explicitly authorized project. Transcript mining, pre-compaction snapshots, session-end saving, and auto-submitted stop follow-ups are not used.

## Experiment

`experiments/mempalace-integration/` uses synthetic records only. It does not mine the Desktop, the home directory, private conversations, or the production memory database.

Measured results belong in that experiment README. Published MemPalace benchmark scores are not ContextBridge measurements.
