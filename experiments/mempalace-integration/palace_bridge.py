#!/usr/bin/env python3
"""Index and search individual ContextBridge records in an isolated palace.

This process never mines a home directory or a conversation history.
Each record is filed as one drawer. The ContextBridge memory id is stored
in source_file as cb:<id>. Wing and room are organizational only.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--palace", required=True)
    parser.add_argument("--backend", default="chroma")
    parser.add_argument(
        "command",
        choices=["index", "index-batch", "search", "delete", "health", "rebuild"],
    )
    parser.add_argument("--id")
    parser.add_argument("--wing")
    parser.add_argument("--room", default="memory")
    parser.add_argument("--text")
    parser.add_argument("--query")
    parser.add_argument("--limit", type=int, default=5)
    parser.add_argument("--strategy", default="vector", choices=["vector", "union"])
    parser.add_argument("--records")
    args = parser.parse_args()

    os.environ["MEMPALACE_PALACE_PATH"] = str(Path(args.palace).resolve())
    os.environ["MEMPALACE_BACKEND"] = args.backend
    os.environ.setdefault("MEMPALACE_EMBEDDING_MODEL", "minilm")

    from mempalace.miner import add_drawer
    from mempalace.palace import get_collection
    from mempalace.searcher import search_memories

    palace = str(Path(args.palace).resolve())
    Path(palace).mkdir(parents=True, exist_ok=True)

    if args.command == "health":
        print(json.dumps({"ok": True, "backend": args.backend}))
        return 0

    collection = get_collection(palace_path=palace, create=True, backend=args.backend)

    if args.command == "index":
        if not args.id or not args.wing or args.text is None:
            raise SystemExit("index needs --id --wing --text")
        _upsert(collection, add_drawer, args.id, args.wing, args.room, args.text)
        print(json.dumps({"ok": True, "id": args.id, "source_file": f"cb:{args.id}"}))
        return 0

    if args.command == "delete":
        if not args.id:
            raise SystemExit("delete needs --id")
        deleted = _delete_source(collection, f"cb:{args.id}")
        print(json.dumps({"ok": True, "deleted": deleted, "id": args.id}))
        return 0

    if args.command == "index-batch":
        if not args.records:
            raise SystemExit("index-batch needs --records")
        records = json.loads(Path(args.records).read_text(encoding="utf-8"))
        for record in records:
            _upsert(
                collection,
                add_drawer,
                record["id"],
                record["wing"],
                record.get("room") or "memory",
                record["text"],
            )
        print(json.dumps({"ok": True, "indexed": len(records)}))
        return 0

    if args.command == "rebuild":
        if not args.records:
            raise SystemExit("rebuild needs --records")
        records = json.loads(Path(args.records).read_text(encoding="utf-8"))
        existing = collection.get()
        ids = list(getattr(existing, "ids", None) or [])
        if ids:
            collection.delete(ids=ids)
        for record in records:
            _upsert(
                collection,
                add_drawer,
                record["id"],
                record["wing"],
                record.get("room") or "memory",
                record["text"],
            )
        print(json.dumps({"ok": True, "indexed": len(records)}))
        return 0

    if not args.query:
        raise SystemExit("search needs --query")
    result = search_memories(
        query=args.query,
        palace_path=palace,
        wing=args.wing,
        n_results=args.limit,
        candidate_strategy=args.strategy,
    )
    hits = []
    for item in result.get("results") or []:
        source = item.get("source_file") or ""
        memory_id = source[3:] if source.startswith("cb:") else ""
        wing = item.get("wing") or ""
        if args.wing and wing and wing != args.wing:
            continue
        hits.append(
            {
                "id": memory_id,
                "text": item.get("text") or "",
                "wing": wing,
                "room": item.get("room") or "",
                "source_file": source,
                "similarity": item.get("similarity"),
            }
        )
    print(json.dumps({"ok": True, "hits": hits, "error": result.get("error")}))
    return 0


def _upsert(collection, add_drawer, memory_id: str, wing: str, room: str, text: str) -> None:
    source = f"cb:{memory_id}"
    _delete_source(collection, source)
    add_drawer(collection, wing, room, text, source, 0, "contextbridge")


def _delete_source(collection, source: str) -> int:
    existing = collection.get(where={"source_file": source})
    ids = list(getattr(existing, "ids", None) or existing.get("ids") or [])
    if ids:
        collection.delete(ids=ids)
    return len(ids)


if __name__ == "__main__":
    sys.exit(main())
