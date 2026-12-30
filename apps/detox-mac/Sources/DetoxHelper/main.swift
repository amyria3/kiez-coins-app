import DetoxCore
import Foundation

// Hilfsdienst (LaunchDaemon, läuft als root). Prüft jede Sekunde wie SelfControl:
// 1. Vorschläge der App aus dem Eingang übernehmen, nach den Regeln in `acceptChange` (laufende Sperre nur strenger).
// 2. Gesperrte Webseiten in /etc/hosts eintragen bzw. wieder austragen.
// Programme beendet die App selbst (sie läuft in der Sitzung der Person, ein root-Dienst sieht deren Fenster nicht).

/// Was die App in den Eingang legt
struct Proposal: Codable {
  enum Kind: String, Codable { case config, delay }
  var kind: Kind
  var config: Config?
  var planId: String?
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
    }
  }
  return c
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
var config = load()
let timer = DispatchSource.makeTimerSource(queue: .main)
timer.schedule(deadline: .now(), repeating: 1)
timer.setEventHandler {
  let now = Date()
  let next = readInbox(into: load(), now: now)
  if next != config || !fm.fileExists(atPath: Paths.config.path) { save(next) }
  config = next
  applyHosts(config.blockedSites(now: now))
}
timer.resume()
dispatchMain()
