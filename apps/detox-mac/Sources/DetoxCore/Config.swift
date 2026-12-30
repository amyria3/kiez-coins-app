import Foundation

/// Alles, was der Hilfsdienst hält. Er schreibt die Datei, die App darf nur lesen und Änderungen vorschlagen.
public struct Config: Codable, Equatable, Sendable {
  public var plans: [Plan]
  public var day: DayTimes
  /// Aufschub je Sperrzeit: bis wann, und für welches Ende der Sperre (einmal je Sperrzeit)
  public var delays: [String: Delay]
  /// Schon eingelöste Freigaben vom Server; jede gilt einmal
  public var usedReleases: [String]?

  public init(plans: [Plan] = [], day: DayTimes = .standard, delays: [String: Delay] = [:], usedReleases: [String]? = nil) {
    self.plans = plans
    self.day = day
    self.delays = delays
    self.usedReleases = usedReleases
  }

  public static let empty = Config()
}

public struct Delay: Codable, Equatable, Sendable {
  public var until: Date
  /// Ende der Sperre, für die der Aufschub galt; danach darf es wieder einen geben
  public var periodEnd: Date
  public init(until: Date, periodEnd: Date) {
    self.until = until
    self.periodEnd = periodEnd
  }
}

/// Wo die Dateien liegen. Unter /Library, damit die Sperre auch nach dem Löschen der App hält.
public enum Paths {
  public static let support = URL(fileURLWithPath: "/Library/Application Support/de.kiezcoins.detox")
  /// Nur der Hilfsdienst (root) schreibt hier
  public static let config = support.appendingPathComponent("config.json")
  /// Hier legt die App Vorschläge ab; der Hilfsdienst prüft und löscht sie
  public static let inbox = support.appendingPathComponent("inbox")
  public static let hosts = URL(fileURLWithPath: "/etc/hosts")
}

public enum Coding {
  public static let encoder: JSONEncoder = {
    let e = JSONEncoder()
    e.dateEncodingStrategy = .iso8601
    e.outputFormatting = [.prettyPrinted, .sortedKeys]
    return e
  }()
  public static let decoder: JSONDecoder = {
    let d = JSONDecoder()
    d.dateDecodingStrategy = .iso8601
    return d
  }()
}

extension Config {
  /// Läuft die Sperrzeit gerade und ist nicht aufgeschoben?
  public func isBlocking(_ plan: Plan, now: Date, calendar: Calendar = .current) -> Bool {
    guard isRunning(plan, now: now, day: day, calendar: calendar) else { return false }
    if let d = delays[plan.id], now < d.until { return false }
    return true
  }

  /// Programme, die gerade beendet werden
  public func blockedApps(now: Date, calendar: Calendar = .current) -> Set<String> {
    Set(plans.filter { isBlocking($0, now: now, calendar: calendar) }.flatMap(\.apps))
  }

  /// Webseiten, die gerade gesperrt sind, jeweils mit „www.“
  public func blockedSites(now: Date, calendar: Calendar = .current) -> [String] {
    let hosts = plans.filter { isBlocking($0, now: now, calendar: calendar) }.flatMap(\.sites).compactMap(normalizeSite)
    return Array(Set(hosts.flatMap { $0.hasPrefix("www.") ? [$0, String($0.dropFirst(4))] : [$0, "www." + $0] })).sorted()
  }
}

/// „https://www.Instagram.com/explore“ → „www.instagram.com“. Ungültiges → nil.
public func normalizeSite(_ raw: String) -> String? {
  var s = raw.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
  if let r = s.range(of: "://") { s = String(s[r.upperBound...]) }
  s = String(s.split(separator: "/").first ?? "")
  s = String(s.split(separator: ":").first ?? "")
  let ok = s.contains(".") && s.allSatisfy { $0.isLetter || $0.isNumber || $0 == "." || $0 == "-" }
  return ok && !s.hasPrefix(".") && !s.hasSuffix(".") ? s : nil
}

/// Regeln für Änderungen, die die App vorschlägt (Maria, 2026-12-29: „Man sollte sie nicht ausschalten können“).
/// Eine laufende Sperrzeit bleibt, wie sie ist, oder wird strenger: gleiche Zeiten, an, Apps und Webseiten nur dazu.
/// Freigaben (`releasedUntil`) kommen nie über diesen Weg, nur über den Notfall.
public func acceptChange(current: Config, proposed: Config, now: Date, calendar: Calendar = .current) -> Config {
  var result = proposed
  result.delays = current.delays
  result.usedReleases = current.usedReleases
  var plans: [Plan] = []
  for var p in proposed.plans {
    let old = current.plans.first { $0.id == p.id }
    p.releasedUntil = old?.releasedUntil
    if p.mode == .always && !p.on {
      // „Immer“ ausschalten wirkt ab dem nächsten 0:00
      p.offFrom = old.map { $0.on ? nextMidnight(now, calendar: calendar) : ($0.offFrom ?? now) } ?? now
    }
    plans.append(p)
  }
  // Was gerade sperrt, bleibt mindestens so streng
  for old in current.plans where current.isBlocking(old, now: now, calendar: calendar) || isRunning(old, now: now, day: current.day, calendar: calendar) {
    guard let i = plans.firstIndex(where: { $0.id == old.id }) else {
      plans.append(old)
      continue
    }
    var p = plans[i]
    p.mode = old.mode
    p.from = old.from
    p.to = old.to
    p.days = Array(Set(old.days).union(p.days)).sorted()
    p.apps = Array(Set(old.apps).union(p.apps)).sorted()
    p.sites = Array(Set(old.sites).union(p.sites)).sorted()
    p.delayMinutes = min(old.delayMinutes, p.delayMinutes)
    if old.mode == .always {
      // Aus wirkt ab dem nächsten 0:00; ein schon gesetztes Ende bleibt
      p.offFrom = p.on ? nil : (old.on ? nextMidnight(now, calendar: calendar) : old.offFrom)
    } else {
      p.on = true
    }
    plans[i] = p
  }
  result.plans = plans
  // Tagesbeginn und Feierabend nicht verschieben, solange eine Sperrzeit daran hängt und läuft
  let usesDay = current.plans.contains { ($0.mode == .untilEvening || $0.mode == .fromEvening) && isRunning($0, now: now, day: current.day, calendar: calendar) }
  if usesDay { result.day = current.day }
  return result
}

/// „Noch N Minuten“: einmal je Sperrzeit, so lang wie bei der Sperrzeit eingestellt. Nil, wenn es keinen gibt.
public func grantDelay(_ config: Config, planId: String, now: Date, calendar: Calendar = .current) -> Config? {
  guard let plan = config.plans.first(where: { $0.id == planId }), plan.delayMinutes > 0,
        isRunning(plan, now: now, day: config.day, calendar: calendar) else { return nil }
  let end = periodEnd(plan, now: now, day: config.day, calendar: calendar)
  if let d = config.delays[planId], d.periodEnd == end { return nil }
  var next = config
  next.delays[planId] = Delay(until: now.addingTimeInterval(TimeInterval(plan.delayMinutes * 60)), periodEnd: end)
  return next
}
