# Localhost development

`pnpm dev` starts a development Core and the showcase preview. It is the local loop for UI work. It does not rebuild or reinstall the macOS app.

## What starts

| Process | Address | Storage |
| --- | --- | --- |
| Development Core | `http://127.0.0.1:47322/` | `.tmp/contextbridge-dev` |
| Showcase preview | `http://127.0.0.1:4173/` | none |

The personal store at `~/.contextbridge` is not opened. Existing user projects and AI application sessions are not modified. Application MCP configuration is not edited.

The showcase keeps two modes:

- **Demo** (`#demo`) is a browser simulation with sample data.
- **Development** (`#develop`) talks to the development Core through the Vite proxy. If that Core is down, the panel reports a disconnected Core and does not show demo records.

The Vite proxy attaches the development dashboard token on the server side. The page does not receive that token.

## Commands

From the repository root, with Node.js 22.13 or newer:

```bash
pnpm install
pnpm dev
```

Then open `http://127.0.0.1:4173/#develop`.

`pnpm --filter @contextbridge/showcase dev` still serves the static showcase. Without `CONTEXTBRIDGE_DEV_CORE`, the Development panel cannot reach a Core.

The installed macOS app continues to use `127.0.0.1:47321` and `~/.contextbridge`. The development Core uses a different port so the two can run together.

## What the Development panel can do

- Create and select projects in the development database.
- Save, search, and approve project memory.
- Grant or revoke Cursor and Codex MCP access for a project.
- Show recorded MCP reads and writes for that project.
- Create a handoff and store a result draft.

Access granted is a credential scope. It is not evidence that an AI application is running or that a model retrieved memory.

## Validation

Automated tests cover persistence across a Core restart, MCP write and read, project isolation, and revocation. Those tests use temporary directories. They are not live checks with Cursor, Codex, Claude Desktop, or ChatGPT.

Live application verification still requires a person to connect a real client to a Core and observe retrieval. A handshake is not retrieval.
