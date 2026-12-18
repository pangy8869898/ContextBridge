# Development

Requirements: Node.js >= 22.13, pnpm 10.15.1, and `git` for the ignore tests. The suite was run on Node.js 24.24.0 (the current 24 LTS) and Node.js 25.9.0. Both provide `node:sqlite` without an experimental flag. The minimum version is unchanged. `node:sqlite` is still the only database API this tree uses; a crash of the process can leave an export operation in `files_present` until `contextbridge recover` runs. No Docker, database server, or API key.

```bash
pnpm install
pnpm build
pnpm test
pnpm run lint
pnpm run format:check
pnpm run typecheck
```

`pnpm build` and `pnpm run typecheck` both run `tsc -b`. The build emits `dist/`. Tests import TypeScript source through Vitest and do not need a prior build, except the smoke command below, which runs the compiled CLI.

`@modelcontextprotocol/client` is a devDependency of `@contextbridge/core` so `packages/core/test/mcp.test.ts` can open a real MCP session. The server implements Streamable HTTP with Node’s `http` module and does not import that package.

```bash
node packages/core/dist/cli.js --help
```

`--help` is not a flag. Running the binary with no arguments prints usage and exits 2.

Packages:

- `@contextbridge/protocol` — schemas and hashing, no I/O.
- `@contextbridge/privacy` — scanner, no I/O.
- `@contextbridge/core` — store and `contextbridge` bin.
- `@contextbridge/browser-compatibility` — experiment only.

SQLite is `node:sqlite` (`DatabaseSync`). Do not add `better-sqlite3` unless `node:sqlite` proves insufficient.

Tests create directories under the repo `.tmp/` folder, which is gitignored. They chmod a database mode and run `git init` in that temporary project. They do not read `~/.contextbridge` unless a test calls `defaultStorageRoot()` and only checks the string.

`pnpm.onlyBuiltDependencies` allows the `esbuild` install script because Vitest needs it. Do not approve unrelated install scripts casually.

Formatting is Prettier. Lint is ESLint flat config with `typescript-eslint` recommended rules. `docs/research/` is excluded from Prettier so the copied notes stay byte-for-byte copies.
