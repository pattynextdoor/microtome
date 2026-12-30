#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
app=target/Microtome.app
codesign --verify --deep --strict "$app"
tmp=$(mktemp -d target/check.XXXXXX)
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/docs/assets"
cat > "$tmp/docs/Primer.md" <<'EOF'
# Native reader

## Registration

A `Blood` monograph with a relative image.

![Plate](assets/plate%20one.svg)

[Second document](Other%20File.markdown#details) · [Jump](#finishing)

## Finishing

![Outside](../outside.svg) ![Alias](assets/alias.svg) ![Remote](https://example.invalid/missing.png)

<script>window.bad=true</script>
EOF
printf '# Companion\n\n## Details\n\nBody.\n' > "$tmp/docs/Other File.markdown"
printf 'No headings.\n' > "$tmp/docs/Plain.md"
printf 'Plain text\n' > "$tmp/docs/Plain.txt"
printf '\377' > "$tmp/docs/Malformed.md"
printf '<svg xmlns="http://www.w3.org/2000/svg" width="360" height="85"><path stroke="red" d="M0 0L360 85"/></svg>' > "$tmp/outside.svg"
cp "$tmp/outside.svg" "$tmp/docs/assets/plate one.svg"
ln -s ../../outside.svg "$tmp/docs/assets/alias.svg"
xcrun swiftc -parse-as-library -module-cache-path target/swift-cache \
    macos/Document.swift macos/Reader.swift macos/ReaderApp.swift macos/Verify.swift -o "$tmp/verify"
"$tmp/verify" "$app/Contents/MacOS/tome" "$tmp/docs"
