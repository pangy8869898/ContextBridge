#!/bin/sh
set -eu
root=$(CDPATH= cd -- "$(dirname "$0")/../.." && pwd)
sdk=$(xcrun --show-sdk-path)
app="$root/.tmp/ContextBridge.app"
rm -rf "$app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
cp "$root/apps/macos/Info.plist" "$app/Contents/Info.plist"
swiftc -parse-as-library -O -sdk "$sdk" -target arm64-apple-macos14.0 \
  -framework SwiftUI -framework AppKit -framework ApplicationServices \
  -o "$app/Contents/MacOS/ContextBridge" \
  "$root/apps/macos/Sources/ContextBridgeApp.swift"
printf '%s\n' "$app"
