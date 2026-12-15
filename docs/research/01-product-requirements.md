# ContextBridge product requirements

Status: draft for review. No implementation is authorized by this document.

Date: 2026-12-15

ContextBridge is a local program that stores and moves text a person already has in ChatGPT, Claude Code, Codex, or Grok. The person keeps those products and pays those vendors. ContextBridge does not call a model, pick a model, or press Send.

## Problem

People already split one piece of work across a browser chat and a coding agent. The browser chat holds the goal and the prompts. The coding agent holds the repo. Moving a chosen slice from one to the other, and back, is manual. The eight repositories reviewed on 2026-12-14 each cover a piece of that move. None of them stores one selected slice, hands it to Claude Code only when the person asks, and returns a selected result to the same ChatGPT tab.

## Users

One person, on one machine, using their own ChatGPT account in a browser and their own Claude Code, Codex, or Grok install. There is no organization admin, no shared server, and no account inside ContextBridge.

## Product rules

These are requirements, not slogans.

- The program stores and copies information. Model calls stay inside ChatGPT, Claude Code, Codex, and Grok, and only after the person submits there.
- The person chooses the source, the messages or files, the destination, and the moment of submission.
- The program has no LLM, embedding model, inference engine, or model-provider client.
- The program asks for no AI API key.
- The program does not read or store ChatGPT, Claude, OpenAI, or xAI account credentials.
- The program sends no telemetry and does not require a cloud account.
- A checksum or a schema check proves that bytes survived a copy. It does not prove that the text is the right context, that the coding agent did the work, or that ChatGPT understood the paste.

## Workflow the first release must support

1. The person discusses a project in ChatGPT.
2. They select messages in that chat.
3. ContextBridge stores that selection as an immutable packet in a personal store on the machine.
4. They choose Claude Code as the destination and confirm the folder that should receive a copy.
5. They open Claude Code themselves and ask it to read that file. ContextBridge does not start Claude Code.
6. They select findings and files from that work and store a second packet that names the first as its parent.
7. They choose the original ChatGPT chat as the destination. ContextBridge inserts the text into the composer of a matching tab, or gives them the text to paste. They press Send.
8. They can send the same packet, or a newer child packet, to Codex the same way: a file plus a request they type into Codex. ContextBridge does not start Codex.

Grok uses the same file handoff later. The first release does not ship a Grok adapter.

## What the person can always do without the browser extension

They can import a `.contextbridge.json` file and export one. Export is a download or a copy in a folder they choose. Import checks the hash and refuses the file when the hash does not match. This path is a release requirement, not a debug tool.

## Out of scope for the first release

- Starting a coding agent, steering a live turn, or wrapping `claude`, `codex`, or `grok`.
- Calling ChatGPT `/backend-api` or any other private model HTTP API.
- Reading `~/.claude`, `~/.codex`, or `~/.grok` to guess the active session.
- Sync across phones or laptops.
- More than one OS user sharing one store.
- Semantic search.

## Verified, proposed, assumed

Verified, from the 2026-12-14 source review: AI Relay can select messages and insert into a composer without pressing Send. ChatArchive can read ChatGPT text from in-page JSON when that JSON is present. cross-agent-handoff can refuse a path that escapes a root or is a symlink, and can hash a file in chunks. Concord records a difference between "the harness received a message" and "the agent was shown it." None of those projects performs the workflow above.

Proposed: the workflow, the personal store, the project-folder copy, and the dashboard described in the architecture document.

Assumption: a signed-in ChatGPT tab still embeds conversation JSON that a page script can see. That was not checked against a live tab on 2026-12-15. If it does not, capture falls back to the DOM, and the person is told the capture is a page reading, not a full server history.
