import Foundation

/// Server `detox` (supabase/functions/detox), derselbe wie am iPhone: ohne Konto, Gerät + Geheimnis.
/// Der Mac ist dort ein eigenes Gerät. Die Kennung legt der Hilfsdienst an; die App liest sie mit.
/// Eine Freigabe zu fälschen geht damit nicht: „frei“ setzt nur die Vertrauensperson (oder der Code aus der Mail).
public enum Server {
  static let url = URL(string: "https://aqxzxpxrshizlaqyjplw.supabase.co/functions/v1/detox")!
  /// Publishable Key, öffentlich
  static let key = "sb_publishable_WqrL7Y7Wm0l9cq4tHQpjAQ_iooAaNe0"

  public struct Identity: Codable, Equatable, Sendable {
    public var geraet: String
    public var geheimnis: String
    public init(geraet: String, geheimnis: String) {
      self.geraet = geraet
      self.geheimnis = geheimnis
    }
  }

  public static let identityFile = Paths.support.appendingPathComponent("geraet.json")

  public static func loadIdentity() -> Identity? {
    guard let data = try? Data(contentsOf: identityFile) else { return nil }
    return try? JSONDecoder().decode(Identity.self, from: data)
  }

  /// Aufruf mit Gerät und Geheimnis; Antwort als JSON-Objekt. Fehler des Servers stehen unter „error“.
  public static func call(_ action: String, _ body: [String: Any] = [:], identity: Identity?) async -> [String: Any] {
    var payload = body
    payload["aktion"] = action
    if let id = identity {
      payload["geraet"] = id.geraet
      payload["geheimnis"] = id.geheimnis
    }
    var req = URLRequest(url: url, timeoutInterval: 15)
    req.httpMethod = "POST"
    req.setValue("application/json", forHTTPHeaderField: "Content-Type")
    req.setValue(key, forHTTPHeaderField: "apikey")
    req.httpBody = try? JSONSerialization.data(withJSONObject: payload)
    guard let (data, _) = try? await URLSession.shared.data(for: req),
          let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return ["error": "netz"] }
    return obj
  }

  /// Link für die Vertrauensperson, wie am iPhone (`inviteLink` in apps/detox/lib/notfall.ts)
  public static func inviteLink(_ token: String) -> String {
    "https://app.kiezcoins.de/detox/vertrauen?t=" + (token.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? token)
  }

  /// Token aus einem Einladungslink, den jemand einfügt
  public static func token(fromLink raw: String) -> String? {
    let s = raw.trimmingCharacters(in: .whitespacesAndNewlines)
    if let c = URLComponents(string: s), let t = c.queryItems?.first(where: { $0.name == "t" })?.value, !t.isEmpty { return t }
    return s.count >= 16 && !s.contains("/") ? s : nil
  }
}

/// Freigabe im Notfall: nur, wenn der Server sie als „frei“ führt. Gilt bis zum Ende der laufenden Sperre.
public func applyRelease(_ config: Config, planId: String, releaseId: String, serverStatus: String, now: Date, calendar: Calendar = .current) -> Config? {
  guard serverStatus == "frei", !(config.usedReleases ?? []).contains(releaseId), let i = config.plans.firstIndex(where: { $0.id == planId }),
        isRunning(config.plans[i], now: now, day: config.day, calendar: calendar) else { return nil }
  var next = config
  next.plans[i].releasedUntil = periodEnd(config.plans[i], now: now, day: config.day, calendar: calendar)
  next.usedReleases = ((config.usedReleases ?? []) + [releaseId]).suffix(200)
  return next
}
