// swift-tools-version:5.9
// KiezCoins Digital Detox für den Mac (Bauplan: Doku kiez-coins/konzept/Apps_sperren.md, „Bauplan Mac“).
// DetoxCore: Logik ohne Oberfläche, getestet. DetoxMac: Leiste oben + Fenster, beendet gesperrte Apps.
// DetoxHelper: Hilfsdienst mit Admin-Recht, hält Sperrzeiten und Webseiten-Sperre.
import PackageDescription

let package = Package(
  name: "DetoxMac",
  platforms: [.macOS(.v14)],
  products: [
    .executable(name: "DetoxMac", targets: ["DetoxMac"]),
    .executable(name: "DetoxHelper", targets: ["DetoxHelper"]),
  ],
  targets: [
    .target(name: "DetoxCore"),
    .executableTarget(name: "DetoxMac", dependencies: ["DetoxCore"], resources: [.copy("Resources/Fonts")]),
    .executableTarget(name: "DetoxHelper", dependencies: ["DetoxCore"]),
    .testTarget(name: "DetoxCoreTests", dependencies: ["DetoxCore"]),
  ]
)
