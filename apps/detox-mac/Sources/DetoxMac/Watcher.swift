import AppKit
import DetoxCore
import SwiftUI

/// Beendet gesperrte Programme und zeigt dann das Fenster mit „Schließen“ und „Noch N Minuten“
/// (entschieden 2026-12-30, Bild `2026-12-30_mac-frage-1_sperrflaeche.png`, A). Prüft jede Sekunde und bei jedem Start.
@MainActor
final class Watcher {
  private let store: Store
  private var panel: NSPanel?
  private var timer: Timer?

  init(store: Store) {
    self.store = store
    NSWorkspace.shared.notificationCenter.addObserver(forName: NSWorkspace.didLaunchApplicationNotification, object: nil, queue: .main) { [weak self] _ in
      Task { @MainActor in self?.check() }
    }
    timer = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in
      Task { @MainActor in self?.check() }
    }
  }

  func check() {
    let now = Date()
    let blocked = store.config.blockedApps(now: now)
    guard !blocked.isEmpty else { return }
    for app in NSWorkspace.shared.runningApplications {
      guard let id = app.bundleIdentifier, blocked.contains(id), id != Bundle.main.bundleIdentifier else { continue }
      let name = app.localizedName ?? id
      app.forceTerminate()
      if let plan = store.config.plans.first(where: { $0.apps.contains(id) && store.blocking($0) }) {
        show(plan: plan, appName: name)
      }
    }
  }

  private func show(plan: Plan, appName: String) {
    let canDelay = grantDelay(store.config, planId: plan.id, now: Date()) != nil
    let view = LockView(
      plan: plan, appName: appName, until: timeFormat.string(from: store.end(plan)), canDelay: canDelay,
      close: { [weak self] in self?.panel?.close() },
      delay: { [weak self] in
        self?.store.requestDelay(plan.id)
        self?.panel?.close()
      })
    if panel == nil {
      let p = NSPanel(contentRect: .zero, styleMask: [.titled, .closable, .fullSizeContentView], backing: .buffered, defer: false)
      p.titleVisibility = .hidden
      p.titlebarAppearsTransparent = true
      p.level = .floating
      p.isReleasedWhenClosed = false
      panel = p
    }
    panel?.contentView = NSHostingView(rootView: view)
    panel?.setContentSize(NSHostingView(rootView: view).fittingSize)
    panel?.center()
    NSApp.activate(ignoringOtherApps: true)
    panel?.makeKeyAndOrderFront(nil)
  }
}

/// Inhalt wie Apples Sperrfläche am iPhone (ShieldConfiguration in apps/detox): Überschrift, ein Satz, zwei Knöpfe
struct LockView: View {
  let plan: Plan
  let appName: String
  let until: String
  let canDelay: Bool
  let close: () -> Void
  let delay: () -> Void

  var body: some View {
    VStack(alignment: .leading, spacing: Space.s16) {
      Text("Die Sperre läuft gerade").kiez(TextStyles.headline)
      Text("\(appName) ist gesperrt bis \(until). „\(plan.name)“").kiez(TextStyles.body, color: Palette.textSecondary)
      VStack(spacing: Space.s8) {
        Button("Schließen", action: close).buttonStyle(KiezButtonStyle(fill: true))
        if canDelay {
          Button("Noch \(plan.delayMinutes) Minuten", action: delay).buttonStyle(KiezButtonStyle(primary: false, fill: true))
        }
      }
      .padding(.top, Space.s8)
    }
    .padding(Space.s32)
    .frame(width: 360, alignment: .leading)
    .background(Palette.screen)
  }
}
