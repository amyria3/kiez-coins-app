import Foundation

/// Texte wie am iPhone (apps/detox/lib/plans.ts, `describe`), gleicher Wortlaut.
public let dayNames: [Weekday: String] = [1: "Mo", 2: "Di", 3: "Mi", 4: "Do", 5: "Fr", 6: "Sa", 0: "So"]

/// „täglich“, „Mo–Fr“, „Sa, So“ oder „Mo, Mi, Fr“
public func describeDays(_ days: [Weekday]) -> String {
  let order = allDays.filter { days.contains($0) }
  if order.count == 7 { return "täglich" }
  if order.isEmpty { return "" }
  let idx = order.compactMap { allDays.firstIndex(of: $0) }
  let contiguous = idx.enumerated().allSatisfy { $0.offset == 0 || $0.element == idx[$0.offset - 1] + 1 }
  if contiguous && order.count >= 3 { return "\(dayNames[order.first!]!)–\(dayNames[order.last!]!)" }
  return order.map { dayNames[$0]! }.joined(separator: ", ")
}

/// Unterzeile in „Deine Sperrzeiten“: „Mo–Fr, Tagesbeginn bis Feierabend · 3 Apps · 2 Webseiten“
public func describe(_ plan: Plan) -> String {
  let days = describeDays(plan.days)
  let when: String
  switch plan.mode {
  case .untilEvening: when = "\(days), Tagesbeginn bis Feierabend"
  case .fromEvening: when = "\(days), Feierabend bis Tagesbeginn"
  case .times:
    let whole = plan.from == plan.to
    when = "\(days), " + (whole ? "ganzer Tag" : "\(fromMinutes(toMinutes(plan.from ?? "0:00"))) bis \(fromMinutes(toMinutes(plan.to ?? "0:00")))")
  case .always: when = plan.on ? "immer" : "aus ab 0:00"
  case .limit: when = "\(days), höchstens \(plan.limitMinutes ?? 30) Minuten am Tag"
  }
  var parts = [when, plan.apps.count == 1 ? "1 App" : "\(plan.apps.count) Apps"]
  if !plan.sites.isEmpty { parts.append(plan.sites.count == 1 ? "1 Webseite" : "\(plan.sites.count) Webseiten") }
  return parts.joined(separator: " · ")
}

/// Was vor dem Speichern noch fehlt, oder nil
public func problem(_ plan: Plan, day: DayTimes) -> String? {
  if plan.name.trimmingCharacters(in: .whitespaces).isEmpty { return "Gib der Sperrzeit einen Namen." }
  if plan.apps.isEmpty && plan.sites.isEmpty { return "Wähle mindestens eine App oder Webseite." }
  if plan.mode != .always && plan.days.isEmpty { return "Wähle mindestens einen Tag." }
  if let w = window(plan, day), length(w) < minMinutes { return "Eine Sperrzeit dauert mindestens \(minMinutes) Minuten." }
  return nil
}

