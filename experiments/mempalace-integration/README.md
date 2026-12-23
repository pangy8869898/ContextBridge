# MemPalace integration experiment

This experiment is isolated from `packages/core`. The Core does not import MemPalace, ChromaDB, or an embedding library.

SQLite remains the authoritative ContextBridge store. This experiment treats MemPalace as a derived index of synthetic records only.

## What it checks

- One approved synthetic record can be indexed without mining a directory.
- Search can be scoped to a wing that stands for a ContextBridge project.
- A record can be updated and deleted.
- A later process can search the same palace after the first process exits.
- Authorization is still applied by ContextBridge after retrieval. A wing is not a security boundary.

## Setup

Use the existing clone of MemPalace. Create a local virtual environment in this experiment directory and install that clone. Do not mine the Desktop, the home directory, or the production ContextBridge store.

```bash
python3.11 -m venv experiments/mempalace-integration/.venv
experiments/mempalace-integration/.venv/bin/pip install -e /path/to/mempalace
node experiments/mempalace-integration/run-eval.mjs
```

The first index downloads the local MiniLM model. That download stays on this Mac.

## Measured results

Run on 2026-12-22 against MemPalace `3.13.0` at commit `cf4cbcad042e71bc20333d6afe71ee164ae92ef6`, default MiniLM embeddings. These are ContextBridge measurements on a tiny synthetic set. They are not MemPalace published benchmark scores.

The synthetic corpus has two projects, English, Chinese, and mixed-language records, cross-project distractors, and one unapproved draft that was indexed on purpose.

| Method | Recall@5 | Recall@10 | MRR | Mean search |
| --- | --- | --- | --- | --- |
| SQLite FTS5 | 0.40 | 0.40 | 0.40 | 0.09 ms |
| MemPalace chroma semantic | 1.00 | 1.00 | 0.80 | 551 ms |
| MemPalace chroma hybrid | 1.00 | 1.00 | 0.80 | 604 ms |
| MemPalace sqlite_exact semantic | 1.00 | 1.00 | 0.80 | 497 ms |
| MemPalace rust_exact semantic | 1.00 | 1.00 | 0.80 | 447 ms |

SQLite FTS5 found the two keyword queries and missed the semantic, English-to-Chinese, and Chinese-to-English queries. MemPalace returned an expected record in the top 5 for every query. English-to-Chinese MRR was 0.50: the English requirement ranked above the Chinese requirement. MiniLM is an English model.

Other observations from the same run:

- Wing-scoped search leaked 0 Beta records into Alpha results.
- Unscoped search for `SQLite authoritative memory store` returned Beta records `b-req`, `b-error`, and `b-arch`. A wing is not a security boundary.
- Raw MemPalace hits included the unapproved draft `a-draft`. The experimental provider dropped that id after the authorization check.
- Update, delete, and restart persistence succeeded on chroma, sqlite_exact, and rust_exact.
- Indexing 12 synthetic records took about 5.5–6.8 s, including process startup. Chroma used about 430 KiB on disk. sqlite_exact and rust_exact used about 140 KiB.
- Batch indexing 100 filler records took 1.4 s. Batch indexing 1,000 filler records took 15.6 s. Scoped search stayed near 530 ms. A 10,000-record run was not measured in this pass.

The Core suite does not run this experiment.