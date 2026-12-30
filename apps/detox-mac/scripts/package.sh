#!/bin/sh
# Baut KiezCoins-Digital-Detox.pkg: App nach /Applications, Hilfsdienst nach /Library (hält nach dem Löschen der App).
# Ohne Signatur, bis Maria Arkadieff ein Developer-ID-Zertifikat anlegt (Bauplan Mac: Developer ID, Notarisierung).
set -e
cd "$(dirname "$0")/.."
swift build -c release --arch arm64 --arch x86_64
bin=$(swift build -c release --arch arm64 --arch x86_64 --show-bin-path)
root=.build/pkgroot
rm -rf "$root" && mkdir -p "$root/Applications" "$root/Library/PrivilegedHelperTools" "$root/Library/LaunchDaemons" "$root/Library/LaunchAgents"
app="$root/Applications/KiezCoins Digital Detox.app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
cp packaging/Info.plist "$app/Contents/Info.plist"
cp "$bin/DetoxMac" "$app/Contents/MacOS/DetoxMac"
cp -R Sources/DetoxMac/Resources/Fonts "$app/Contents/Resources/Fonts"
cp "$bin/DetoxHelper" "$root/Library/PrivilegedHelperTools/de.kiezcoins.detox.helper"
cp packaging/de.kiezcoins.detox.helper.plist "$root/Library/LaunchDaemons/"
cp packaging/de.kiezcoins.detox.mac.plist "$root/Library/LaunchAgents/"
codesign --force --sign - "$app" "$root/Library/PrivilegedHelperTools/de.kiezcoins.detox.helper"
pkgbuild --root "$root" --identifier de.kiezcoins.detox.mac --version 0.1.0 --scripts packaging/scripts --install-location / .build/KiezCoins-Digital-Detox.pkg
echo ".build/KiezCoins-Digital-Detox.pkg"
