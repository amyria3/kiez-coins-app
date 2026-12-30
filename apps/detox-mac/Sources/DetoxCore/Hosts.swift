import Foundation

/// Webseiten-Sperre über /etc/hosts, wie SelfControl (GPL, darum nur die Technik, kein Code).
/// Der Abschnitt zwischen den Markierungen gehört Detox; alles andere in der Datei bleibt unberührt.
public enum Hosts {
  public static let begin = "# >>> KiezCoins Digital Detox (nicht von Hand ändern)"
  public static let end = "# <<< KiezCoins Digital Detox"

  /// Datei ohne den Detox-Abschnitt
  public static func strip(_ text: String) -> String {
    var out: [Substring] = []
    var inside = false
    for line in text.split(separator: "\n", omittingEmptySubsequences: false) {
      if line == begin { inside = true; continue }
      if line == end { inside = false; continue }
      if !inside { out.append(line) }
    }
    while out.last == "" { out.removeLast() }
    return out.joined(separator: "\n") + "\n"
  }

  /// Datei mit dem Abschnitt für diese Webseiten; ohne Webseiten ohne Abschnitt
  public static func apply(_ text: String, sites: [String]) -> String {
    let base = strip(text)
    guard !sites.isEmpty else { return base }
    let lines = sites.flatMap { ["0.0.0.0\t\($0)", "::\t\($0)"] }
    return base + "\n" + ([begin] + lines + [end]).joined(separator: "\n") + "\n"
  }
}
