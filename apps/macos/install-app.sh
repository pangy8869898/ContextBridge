#!/bin/sh
set -eu
root=$(CDPATH= cd -- "$(dirname "$0")/../.." && pwd)
src="$root/.tmp/ContextBridge.app"
if [ ! -d "$src" ]; then
  echo "Build the app first with apps/macos/build-app.sh." >&2
  exit 1
fi
bundle_id=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$src/Contents/Info.plist")
if [ "$bundle_id" != "dev.contextbridge.macos" ]; then
  echo "The built app bundle identifier is $bundle_id, not dev.contextbridge.macos." >&2
  exit 1
fi
dest_dir="${HOME}/Applications"
mkdir -p "$dest_dir"
dest="$dest_dir/ContextBridge.app"
if pgrep -f "$dest/Contents/MacOS/ContextBridge" >/dev/null 2>&1; then
  echo "Stopping the installed ContextBridge copy before replacing it."
  pkill -f "$dest/Contents/MacOS/ContextBridge" || true
  sleep 1
fi
if pgrep -f "$dest/Contents/Resources/runtime/packages/core/dist/cli.js" >/dev/null 2>&1; then
  echo "Stopping the Core started from the installed app bundle."
  pkill -f "$dest/Contents/Resources/runtime/packages/core/dist/cli.js" || true
  sleep 1
fi
rm -rf "$dest"
ditto --norsrc "$src" "$dest"
xattr -cr "$dest" || true
installed_id=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$dest/Contents/Info.plist")
if [ "$installed_id" != "dev.contextbridge.macos" ]; then
  echo "The installed app bundle identifier is $installed_id, not dev.contextbridge.macos." >&2
  exit 1
fi
display=$(/usr/libexec/PlistBuddy -c 'Print :ContextBridgeDisplayVersion' "$dest/Contents/Info.plist")
echo "Installed $display to $dest without rebuilding it."
echo "Routine Core updates do not replace this app. Replacing the app keeps Accessibility only when the new copy has the same signing identity."
echo "If Accessibility is missing, open System Settings → Privacy & Security → Accessibility, remove any old ContextBridge entry, add this copy, turn it on, then press Recheck."
if pgrep -f 'ContextBridge.app/Contents/MacOS/ContextBridge' >/dev/null 2>&1; then
  echo "Another ContextBridge process is still running. Quit older copies so this installed app is the only one using the menu bar and Core."
fi
codesign -dv "$dest" 2>&1 | awk '/^Identifier=/ || /^Signature=/ || /^CDHash=/ { print }'
printf '%s\n' "$dest"
