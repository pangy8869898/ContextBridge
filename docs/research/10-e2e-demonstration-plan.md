# ContextBridge end-to-end demonstration plan

Status: draft for review. This plan is not a run. Nothing was executed for it.

Date: 2026-12-15

The demonstration shows one person moving a selected ChatGPT slice to Claude Code, back into that same chat, and then to Codex. ContextBridge never starts those products and never presses Send.

## Setup

Use a machine that already has Chrome, Claude Code, and Codex, and a small git repo with a throwaway file. Start `contextbridge serve`. Confirm it is bound to `127.0.0.1` and that `~/.contextbridge/auth-token` is mode `0600`. Pair the extension once. Add `.contextbridge/` to the repo `.gitignore` before the first export, or let the Core refuse and then add the line.

Prepare two sentences in a new ChatGPT chat. One sentence is the requirement. One sentence is a prompt the person wants Claude Code to see. Do not put a real API key in the chat. Put the fake marker `sk-abcdefghijklmnopqrstuvwx` in a third message so the scanner has something to find.

## Pass A. ChatGPT to the store

1. Open the chat and click capture.
2. Tick the requirement and the prompt. Leave the fake-key message unticked, then tick it on a second try and confirm the finding appears.
3. Redact that finding into a child packet, or leave the message unticked. Save the packet that contains only the two intended messages.
4. Record the packet id and the hash shown in the dashboard.

Pass A succeeds when the dashboard shows those two messages, the fake key is absent from the saved body, and reload shows the same hash.

Pass A does not show that ChatGPT's full history was captured. The capture report must say whether the state walk stopped at the depth cap.

## Pass B. Store to Claude Code

1. Choose destination Claude Code and the throwaway repo.
2. Confirm the path on the screen.
3. Read the exchange file from disk and compare its hash to the dashboard.
4. Copy the paste sentence. Open Claude Code yourself. Paste the sentence. Wait until you, not ContextBridge, have submitted it.
5. Ask Claude Code to write a reply envelope to a path you choose, with `parent_id` set to the packet from Pass A. Submit that request yourself.

Pass B succeeds when the exchange hash matches, the Core's process list does not show a child `claude` started by `node`, and Claude Code's reply file is on disk because you asked for it.

If Claude Code ignores the file, the packet and the file receipt still stand. The demonstration stops and records that the agent did not read the file. That is a failed demonstration of the loop and a passed demonstration of the boundary.

## Pass C. Reply back to the same ChatGPT chat

1. Import the reply file. Confirm the parent id and the hash.
2. Choose destination ChatGPT and the original session URL.
3. Focus that tab. Insert.
4. Read the composer. The previous draft, if you had one, is still there, and the sentinel is visible.
5. Press Send yourself.
6. Mark the transfer submitted in the dashboard.

Pass C succeeds when receipt `composer_sentinel` is `pass`, the tab URL matches the stored session, and Send happened at step 5 under your hand.

If the sentinel fails, paste by hand from the export. The receipt stays `fail`. The demonstration can continue only if you record that insert failed and paste was the fallback. A silent success is not allowed.

## Pass D. Same or newer context to Codex

1. Select either the reply packet or a new child you create from a shorter selection.
2. Choose destination Codex and a second filename in the exchange directory.
3. Confirm. Compare the hash.
4. Open Codex yourself and paste the sentence. Submit it yourself.

Pass D succeeds when this transfer id differs from the Claude Code transfer, the packet id is the one you picked, and `node` did not start `codex`.

## Pass E. Manual fallback, same day

Stop `serve`. Export the Pass A packet with the CLI to a file outside the repo. Import it into a fresh database directory. Export that copy for a Codex path with the CLI.

Pass E succeeds when the hash is unchanged and no extension was required.

## What the operator writes down

One page, with ids and hashes, plus yes or no for:

- Core spawned a vendor CLI.
- Extension requested `/backend-api`.
- Composer was cleared.
- Send was pressed by the extension.
- A packet was committed to git (`git status` shows the exchange path ignored).

Any yes on those five is a failed demonstration, even if the text arrived.

## Fixture rehearsal before the live pass

Run the automated tests, including `chatgpt-state.html` and the insert tests, before opening a live chat. The live pass is still required for acceptance. The fixture pass does not replace it.

## Unresolved before a live pass can be scheduled

Assumption: a current ChatGPT tab exposes enough state or DOM for capture to list the two sentences. If the first live capture returns no messages, stop and treat the extractor as unproven. Do not paper over that with a hand-written packet and call the browser hop done.

Assumption: the person can paste a prompt that names a file. A skill that loads by itself is optional. Acceptance is the path they used.
