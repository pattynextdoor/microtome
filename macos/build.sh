#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
mkdir -p target
stage=$(mktemp -d target/reader.XXXXXX)
trap 'rm -rf "$stage"' EXIT
app="$stage/Microtome.app"
bin="$app/Contents/MacOS"
mkdir -p "$bin" "$app/Contents/Resources" "$stage/Microtome.iconset"
cp macos/Info.plist "$app/Contents/Info.plist"
"${BLOOD:-blood}" build tome.main --release -o "$bin/tome"
xcrun swiftc -O -parse-as-library -module-cache-path target/swift-cache -target "$(uname -m)-apple-macosx15.0" \
    macos/Document.swift macos/Reader.swift macos/ReaderApp.swift macos/main.swift -o "$bin/Microtome"
xcrun swift -module-cache-path target/swift-cache macos/icon.swift "$stage/Microtome.iconset"
iconutil -c icns "$stage/Microtome.iconset" -o "$app/Contents/Resources/Microtome.icns"
codesign --force --sign - "$bin/tome"
codesign --force --sign - "$app"
codesign --verify --deep --strict "$app"
if [ -e target/Microtome.app ]; then
    test ! -L target/Microtome.app
    test "$(plutil -extract CFBundleIdentifier raw target/Microtome.app/Contents/Info.plist)" = com.pattynextdoor.microtome
    mv target/Microtome.app "$stage/previous.app"
fi
mv "$app" target/Microtome.app
printf 'Built %s/target/Microtome.app\n' "$PWD"
