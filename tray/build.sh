#!/bin/sh
# Builds the menu bar app into ~/Applications/Roadmapper.app.
# Run again after moving the repo: the app remembers this repo's folder.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
repo=$(dirname "$here")
app="$HOME/Applications/Roadmapper.app"

rm -rf "$app"
mkdir -p "$app/Contents/MacOS"
mkdir -p "$app/Contents/Resources"
swiftc -O "$here/Roadmapper.swift" -o "$app/Contents/MacOS/Roadmapper"

# App icon from public/icon.svg, inset to the macOS icon grid (824 of 1024 px)
tmp=$(mktemp -d)
qlmanage -t -s 824 -o "$tmp" "$repo/public/icon.svg" >/dev/null 2>&1
sips -p 1024 1024 "$tmp/icon.svg.png" --out "$tmp/full.png" >/dev/null
mkdir "$tmp/Roadmapper.iconset"
for s in 16 32 128 256 512; do
  sips -z $s $s "$tmp/full.png" --out "$tmp/Roadmapper.iconset/icon_${s}x${s}.png" >/dev/null
  sips -z $((s * 2)) $((s * 2)) "$tmp/full.png" --out "$tmp/Roadmapper.iconset/icon_${s}x${s}@2x.png" >/dev/null
done
iconutil -c icns "$tmp/Roadmapper.iconset" -o "$app/Contents/Resources/Roadmapper.icns"
rm -rf "$tmp"
cat > "$app/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleName</key><string>Roadmapper</string>
  <key>CFBundleIdentifier</key><string>local.roadmapper.tray</string>
  <key>CFBundleExecutable</key><string>Roadmapper</string>
  <key>CFBundleIconFile</key><string>Roadmapper</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>LSUIElement</key><true/>
  <key>RoadmapperRepo</key><string>$repo</string>
</dict></plist>
PLIST
codesign --force --sign - "$app"
echo "Built $app"
