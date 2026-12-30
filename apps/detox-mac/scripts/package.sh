#!/bin/sh
# Baut KiezCoins-Digital-Detox.pkg: App nach /Applications, Hilfsdienst nach /Library (hält nach dem Löschen der App).
# Signatur (Bauplan Mac: Developer ID, Notarisierung): APP_IDENTITY = „Developer ID Application: …“, INSTALLER_IDENTITY =
# „Developer ID Installer: …“, beide aus dem Schlüsselbund. Ohne sie ad hoc signiert, wie bisher in der Probe.
# Notarisieren und Heften macht .github/workflows/detox-mac-release.yml.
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
version=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' packaging/Info.plist)
if [ -n "${APP_IDENTITY:-}" ]; then
  # Gehärtete Laufzeit und Zeitstempel verlangt Apples Notarisierung
  codesign --force --options runtime --timestamp --sign "$APP_IDENTITY" "$root/Library/PrivilegedHelperTools/de.kiezcoins.detox.helper"
  codesign --force --options runtime --timestamp --sign "$APP_IDENTITY" "$app"
  codesign --verify --strict --verbose=2 "$app"
else
  codesign --force --sign - "$app" "$root/Library/PrivilegedHelperTools/de.kiezcoins.detox.helper"
fi
set -- --root "$root" --identifier de.kiezcoins.detox.mac --version "$version" --scripts packaging/scripts --install-location /
if [ -n "${INSTALLER_IDENTITY:-}" ]; then set -- "$@" --sign "$INSTALLER_IDENTITY" --timestamp; fi
pkgbuild "$@" .build/KiezCoins-Digital-Detox.pkg
echo ".build/KiezCoins-Digital-Detox.pkg"
