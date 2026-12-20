# Claude Code handoff workspace

This directory is an isolated task, not the ContextBridge product.

`src/task.md` asks for an `add` function. The packet ContextBridge already wrote is under `.contextbridge/outbox/claude-code/`. That directory is gitignored.

Open Claude Code here yourself. The steps are in `docs/integrations/coding-agents.md` at the repository root. `contextbridge transfer export` prints the paste sentence, which names this packet's path and id. A verified file in this folder does not mean Claude Code has read it.
