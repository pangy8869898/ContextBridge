#!/bin/sh
set -eu
root=$(CDPATH= cd -- "$(dirname "$0")/../.." && pwd)
src="$root/.tmp/ContextBridge.app"
if [ ! -d "$src" ]; then
  echo "Build the app first with apps/macos/build-app.sh." >&2
  exit 1
fi
dest_dir="${HOME}/Applications"
mkdir -p "$dest_dir"
dest="$dest_dir/ContextBridge.app"
rm -rf "$dest"
ditto --norsrc "$src" "$dest"
xattr -cr "$dest" || true
echo "Installed the current signed bundle without rebuilding it."
echo "An Accessibility grant stays with this copy until the bundle is replaced by a new signature."
printf '%s\n' "$dest"
