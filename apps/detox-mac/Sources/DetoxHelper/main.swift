import DetoxCore
import Foundation

// Hilfsdienst (LaunchDaemon, läuft als root). Prüft jede Sekunde wie SelfControl:
// 1. Vorschläge der App aus dem Eingang übernehmen, nach den Regeln in `acceptChange` (laufende Sperre nur strenger).
// 2. Gesperrte Webseiten in /etc/hosts eintragen bzw. wieder austragen.
// Programme beendet die App selbst (sie läuft in der Sitzung der Person, ein root-Dienst sieht deren Fenster nicht).

/// Was die App in den Eingang legt
struct Proposal: Codable {
  enum Kind: String, Codable { case config, delay, release }
  var kind: Kind
  var config: Config?
  var planId: String?
  var releaseId: String?
}

let fm = FileManager.default

func load() -> Config {
  guard let data = try? Data(contentsOf: Paths.config) else { return .empty }
  return (try? Coding.decoder.decode(Config.self, from: data)) ?? .empty
}

func save(_ c: Config) {
  guard let data = try? Coding.encoder.encode(c) else { return }
  try? data.write(to: Paths.config, options: .atomic)
  // Lesbar für alle, schreibbar nur für root
  try? fm.setAttributes([.posixPermissions: 0o644], ofItemAtPath: Paths.config.path)
}

func prepare() {
  try? fm.createDirectory(at: Paths.inbox, withIntermediateDirectories: true)
  try? fm.setAttributes([.posixPermissions: 0o755], ofItemAtPath: Paths.support.path)
  // Jede:r darf hineinlegen, nur root löscht fremde Dateien (Sticky-Bit wie /tmp)
  try? fm.setAttributes([.posixPermissions: 0o1733], ofItemAtPath: Paths.inbox.path)
}

func readInbox(into config: Config, now: Date) -> Config {
  var c = config
  let files = (try? fm.contentsOfDirectory(at: Paths.inbox, includingPropertiesForKeys: [.creationDateKey])) ?? []
  for url in files.sorted(by: { $0.lastPathComponent < $1.lastPathComponent }) {
    defer { try? fm.removeItem(at: url) }
    guard let data = try? Data(contentsOf: url), data.count < 1_000_000,
          let p = try? Coding.decoder.decode(Proposal.self, from: data) else { continue }
    switch p.kind {
    case .config:
      if let proposed = p.config { c = acceptChange(current: c, proposed: proposed, now: now) }
    case .delay:
      if let id = p.planId, let next = grantDelay(c, planId: id, now: now) { c = next }
    case .release:
      if let id = p.planId, let rid = p.releaseId { verifyRelease(planId: id, releaseId: rid) }
    }
  }
  return c
}

/// Freigaben, die der Server bestätigt hat; beim nächsten Takt eingetragen
var confirmed: [(planId: String, releaseId: String)] = []

/// Fragt den Server, ob die Vertrauensperson (oder der Mail-Code) freigegeben hat
func verifyRelease(planId: String, releaseId: String) {
  Task {
    let r = await Server.call("status", ["id": releaseId], identity: Server.loadIdentity())
    guard r["status"] as? String == "frei" else { return }
    DispatchQueue.main.async { confirmed.append((planId, releaseId)) }
  }
}

/// Eigene Kennung beim Server, einmal; lesbar für die App (das Geheimnis allein gibt nichts frei)
func ensureIdentity() {
  guard Server.loadIdentity() == nil else { return }
  Task {
    let r = await Server.call("anmelden", identity: nil)
    guard let g = r["geraet"] as? String, let s = r["geheimnis"] as? String,
          let data = try? JSONEncoder().encode(Server.Identity(geraet: g, geheimnis: s)) else { return }
    try? data.write(to: Server.identityFile, options: .atomic)
    try? fm.setAttributes([.posixPermissions: 0o644], ofItemAtPath: Server.identityFile.path)
  }
}

var lastSites: [String]? = nil

/// Jede Sekunde: wer den Abschnitt von Hand entfernt, bekommt ihn sofort zurück
func applyHosts(_ sites: [String]) {
  let current = (try? String(contentsOf: Paths.hosts, encoding: .utf8)) ?? "127.0.0.1\tlocalhost\n"
  let next = Hosts.apply(current, sites: sites)
  let changed = next != current
  if changed { try? next.write(to: Paths.hosts, atomically: true, encoding: .utf8) }
  guard changed || sites != lastSites else { return }
  lastSites = sites
  // Zwischengespeicherte Adressen verwerfen, sonst bleibt eine offene Seite erreichbar
  for (tool, args) in [("/usr/bin/dscacheutil", ["-flushcache"]), ("/usr/bin/killall", ["-HUP", "mDNSResponder"])] {
    let p = Process()
    p.executableURL = URL(fileURLWithPath: tool)
    p.arguments = args
    try? p.run()
    p.waitUntilExit()
  }
}

prepare()
ensureIdentity()
var config = load()
let timer = DispatchSource.makeTimerSource(queue: .main)
timer.schedule(deadline: .now(), repeating: 1)
timer.setEventHandler {
  let now = Date()
  var next = readInbox(into: load(), now: now)
  for r in confirmed {
    if let n = applyRelease(next, planId: r.planId, releaseId: r.releaseId, serverStatus: "frei", now: now) { next = n }
  }
  confirmed.removeAll()
  if Server.loadIdentity() == nil && Int(now.timeIntervalSince1970) % 60 == 0 { ensureIdentity() }
  if next != config || !fm.fileExists(atPath: Paths.config.path) { save(next) }
  config = next
  applyHosts(config.blockedSites(now: now))
}
timer.resume()
dispatchMain()
