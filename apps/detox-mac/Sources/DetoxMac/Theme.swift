import AppKit
import CoreText
import SwiftUI

/// Farben schalten mit hell/dunkel des Macs, Werte aus Theme.generated.swift (packages/ui).
func dynamic(light: (Double, Double, Double, Double), dark: (Double, Double, Double, Double)) -> Color {
  Color(nsColor: NSColor(name: nil) { appearance in
    let c = appearance.bestMatch(from: [.darkAqua, .aqua]) == .darkAqua ? dark : light
    return NSColor(srgbRed: c.0, green: c.1, blue: c.2, alpha: c.3)
  })
}

struct TextStyle {
  let font: String
  let size: CGFloat
  let lineHeight: CGFloat
  let tracking: CGFloat
}

enum Fonts {
  /// Space Grotesk und Space Mono aus dem App-Bündel anmelden, einmal beim Start
  static func register() {
    // Im fertigen Programm liegen sie in Contents/Resources (scripts/package.sh), beim Entwickeln im SwiftPM-Bündel
    guard let dir = Bundle.main.url(forResource: "Fonts", withExtension: nil) ?? Bundle.module.url(forResource: "Fonts", withExtension: nil),
          let files = try? FileManager.default.contentsOfDirectory(at: dir, includingPropertiesForKeys: nil) else { return }
    for url in files where url.pathExtension == "ttf" {
      CTFontManagerRegisterFontsForURL(url as CFURL, .process, nil)
    }
  }
}

extension View {
  /// Text im Stil aus packages/ui: Schrift, Größe, Zeilenhöhe, Laufweite
  func kiez(_ style: TextStyle, color: Color = Palette.textPrimary) -> some View {
    font(.custom(style.font, fixedSize: style.size))
      .tracking(style.tracking)
      .lineSpacing(max(0, style.lineHeight - style.size * 1.2))
      .foregroundStyle(color)
  }
}

/// Knopf wie `Button` in packages/ui: Hauptknopf gefüllt, sonst Umriss; Höhe 48, Pille
struct KiezButtonStyle: ButtonStyle {
  var primary = true
  /// So breit wie die Spalte (gestapelte Knöpfe)
  var fill = false
  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .kiez(TextStyles.bodyStrong, color: primary ? Palette.onAccent : Palette.accent)
      .padding(.horizontal, Space.s24)
      .frame(maxWidth: fill ? .infinity : nil, minHeight: 48)
      .background(Capsule().fill(primary ? Palette.accent : Color.clear))
      .overlay(Capsule().stroke(Palette.accent, lineWidth: primary ? 0 : 1.5))
      .opacity(configuration.isPressed ? 0.7 : 1)
      .contentShape(Capsule())
  }
}
