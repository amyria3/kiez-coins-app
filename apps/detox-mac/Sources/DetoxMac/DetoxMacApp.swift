import AppKit
import DetoxCore
import SwiftUI

/// KiezCoins Digital Detox am Mac (Maria, 2026-12-30: „kleine App oben in der Liste und wie normale App“):
/// Zeichen oben in der Leiste mit „bis 21:00“, dazu ein normales Fenster für die Sperrzeiten.
@main
struct DetoxMacApp: App {
  @StateObject private var store: Store
  @StateObject private var trust: Trust
  private let watcher: Watcher

  init() {
    Fonts.register()
    let s = Store()
    _store = StateObject(wrappedValue: s)
    _trust = StateObject(wrappedValue: Trust(store: s))
    watcher = Watcher(store: s)
  }

  var body: some Scene {
    WindowGroup("KiezCoins Digital Detox", id: "main") {
      PlansView().environmentObject(store).environmentObject(trust)
        .frame(minWidth: 480, minHeight: 560)
        .background(Palette.screen)
    }
    .windowResizability(.contentMinSize)

    MenuBarExtra {
      MenuContent().environmentObject(store)
    } label: {
      if let until = store.activeUntil {
        Text("Detox · bis \(timeFormat.string(from: until))")
      } else {
        Image(systemName: "moon.zzz")
      }
    }
  }
}

struct MenuContent: View {
  @EnvironmentObject var store: Store
  @Environment(\.openWindow) private var openWindow

  var body: some View {
    let active = store.config.plans.filter(store.blocking)
    if active.isEmpty {
      Text("Gerade ist nichts gesperrt")
    } else {
      ForEach(active) { p in Text("\(p.name): gesperrt bis \(timeFormat.string(from: store.end(p)))") }
    }
    Divider()
    Button("Sperrzeiten öffnen") {
      openWindow(id: "main")
      NSApp.activate(ignoringOtherApps: true)
    }
  }
}
