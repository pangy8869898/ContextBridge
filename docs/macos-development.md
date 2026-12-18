# macOS development

The Core still builds with `pnpm run build` and tests with `pnpm test`. Node.js 22.13 or newer. The SwiftUI app source is `apps/macos/Sources/ContextBridgeApp.swift`. Build it with the system Swift compiler:

```bash
apps/macos/build-app.sh
open .tmp/ContextBridge.app
```

The script writes `.tmp/ContextBridge.app`, which is gitignored. The Core must already be listening on `127.0.0.1:47321` with the built `packages/core/dist/cli.js`. If that process is still an older build, restart it after `pnpm run build`. The window shows Core unavailable when health fails. It does not start a second server by itself.

SwiftUI tests were not added. The session and memory checks run under `pnpm test`.

The Accessibility diagnostic compiles with the system Swift compiler:

```bash
swiftc -O -o .tmp/cb-ax-diag apps/macos-accessibility-diagnostic/main.swift
.tmp/cb-ax-diag
```

`.tmp/` is gitignored. The probe prints the localized name, bundle id, bundle path, and executable. Only when `trusted` is true does it count roles. It does not print message bodies.

On 2026-12-18 the rerun printed `trusted false`. `--prompt` had already been passed once and was not passed again. Enable `cb-ax-diag` if System Settings lists it. The binary is started from Cursor's shell, so the checkbox may be on Cursor (the app whose localized name is Grok Build and whose path is `/Applications/Cursor.app`). Then run the command above again, without `--prompt`.

Selected-text, input, output, conversation, and insertion checks are not in the binary yet. They are added after a trusted run shows a tree. Insertion still needs a separate yes before any field is changed, and the probe must not press Send.
