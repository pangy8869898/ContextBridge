# ContextBridge testing and acceptance criteria

Status: draft for review.

Date: 2026-12-15

A checksum test and a schema test are necessary and are not enough. Each transfer below names the observation that counts as success, and the observation that must not be treated as success.

Tests run in the protocol, privacy, and core packages without a browser. Extension tests use fixtures. One demonstration on a live ChatGPT tab is manual and is listed in the demonstration plan. CI does not depend on a live login.

## Packet integrity

1. Given a body, the canonical bytes are stable across two runs, and the SHA-256 matches a known vector.
2. Changing one message character changes the hash.
3. Import rejects an envelope whose `canonical_sha256` does not match `body`.
4. Import of a valid envelope stores one packet. A second import of the same id does not create a second row.
5. A packet row is unchanged after a transfer is created, staged, or cancelled.

Success here means the bytes round-trip. It does not mean the messages are the ones the person wanted.

## Selection

6. Scopes `all`, `last5`, `last10`, `last20`, `userOnly`, `codeOnly`, and `custom` match the ported AI Relay cases, minus `smart`.
7. A custom selection of two ids stores those two messages and no others in `body.messages`.

## Privacy scan

8. The ported cases find an email, skip `user@example.com`, skip a bare year, and find the `sk-`, `AKIA`, and `ghp_` examples from `redaction.test.ts`.
9. Confirm with an unresolved high finding returns an error and writes no `confirmed` transfer.
10. Applying a redaction creates a new packet id whose parent is the original. The original body is byte-identical after that.

A clean scan does not mean the text has no secret.

## Paths, symlinks, and git

11. A relative path with `..` is rejected.
12. A symlink inside the root that resolves outside the root is rejected.
13. A write to an existing packet filename fails and leaves the existing bytes unchanged.
14. Export into a git checkout without a `.contextbridge/` ignore line is rejected, and no exchange file is left behind.
15. Export with that ignore line writes bytes whose hash equals `canonical_sha256`.

## Loopback

16. A request with `Host` other than loopback is rejected.
17. A request with a missing or foreign `Origin` is rejected.
18. A request without the token is rejected.
19. The listener address is `127.0.0.1`, checked by reading the bound address in the test.

## Process boundary

20. The Core test suite fails if production source imports a child-process spawn of `claude`, `codex`, `grok`, or `openai`.
21. The extension test suite fails if extension source contains the string `/backend-api/`.
22. Package dependencies do not include an LLM SDK, an embedding library, or `ollama`. This is a lockfile check.

## ChatGPT capture

23. Fixture `chatgpt-state.html` yields the ChatArchive result already asserted in that repo: adapter `chatgpt`, strategy `chatgpt-state`, source `state`, and authors `You` then `ChatGPT`. A ContextBridge test also stores `source_ref` `https://chatgpt.com/c/state-example` and the message texts taken from that fixture.
24. When the state walk hits depth 14 and stops early, the capture UI shows that the walk stopped, and confirm is still possible only for the messages listed.

## Claude Code transfer

25. Confirming destination `claude-code` writes one exchange file and one `canonical_hash` receipt with result `pass`.
26. The test process list, or a spawn spy, shows that the Core did not start Claude Code.
27. The dashboard copy text includes the packet id and the exchange path. The test does not send that text anywhere.

## Return to the original chat

28. Insert is refused when the tab host is not `chatgpt.com` or `chat.openai.com`.
29. Insert is refused when the tab URL differs from the session `external_ref`, unless the override flag is set. The override stores receipt `destination_override` with that tab URL.
30. Ported insert tests: existing composer text remains, empty text is rejected, and no keyboard event is dispatched.
31. A sentinel pass writes receipt `composer_sentinel` with result `pass`. A sentinel failure writes `fail` and does not set the transfer to `presented`.
32. No receipt check is named in a way that says ChatGPT accepted a send. `user_marked_submitted` appears only after the test calls the mark endpoint.

## Codex transfer

33. A second transfer of the same packet id to `codex` creates a new transfer id, writes a different path, and leaves the Claude Code transfer's receipts in place.
34. The Core does not start Codex.

## Branching

35. Two imported replies with the same `parent_id` create two Revision rows and do not alter the parent body.

## Manual fallback

36. With the HTTP server stopped, `export` writes a file that `import` accepts on a fresh database.
37. That imported packet can be exported again for a `codex` path using only the CLI.

## Acceptance of the whole loop

The first release is acceptable when steps 1 through 37 pass, and when the demonstration plan's live pass records:

- one ChatGPT packet id,
- one Claude Code exchange receipt,
- one reply packet whose `parent_id` is the ChatGPT packet,
- one `composer_sentinel` receipt for the original chat URL,
- one Codex transfer of that reply packet or of a child the person selected,
- and a note that the person pressed Send themselves.

If the live ChatGPT page yields no messages, the release is not accepted on fixtures alone. The fixture tests still gate every commit.
