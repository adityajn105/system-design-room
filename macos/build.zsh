#!/bin/zsh
set -euo pipefail
cd "${0:A:h:h}"
dest="${1:?Pass an absolute output directory}"
cache="${TMPDIR:-/tmp}/design-room-swift-cache"
mkdir -p "$cache" "$dest"
build=$(mktemp -d "$dest/build.XXXXXX")
app="$build/Design Room.app"
res="$app/Contents/Resources"
mkdir -p "$app/Contents/MacOS" "$res/room" "$build/DesignRoom.iconset"
cp macos/Info.plist "$app/Contents/"
swiftc -module-cache-path "$cache" -parse-as-library -O macos/Launcher.swift -o "$app/Contents/MacOS/DesignRoom"
swift -module-cache-path "$cache" macos/Icon.swift "$build/DesignRoom.iconset"
iconutil -c icns "$build/DesignRoom.iconset" -o "$res/DesignRoom.icns"
mkdir -p "$res/room/public"
cp public/*.{css,html,js,svg} "$res/room/public/"
cp -R node_modules package.json connections.mjs policy.mjs providers.mjs review.mjs server.mjs speech.mjs storage.mjs dictate.py "$res/room/"
if [[ -x Interview ]]; then
 cp Interview "$res/room/Interview"
 codesign --force --sign - "$res/room/Interview"
fi
codesign --force --sign - "$app"
codesign --verify --deep --strict "$app"
print "$app"
