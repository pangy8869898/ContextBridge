# macOS development

The Core still builds with `pnpm run build` and tests with `pnpm test`. Node.js 22.13 or newer. The SwiftUI app source is `apps/macos/Sources/ContextBridgeApp.swift`. Build it with the system Swift compiler:

```bash
apps/macos/build-app.sh
open .tmp/ContextBridge.app
```

The script writes `.tmp/ContextBridge.app`, which is gitignored. Run `pnpm run build` first so `packages/core/dist/cli.js` exists. The script records that path in the bundle. If health on `127.0.0.1:47321` succeeds, the window uses that Core and does not start another. If `~/.contextbridge/core.pid` names a live process that is not healthy, the app leaves it alone. If the port is open but is not ContextBridge, the app reports the conflict. It starts `contextbridge serve` only when the port is closed and no recorded process is alive. Quitting the app stops only a process it started.

`build-app.sh` signs in `/tmp` and copies the bundle to `.tmp/ContextBridge.app`. Signing directly on the Desktop fails because file-provider attributes are treated as extra resource forks. The script uses an Apple Development identity when one is in the keychain. On this machine none was listed, so the signature is ad-hoc. Rebuilding an ad-hoc app changes the hash, and macOS can drop an Accessibility grant. The app opens System Settings and can request permission once per launch. It does not change the checkbox itself. Recheck only reads the current trust bit.

SwiftUI tests were not added. The session and memory checks run under `pnpm test`.

The Accessibility diagnostic compiles with the system Swift compiler:

```bash
swiftc -O -o .tmp/cb-ax-diag apps/macos-accessibility-diagnostic/main.swift
.tmp/cb-ax-diag
```

`.tmp/` is gitignored. The probe prints the localized name, bundle id, bundle path, and executable. Only when `trusted` is true does it count roles. It does not print message bodies.

On 2026-12-18 the rerun printed `trusted false`. `--prompt` had already been passed once and was not passed again. Enable `cb-ax-diag` if System Settings lists it. The binary is started from Cursor's shell, so the checkbox may be on Cursor (the app whose localized name is Grok Build and whose path is `/Applications/Cursor.app`). Then run the command above again, without `--prompt`.

Selected-text, input, output, conversation, and insertion checks are not in the binary yet. They are added after a trusted run shows a tree. Insertion still needs a separate yes before any field is changed, and the probe must not press Send.
