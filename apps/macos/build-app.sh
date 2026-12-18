#!/bin/sh
set -eu
root=$(CDPATH= cd -- "$(dirname "$0")/../.." && pwd)
sdk=$(xcrun --show-sdk-path)
stage=$(mktemp -d /tmp/contextbridge-app.XXXXXX)
app="$stage/ContextBridge.app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
cp "$root/apps/macos/Info.plist" "$app/Contents/Info.plist"
swiftc -parse-as-library -O -sdk "$sdk" -target arm64-apple-macos14.0 \
  -framework SwiftUI -framework AppKit -framework ApplicationServices \
  -o "$app/Contents/MacOS/ContextBridge" \
  "$root/apps/macos/Sources/ContextBridgeApp.swift"
cli="$root/packages/core/dist/cli.js"
if [ ! -f "$cli" ]; then
  echo "Missing $cli. Run pnpm run build first." >&2
  exit 1
fi
if [ -x /opt/homebrew/bin/node ]; then
  node=/opt/homebrew/bin/node
elif [ -x /usr/local/bin/node ]; then
  node=/usr/local/bin/node
else
  node=$(command -v node)
fi
printf '%s\n%s\n' "$node" "$cli" > "$app/Contents/Resources/core-launch.txt"
xattr -cr "$app" || true
identity=$(security find-identity -p codesigning -v 2>/dev/null | awk -F'"' '/Apple Development/ { print $2; exit }')
if [ -n "$identity" ]; then
  codesign --force --sign "$identity" --identifier dev.contextbridge.macos "$app"
  echo "signed with Apple Development identity"
else
  codesign --force --sign - --identifier dev.contextbridge.macos "$app"
  echo "ad-hoc signature. Rebuilding changes the hash, so macOS can drop an Accessibility grant."
fi
dest="$root/.tmp/ContextBridge.app"
rm -rf "$dest"
mkdir -p "$root/.tmp"
ditto --norsrc "$app" "$dest"
xattr -cr "$dest" || true
printf '%s\n' "$app"
printf '%s\n' "$dest"
