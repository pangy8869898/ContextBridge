# Development setup

## Requirements

- macOS for the native app. The Core and the tests also run elsewhere.
- Node.js 22.13 or newer. Earlier versions lack the built-in `node:sqlite`. The suite has also run on Node.js 24 and 25.
- pnpm 10.15.1, as pinned in `packageManager`.
- `git`, which the ignore tests use.
- The Xcode command-line tools (`swiftc`), for the macOS app and the Accessibility diagnostic.

There is no Docker, no database server, and no API key.

## Build and check

```bash
pnpm install
pnpm run build        # tsc -b, emits dist/
pnpm test             # every workspace package, then the root no-model test
pnpm run lint
pnpm run typecheck
pnpm run format:check
pnpm run check        # all four of the above
```

Vitest imports TypeScript source directly, so tests do not need a prior build. The CLI smoke check does:

```bash
node packages/core/dist/cli.js        # prints usage and exits 2; --help is not a flag
```

## Workspace

| Package                                | Path                                | Notes                                                    |
| -------------------------------------- | ----------------------------------- | -------------------------------------------------------- |
| `@contextbridge/protocol`              | `packages/protocol`                 | Schemas, canonical JSON, hashing. No I/O.                |
| `@contextbridge/privacy`               | `packages/privacy`                  | Scanner. No I/O.                                         |
| `@contextbridge/core`                  | `packages/core`                     | Store, HTTP and MCP server, the `contextbridge` binary.  |
| `@contextbridge/browser-compatibility` | `experiments/browser-compatibility` | Fixture-only experiment. Never imported by the Core.     |
| `@contextbridge/showcase`              | `apps/showcase`                     | Static product site and browser-only demo. Not the Core. |

`apps/dashboard` is static files served by the Core. `apps/macos` and `apps/macos-accessibility-diagnostic` are Swift, outside pnpm. The showcase is documented in [`apps/showcase/README.md`](../../apps/showcase/README.md).

**Dependency rules**

- SQLite is `node:sqlite` (`DatabaseSync`). Do not add `better-sqlite3`.
- `@modelcontextprotocol/client` is a devDependency used only by tests. The server implements Streamable HTTP with Node's `http` module.
- `pnpm.onlyBuiltDependencies` allows only `esbuild`'s install script.
- New dependencies need a stated reason. See [`AGENTS.md`](../../AGENTS.md).

## Run the Core

```bash
node packages/core/dist/cli.js init
node packages/core/dist/cli.js serve            # 127.0.0.1:47321
```

`--storage <dir>` selects a different store. The dashboard is at `http://127.0.0.1:47321/`.

## macOS app

```bash
pnpm run build
apps/macos/build-app.sh
apps/macos/install-app.sh
open "$HOME/Applications/ContextBridge.app"
```

- **Output.** The script compiles the Swift sources under `apps/macos/Sources`, including the product window, and writes `.tmp/ContextBridge.app` (gitignored). It copies the built Core, protocol, privacy, dashboard, and `zod` into the bundle so launch does not depend on reading the repository path.
- **Core updates.** `contextbridge install-runtime` replaces the installed Core that Cursor and Claude Desktop launch. That update does not rebuild the macOS app and does not change its signature. Rebuild the app only when Swift source changes.
- **Signing.** The script signs in a temporary directory and then copies the bundle. Signing inside a file-provider folder such as Desktop fails on extended attributes. It uses an Apple Development identity if one exists, and ad-hoc signing otherwise.
- **Accessibility grants.** On 2026-12-21 this Mac still had no code-signing identity, so the build was ad-hoc. An ad-hoc signature has no team identifier, and each rebuild produces a new hash. macOS stores the Accessibility grant against that identity, so the grant disappears after a rebuild. `apps/macos/install-app.sh` copies the current signed bundle to `~/Applications/ContextBridge.app` without signing it again. The grant stays with that copy until the bundle is replaced. The app detects a missing grant on launch and when a transfer starts. After a rebuild, remove the old ContextBridge entry in Accessibility, add the new copy, turn it on, then press Recheck. A stable Apple Development or Developer ID signature is what keeps the grant across rebuilds. Without that identity, ContextBridge cannot keep Accessibility permission across updates. The app does not change the Accessibility setting itself. Runtime updates keep project data, memory, bindings, credentials, and external application configurations, because `install-runtime` replaces only the installed Core copy.
- **Install.** After a build, `apps/macos/install-app.sh` installs that same signed copy.
- **Tests.** There are no SwiftUI tests. The session and memory behavior the app relies on is tested under `pnpm test`.

The app's Core lifecycle is described in [system design](../architecture/system-design.md#macos-app-and-core-lifecycle).

## Accessibility diagnostic

```bash
swiftc -O -o .tmp/cb-ax-diag apps/macos-accessibility-diagnostic/main.swift
.tmp/cb-ax-diag            # add --prompt once to ask macOS for permission
```

- **Without trust.** It prints the trust state and the application identities.
- **With trust.** It also counts roles and lists window titles.
- **Never.** It never prints message bodies, writes into a field, or presses Send.

If you start it from a terminal inside another app, the Accessibility checkbox may belong to that app.

## CLI quick reference

```text
contextbridge init [--storage DIR]
contextbridge project create --name NAME [--root PATH] | project list
contextbridge chatgpt preview --project ID --path FOLDER_OR_FILE [--path FILE]
contextbridge chatgpt import --project ID --path FOLDER_OR_FILE [--path FILE] --preview HASH --item ID [--item ID] --confirm [--acknowledge-findings]
contextbridge packet create --project ID --client ID --ref REF --title TITLE (--message ROLE:TEXT | --messages-json FILE)
contextbridge packet list | show | import | export
contextbridge privacy scan ID | privacy redact ID --finding ID
contextbridge transfer prepare --packet ID --destination ID --root DIR
contextbridge transfer confirm ID --confirm [--acknowledge-findings] [--acknowledge-child] [--accept-git-risk]
contextbridge transfer export ID | transfer mark-submitted ID
contextbridge reply import --file PATH
contextbridge history --project ID
contextbridge recover
contextbridge pair-extension EXTENSION_ID
contextbridge mcp-client create --client ID --label TEXT --project ID [--project ID] | list | revoke ID
contextbridge mcp-stdio [--token-file PATH]
contextbridge install-runtime [--from DIR]
contextbridge serve [--port PORT]
```
