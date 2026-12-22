#!/bin/sh
set -eu
root=$(CDPATH= cd -- "$(dirname "$0")/../.." && pwd)
sdk=$(xcrun --show-sdk-path)
stage=$(mktemp -d /tmp/contextbridge-app.XXXXXX)
app="$stage/ContextBridge.app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
cp "$root/apps/macos/Info.plist" "$app/Contents/Info.plist"
short=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$app/Contents/Info.plist")
build=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleVersion' "$app/Contents/Info.plist")
display=$(/usr/libexec/PlistBuddy -c 'Print :ContextBridgeDisplayVersion' "$app/Contents/Info.plist")
bundle=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$app/Contents/Info.plist")
if [ "$short" != "0.1.0" ] || [ "$build" != "7" ] || [ "$display" != "v0.1.0-alpha.7" ] || [ "$bundle" != "dev.contextbridge.macos" ]; then
  echo "Info.plist version metadata does not match AppVersion." >&2
  exit 1
fi
swiftc -parse-as-library -O -sdk "$sdk" -target arm64-apple-macos14.0 \
  -framework SwiftUI -framework AppKit -framework ApplicationServices -framework WebKit -framework Carbon -framework UserNotifications \
  -o "$app/Contents/MacOS/ContextBridge" \
  "$root/apps/macos/Sources/AppVersion.swift" \
  "$root/apps/macos/Sources/HostProbe.swift" \
  "$root/apps/macos/Sources/WorkspaceLayout.swift" \
  "$root/apps/macos/Sources/WindowArranger.swift" \
  "$root/apps/macos/Sources/ConversationIdentity.swift" \
  "$root/apps/macos/Sources/ComposerDraft.swift" \
  "$root/apps/macos/Sources/ComposerInsertion.swift" \
  "$root/apps/macos/Sources/AXSupport.swift" \
  "$root/apps/macos/Sources/LatestResponse.swift" \
  "$root/apps/macos/Sources/WebPanelStore.swift" \
  "$root/apps/macos/Sources/OfficialWebPanel.swift" \
  "$root/apps/macos/Sources/NativeBridge.swift" \
  "$root/apps/macos/Sources/FolderAssociation.swift" \
  "$root/apps/macos/Sources/NativeOrchestration.swift" \
  "$root/apps/macos/Sources/HotKeyCenter.swift" \
  "$root/apps/macos/Sources/TransferActions.swift" \
  "$root/apps/macos/Sources/TransferFeedback.swift" \
  "$root/apps/macos/Sources/TransferView.swift" \
  "$root/apps/macos/Sources/ProductStatus.swift" \
  "$root/apps/macos/Sources/AccountSession.swift" \
  "$root/apps/macos/Sources/ProviderCapability.swift" \
  "$root/apps/macos/Sources/AccountsView.swift" \
  "$root/apps/macos/Sources/OnboardingView.swift" \
  "$root/apps/macos/Sources/ProductRoot.swift" \
  "$root/apps/macos/Sources/ProductSettings.swift" \
  "$root/apps/macos/Sources/WorkspaceActions.swift" \
  "$root/apps/macos/Sources/WorkspaceView.swift" \
  "$root/apps/macos/Sources/ContextBridgeApp.swift"
cli="$root/packages/core/dist/cli.js"
if [ ! -f "$cli" ]; then
  echo "Missing $cli. Run pnpm run build first." >&2
  exit 1
fi
runtime="$app/Contents/Resources/runtime"
mkdir -p "$runtime/packages/core/node_modules/@contextbridge" \
  "$runtime/packages/protocol/node_modules" \
  "$runtime/packages/privacy" \
  "$runtime/apps/dashboard"
cp "$root/packages/core/package.json" "$runtime/packages/core/package.json"
cp -R "$root/packages/core/dist" "$runtime/packages/core/dist"
cp "$root/packages/protocol/package.json" "$runtime/packages/protocol/package.json"
cp -R "$root/packages/protocol/dist" "$runtime/packages/protocol/dist"
cp "$root/packages/privacy/package.json" "$runtime/packages/privacy/package.json"
cp -R "$root/packages/privacy/dist" "$runtime/packages/privacy/dist"
cp -R "$root/apps/dashboard/." "$runtime/apps/dashboard/"
cp -R "$root/packages/protocol" "$runtime/packages/core/node_modules/@contextbridge/protocol"
cp -R "$root/packages/privacy" "$runtime/packages/core/node_modules/@contextbridge/privacy"
rm -rf "$runtime/packages/core/node_modules/@contextbridge/protocol/node_modules" \
  "$runtime/packages/core/node_modules/@contextbridge/protocol/test" \
  "$runtime/packages/core/node_modules/@contextbridge/privacy/node_modules" \
  "$runtime/packages/core/node_modules/@contextbridge/privacy/test"
zod=$(node -e "console.log(require('path').dirname(require.resolve('zod/package.json', { paths: ['$root/packages/protocol'] })))")
mkdir -p "$runtime/packages/protocol/node_modules" \
  "$runtime/packages/core/node_modules/@contextbridge/protocol/node_modules"
cp -R "$zod" "$runtime/packages/protocol/node_modules/zod"
cp -R "$zod" "$runtime/packages/core/node_modules/@contextbridge/protocol/node_modules/zod"
if [ -x /opt/homebrew/bin/node ]; then
  node=/opt/homebrew/bin/node
elif [ -x /usr/local/bin/node ]; then
  node=/usr/local/bin/node
else
  node=$(command -v node)
fi
printf '%s\n' "$node" > "$app/Contents/Resources/core-launch.txt"
xattr -cr "$app" || true
identity=$(security find-identity -p codesigning -v 2>/dev/null | awk -F'"' '/Apple Development/ { print $2; exit }')
if [ -n "$identity" ]; then
  codesign --force --sign "$identity" --identifier dev.contextbridge.macos "$app"
  echo "signed with Apple Development identity"
else
  codesign --force --sign - --identifier dev.contextbridge.macos "$app"
  echo "ad-hoc signature. Rebuilding changes the hash, so macOS can drop an Accessibility grant."
fi
codesign -dv "$app" 2>&1 | awk '/^CDHash=/ { print "cdhash " $0 }'
dest="$root/.tmp/ContextBridge.app"
rm -rf "$dest"
mkdir -p "$root/.tmp"
ditto --norsrc "$app" "$dest"
xattr -cr "$dest" || true
printf '%s\n' "$app"
printf '%s\n' "$dest"
