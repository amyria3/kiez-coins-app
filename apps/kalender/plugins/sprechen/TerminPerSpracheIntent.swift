import AppIntents
import Foundation

// Einstieg „Termin per Sprache ändern“ (Maria, 2026-12-29): Siri, die Aktionstaste, das Kontrollzentrum und der
// Sperrbildschirm starten nur die Aufnahme. Zuhören und Verstehen macht die App selbst (Seite „Sprechen“).
// Als App Shortcut ist der Befehl ohne Einrichtung da, sobald die App installiert ist.

@available(iOS 18.0, *)
struct TerminPerSpracheIntent: AppIntent {
  static let title: LocalizedStringResource = "Termin per Sprache ändern"
  static let description = IntentDescription("Öffnet KiezCoins Calendar, der Kalender hört sofort zu.")
  static let openAppWhenRun: Bool = true

  @MainActor
  func perform() async throws -> some IntentResult & OpensIntent {
    .result(opensIntent: OpenURLIntent(URL(string: "kiezcoinscalendar://sprechen")!))
  }
}

@available(iOS 18.0, *)
struct KalenderShortcuts: AppShortcutsProvider {
  static var appShortcuts: [AppShortcut] {
    AppShortcut(
      intent: TerminPerSpracheIntent(),
      phrases: [
        "Termin ändern mit \(.applicationName)",
        "\(.applicationName) Termin ändern",
        "Change an event in \(.applicationName)",
      ],
      shortTitle: "Termin ändern",
      systemImageName: "mic"
    )
  }
}
