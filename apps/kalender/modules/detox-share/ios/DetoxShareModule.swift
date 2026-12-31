import ExpoModulesCore

/// Gemeinsame App-Gruppe mit KiezCoins Digital Detox. Was darin steht und wer es schreibt:
/// packages/ui/lib/detoxKalender.ts.
public class DetoxShareModule: Module {
  static let group = "group.de.kiezcoins.detox"
  static let key = "kalender_dein_tag"

  public func definition() -> ModuleDefinition {
    Name("DetoxShare")

    /// Tagesbeginn und Feierabend für „bis Feierabend“ und „ab Feierabend“ in Detox.
    /// false, wenn die App-Gruppe fehlt (Build ohne Berechtigung)
    Function("setDayTimes") { (start: String, end: String) -> Bool in
      guard let defaults = UserDefaults(suiteName: DetoxShareModule.group) else { return false }
      defaults.set(["start": start, "end": end], forKey: DetoxShareModule.key)
      return true
    }

    /// Einen Wert aus der App-Gruppe lesen, als JSON in einer Liste mit einem Element (so gehen auch Zahlen und
    /// Texte durch JSONSerialization). nil, wenn der Schlüssel oder die App-Gruppe fehlt.
    Function("read") { (key: String) -> String? in
      guard let defaults = UserDefaults(suiteName: DetoxShareModule.group),
        let value = defaults.object(forKey: key),
        JSONSerialization.isValidJSONObject([value]),
        let data = try? JSONSerialization.data(withJSONObject: [value])
      else { return nil }
      return String(data: data, encoding: .utf8)
    }
  }
}
