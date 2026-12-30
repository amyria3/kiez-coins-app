import DetoxCore
import Foundation
import SwiftUI

/// Liest, was der Hilfsdienst hält, und legt Änderungen in seinen Eingang. Die App selbst darf nichts lockern:
/// Ob eine Änderung gilt, entscheidet der Hilfsdienst (`acceptChange`).
@MainActor
final class Store: ObservableObject {
  @Published private(set) var config = Config.empty
  /// Läuft der Hilfsdienst? Ohne ihn sperrt der Mac nichts.
  @Published private(set) var helperRunning = false
  @Published var now = Date()

  private var timer: Timer?

  init() {
    reload()
    timer = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in
      Task { @MainActor in self?.reload() }
    }
  }

  func reload() {
    now = Date()
    let attrs = try? FileManager.default.attributesOfItem(atPath: Paths.config.path)
    // Der Hilfsdienst schreibt jede Sekunde nur bei Änderungen; die Datei zeigt aber, dass er eingerichtet ist
    helperRunning = attrs != nil && FileManager.default.fileExists(atPath: Paths.inbox.path)
    guard let data = try? Data(contentsOf: Paths.config),
          let c = try? Coding.decoder.decode(Config.self, from: data), c != config else { return }
    config = c
  }

  /// Sperrzeit anlegen oder ändern
  func save(_ plan: Plan) {
    var next = config
    if let i = next.plans.firstIndex(where: { $0.id == plan.id }) { next.plans[i] = plan } else { next.plans.append(plan) }
    propose(next)
  }

  func remove(_ plan: Plan) {
    var next = config
    next.plans.removeAll { $0.id == plan.id }
    propose(next)
  }

  /// Freigabe vom Server melden; der Hilfsdienst fragt selbst beim Server nach, bevor er sie einträgt
  func propose(release releaseId: String, planId: String) {
    write(["kind": "release", "planId": planId, "releaseId": releaseId])
  }

  func requestDelay(_ planId: String) {
    write(["kind": "delay", "planId": planId])
  }

  func blocking(_ plan: Plan) -> Bool { config.isBlocking(plan, now: now) }
  func running(_ plan: Plan) -> Bool { isRunning(plan, now: now, day: config.day) }
  func end(_ plan: Plan) -> Date { periodEnd(plan, now: now, day: config.day) }

  /// Plan, der gerade sperrt und am spätesten endet (für die Leiste oben)
  var activeUntil: Date? {
    config.plans.filter(blocking).map(end).max()
  }

  private func propose(_ next: Config) {
    guard let data = try? Coding.encoder.encode(next),
          let json = try? JSONSerialization.jsonObject(with: data) else { return }
    write(["kind": "config", "config": json])
  }

  private func write(_ object: [String: Any]) {
    guard let data = try? JSONSerialization.data(withJSONObject: object) else { return }
    let name = "\(Int(Date().timeIntervalSince1970 * 1000))-\(UUID().uuidString).json"
    try? data.write(to: Paths.inbox.appendingPathComponent(name), options: .atomic)
  }
}

let timeFormat: DateFormatter = {
  let f = DateFormatter()
  f.locale = Locale(identifier: "de_DE")
  f.dateFormat = "H:mm"
  return f
}()
