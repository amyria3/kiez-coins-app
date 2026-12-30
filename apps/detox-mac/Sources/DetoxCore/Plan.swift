import Foundation

/// Sperrzeiten wie am iPhone (apps/detox/lib/plans.ts), dazu was nur der Mac kennt: Apps als Bundle-ID und Webseiten.
/// Entschieden mit Maria Arkadieff (Doku `kiez-coins/konzept/Apps_sperren.md`):
/// - Eine laufende Sperre lässt sich nicht ausschalten (2026-12-29). „Immer“ ausschalten wirkt erst ab dem nächsten 0:00.
/// - Aufschub nach der Uhr, höchstens 5 Minuten, einmal je Sperrzeit (2026-12-29).
/// - Am Mac Apps und Webseiten schon im ersten Schritt (2026-12-30).
public enum LockMode: String, Codable, CaseIterable, Sendable {
  case untilEvening, fromEvening, times, always, limit
}

/// Wochentage wie `Date.getDay()` in JavaScript: 0 Sonntag bis 6 Samstag
public typealias Weekday = Int

public struct DayTimes: Codable, Equatable, Sendable {
  public var start: String
  public var end: String
  public init(start: String, end: String) {
    self.start = start
    self.end = end
  }
  public static let standard = DayTimes(start: "08:00", end: "21:00")  // wie der Kalender ohne gespeicherten Tag (#1504)
}

public struct Plan: Codable, Equatable, Identifiable, Sendable {
  public var id: String
  public var name: String
  public var mode: LockMode
  public var from: String?
  public var to: String?
  public var days: [Weekday]
  public var limitMinutes: Int?
  /// Aufschub: 0, 1 oder 5 Minuten
  public var delayMinutes: Int
  public var on: Bool
  public var offFrom: Date?
  public var releasedUntil: Date?
  /// Nur am Mac: gesperrte Programme (Bundle-ID)
  public var apps: [String]
  /// Nur am Mac: gesperrte Webseiten, ohne „https://“ und ohne Pfad
  public var sites: [String]

  public init(
    id: String, name: String = "", mode: LockMode = .untilEvening, from: String? = "22:00", to: String? = "07:00",
    days: [Weekday] = workDays, limitMinutes: Int? = 30, delayMinutes: Int = 5, on: Bool = true, offFrom: Date? = nil,
    releasedUntil: Date? = nil, apps: [String] = [], sites: [String] = []
  ) {
    self.id = id
    self.name = name
    self.mode = mode
    self.from = from
    self.to = to
    self.days = days
    self.limitMinutes = limitMinutes
    self.delayMinutes = delayMinutes
    self.on = on
    self.offFrom = offFrom
    self.releasedUntil = releasedUntil
    self.apps = apps
    self.sites = sites
  }
}

public let allDays: [Weekday] = [1, 2, 3, 4, 5, 6, 0]
public let workDays: [Weekday] = [1, 2, 3, 4, 5]
/// Am iPhone die kürzeste Sperrzeit (Apple); der Mac hält sich daran, damit beide gleich sperren
public let minMinutes = 15

public func toMinutes(_ time: String) -> Int {
  let parts = time.split(separator: ":").compactMap { Int($0) }
  guard parts.count == 2 else { return 0 }
  return parts[0] * 60 + parts[1]
}

public func fromMinutes(_ total: Int) -> String {
  let m = ((total % 1440) + 1440) % 1440
  return "\(m / 60):" + String(format: "%02d", m % 60)
}

public struct Window: Equatable {
  public var from: Int
  public var to: Int
}

/// Beginn und Ende in Minuten ab 0:00. Ende kleiner oder gleich Beginn: über Mitternacht bzw. ganzer Tag.
public func window(_ plan: Plan, _ day: DayTimes) -> Window? {
  switch plan.mode {
  case .untilEvening: return Window(from: toMinutes(day.start), to: toMinutes(day.end))
  case .fromEvening: return Window(from: toMinutes(day.end), to: toMinutes(day.start))
  case .times:
    guard let f = plan.from, let t = plan.to else { return nil }
    return Window(from: toMinutes(f), to: toMinutes(t))
  case .always, .limit: return nil
  }
}

/// Länge in Minuten (ganzer Tag: 1440)
public func length(_ w: Window) -> Int {
  let d = (w.to - w.from + 1440) % 1440
  return d == 0 ? 1440 : d
}

extension Calendar {
  /// Wochentag wie in JavaScript: 0 Sonntag bis 6 Samstag
  func jsWeekday(_ date: Date) -> Weekday { component(.weekday, from: date) - 1 }
  func minuteOfDay(_ date: Date) -> Int {
    let c = dateComponents([.hour, .minute], from: date)
    return (c.hour ?? 0) * 60 + (c.minute ?? 0)
  }
}

/// Läuft die Sperrzeit gerade? Bei `limit` weiß das nur der Zähler (`limitReached`).
public func isRunning(_ plan: Plan, now: Date, day: DayTimes, limitReached: Bool = false, calendar: Calendar = .current) -> Bool {
  if let r = plan.releasedUntil, now < r { return false }
  if plan.mode == .always { return plan.on || (plan.offFrom.map { now < $0 } ?? false) }
  if !plan.on { return false }
  let today = calendar.jsWeekday(now)
  if plan.mode == .limit { return limitReached && plan.days.contains(today) }
  guard let w = window(plan, day) else { return false }
  let minute = calendar.minuteOfDay(now)
  let yesterday = (today + 6) % 7
  let len = length(w)
  if plan.days.contains(today) && minute >= w.from && minute < w.from + len { return true }
  return plan.days.contains(yesterday) && w.from + len > 1440 && minute < w.from + len - 1440
}

/// Nächster Tag 0:00
public func nextMidnight(_ now: Date, calendar: Calendar = .current) -> Date {
  calendar.date(byAdding: .day, value: 1, to: calendar.startOfDay(for: now))!
}

/// Ende der laufenden Sperre. „Immer“ und Nutzungsdauer: bis 0:00, Zeiten: Ende des Fensters, in dem `now` liegt.
public func periodEnd(_ plan: Plan, now: Date, day: DayTimes, calendar: Calendar = .current) -> Date {
  guard let w = window(plan, day) else { return nextMidnight(now, calendar: calendar) }
  let minute = calendar.minuteOfDay(now)
  let end = w.from + length(w)
  let base = (minute < w.from && end > 1440 && minute < end - 1440) ? -1440 : 0
  return calendar.startOfDay(for: now).addingTimeInterval(TimeInterval((base + end) * 60))
}

/// Darf der Schalter auf „aus“? Nein, solange die Sperre läuft.
public func canSwitchOff(_ plan: Plan, now: Date, day: DayTimes, limitReached: Bool = false, calendar: Calendar = .current) -> Bool {
  !isRunning(plan, now: now, day: day, limitReached: limitReached, calendar: calendar)
}
