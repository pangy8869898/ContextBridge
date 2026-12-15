# ContextBridge implementation roadmap

Status: draft for review. Do not start these steps until this set of documents is approved.

Date: 2026-12-15

Each step ends with tests from the acceptance document. A later step does not begin by disabling an earlier check.

## Step 0. Repository and protocol

Create the MIT repository and `packages/protocol`. Implement canonical JSON and SHA-256. No network listener.

Exit: a fixture packet hashes the same on two processes, and a mutated byte fails the check.

## Step 1. Store, import, and export

Add SQLite and the entities. Implement `export` and `import` as commands that exit. Refuse a hash mismatch. Write packet files by temp file and rename.

Exit: import of an export round-trips. A second import of the same id is a no-op. A truncated file fails.

## Step 2. Path guard and privacy scan

Port `local`, `digest`, and `file_digest`. Port `scanForSecrets` and `applyRedactions`. Wire confirm so a high finding blocks until the person redacts to a child packet or records that they kept it.

Exit: the symlink and `..` tests from `test_handoff.py` pass in TypeScript. The redaction cases from `redaction.test.ts` pass.

## Step 3. Dashboard on the same process

`serve` binds `127.0.0.1`, creates the token file at mode `0600`, and serves the dashboard. Confirm creates a transfer and receipts. The page lists packets, parents, and receipts.

Exit: a request with the wrong origin or no token is rejected. A source test fails the build if the Core contains `api.openai.com`, `api.anthropic.com`, or `api.x.ai`.

## Step 4. ChatGPT capture

Port the ChatArchive state walk and the selection scopes. The extension shows ticks and findings. Save calls the Core or, if the Core is down, downloads an envelope.

Exit: `chatgpt-state.html` produces the same message count the ChatArchive test expects. Unselected messages are absent from the packet body.

## Step 5. Claude Code file handoff

On confirm with destination `claude-code`, write the exchange file only after the gitignore check. Show the paste sentence. Ship `adapters/claude-code/SKILL.md`. Do not register a hook.

Exit: the exchange bytes match `canonical_sha256`. A test spies on `child_process` and expects no spawn.

## Step 6. Return to the same ChatGPT chat

Port composer insert. The extension only inserts when the tab host matches and the URL matches the stored session, unless the person overrides. Append a `composer_sentinel` receipt.

Exit: the AI Relay insert tests pass, including the ban on keyboard events. A tab on another host gets no insert.

## Step 7. Codex

Ship the same skill under `adapters/codex`. A second transfer of the reply packet, or of a newer child, writes a second file. The person opens Codex.

Exit: two transfers share one packet id and have different destination client ids. Again, no spawn of `codex`.

## Step 8. Demonstration

Run the demonstration plan on a real ChatGPT tab and a real repo, and also run the fixture path in CI.

Exit: the acceptance list in the testing document is checked off, including every item that must fail closed.

## Explicitly not scheduled

Grok injection, Concord relay, cross-agent shims, Ollama, embeddings, session-file discovery, and a phone client.
