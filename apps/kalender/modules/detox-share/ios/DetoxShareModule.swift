import ExpoModulesCore

/// Schreibt Tagesbeginn und Feierabend in die App-Gruppe von KiezCoins Digital Detox.
/// Detox liest den Schlüssel `kalender_dein_tag` (apps/detox/lib/shield.ios.ts, readSharedDayTimes)
/// für die Sperrzeiten „bis Feierabend“ und „ab Feierabend“.
public class DetoxShareModule: Module {
  static let group = "group.de.kiezcoins.detox"
  static let key = "kalender_dein_tag"

  public func definition() -> ModuleDefinition {
    Name("DetoxShare")

    /// false, wenn die App-Gruppe fehlt (Build ohne Berechtigung)
    Function("setDayTimes") { (start: String, end: String) -> Bool in
      guard let defaults = UserDefaults(suiteName: DetoxShareModule.group) else { return false }
      defaults.set(["start": start, "end": end], forKey: DetoxShareModule.key)
      return true
    }
  }
}
