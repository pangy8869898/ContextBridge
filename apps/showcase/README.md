# ContextBridge showcase

A static product site for the ContextBridge repository. It is not the macOS application. The interactive demo uses sample data in the browser only. The Development panel talks to a local Core when `pnpm dev` is running.

The site presents the product headline, the interactive demo, an architecture visualization, and a progress section that separates verified results from work still in progress.

## Local development

From the repository root, with Node.js 22.13 or newer:

```bash
pnpm install
pnpm --filter @contextbridge/showcase dev
```

The demo does not read `~/.contextbridge` and does not call an AI application.

For a live development Core and this preview together, use `pnpm dev` from the repository root. That command uses `.tmp/contextbridge-dev` and `http://127.0.0.1:4173/#develop`. See [localhost development](../../docs/development/localhost.md).

## Production build

```bash
pnpm --filter @contextbridge/showcase build
pnpm --filter @contextbridge/showcase preview
```

The build writes `apps/showcase/dist`. `base` is `./`, so the files can be served from a GitHub Pages project path or any static host.

## GitHub Pages

The workflow [`.github/workflows/showcase.yml`](../../.github/workflows/showcase.yml) builds the site on pull requests that touch the showcase. Publishing happens only when the repository owner runs that workflow with **workflow_dispatch**, and only after GitHub Pages is enabled for the repository with GitHub Actions as the source.

Do not publish until the repository owner asks for that. The site does not include credentials, the local database, or real session ids.

## Screenshots

No native screenshots are in the repository yet. The macOS section uses labeled placeholders. To replace one, save a sanitized capture as `public/screenshots/<id>.png` (`projects`, `memory`, `session`, `apps`, `mcp`) and set `src: './screenshots/<id>.png'` on that entry in `SCREENS` in `src/App.tsx`. Frames with a `src` open in a larger view when clicked. Use only real captures, and leave out tokens, filesystem paths, and private conversation text.
