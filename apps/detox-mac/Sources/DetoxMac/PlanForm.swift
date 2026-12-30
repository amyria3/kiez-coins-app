import AppKit
import DetoxCore
import SwiftUI
import UniformTypeIdentifiers

/// „Neue Sperrzeit“ wie am iPhone (apps/detox/app/sperrzeit.tsx): Name, Wann sperren?, Tage, Apps, Webseiten, Aufschub.
/// Läuft die Sperrzeit gerade, geht nur Strenger (der Hilfsdienst prüft das ohnehin).
struct PlanForm: View {
  @EnvironmentObject var store: Store
  @EnvironmentObject var trust: Trust
  @State var plan: Plan
  let locked: Bool
  let done: () -> Void
  @State private var site = ""

  /// Am Mac zählt noch keine Nutzungsdauer, darum ohne „nach Nutzungsdauer“
  private let modes: [(LockMode, String)] = [
    (.untilEvening, "Tagesbeginn bis Feierabend"), (.fromEvening, "Feierabend bis Tagesbeginn"),
    (.times, "zu festen Zeiten"), (.always, "immer"),
  ]

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: Space.s40) {
        Text(store.config.plans.contains { $0.id == plan.id } ? "Sperrzeit" : "Neue Sperrzeit").kiez(TextStyles.headline)
        if locked {
          Notice(text: "Diese Sperrzeit läuft gerade. Ändern und Löschen gehen nach dem Ende.")
          // Im absoluten Notfall (Maria, 2026-12-29): Freigabe durch die Vertrauensperson, bis zum Ende dieser Sperre
          Button("Notfall") { Task { await trust.ask(plan: plan) } }
            .buttonStyle(KiezButtonStyle(primary: false))
            .disabled(trust.asking != nil)
          if let m = trust.message { Notice(text: m) }
        }
        group("Ich will …") {
          TextField("zum Beispiel: weniger Instagram", text: $plan.name)
            .textFieldStyle(.plain).kiez(TextStyles.bodyLarge)
            .padding(Space.s12)
            .background(RoundedRectangle(cornerRadius: Radius.sm).stroke(Palette.lineSection))
        }
        group("Wann sperren?") {
          FlowChips(items: modes.map(\.1), selected: modes.firstIndex { $0.0 == plan.mode }) { plan.mode = modes[$0].0 }
          if plan.mode == .times {
            HStack(spacing: Space.s12) {
              timeField("Von", text: Binding(get: { plan.from ?? "22:00" }, set: { plan.from = $0 }))
              timeField("Bis", text: Binding(get: { plan.to ?? "07:00" }, set: { plan.to = $0 }))
            }
          }
          if plan.mode == .untilEvening || plan.mode == .fromEvening {
            Text("Tagesbeginn \(store.config.day.start), Feierabend \(store.config.day.end), aus „Dein Tag“ im Kalender")
              .kiez(TextStyles.body, color: Palette.textSecondary)
          }
        }
        if plan.mode != .always {
          group("An welchen Tagen?") {
            FlowChips(items: allDays.map { dayNames[$0]! }, multi: Set(plan.days.compactMap { allDays.firstIndex(of: $0) })) { i in
              let d = allDays[i]
              if plan.days.contains(d) { plan.days.removeAll { $0 == d } } else { plan.days.append(d) }
            }
          }
        }
        group("Welche Apps?") {
          ForEach(plan.apps, id: \.self) { id in
            row(appName(id)) { plan.apps.removeAll { $0 == id } }
          }
          Button("Apps wählen", action: pickApps).buttonStyle(KiezButtonStyle(primary: false))
        }
        group("Welche Webseiten?") {
          ForEach(plan.sites, id: \.self) { s in
            row(s) { plan.sites.removeAll { $0 == s } }
          }
          HStack(spacing: Space.s8) {
            TextField("zum Beispiel: instagram.com", text: $site, onCommit: addSite)
              .textFieldStyle(.plain).kiez(TextStyles.body)
              .padding(Space.s12)
              .background(RoundedRectangle(cornerRadius: Radius.sm).stroke(Palette.lineSection))
            Button("Dazu", action: addSite).buttonStyle(KiezButtonStyle(primary: false)).disabled(normalizeSite(site) == nil)
          }
        }
        group("Aufschub") {
          FlowChips(items: ["ohne", "1 Minute", "5 Minuten"], selected: [0, 1, 5].firstIndex(of: plan.delayMinutes)) { plan.delayMinutes = [0, 1, 5][$0] }
          Text("Einmal je Sperrzeit, nach der Uhr.").kiez(TextStyles.body, color: Palette.textSecondary)
        }
        if let p = problem(plan, day: store.config.day) {
          Text(p).kiez(TextStyles.body, color: Palette.signal)
        }
        HStack(spacing: Space.s12) {
          Button("Speichern") {
            store.save(plan)
            done()
          }
          .buttonStyle(KiezButtonStyle())
          .disabled(problem(plan, day: store.config.day) != nil)
          Button("Abbrechen", action: done).buttonStyle(KiezButtonStyle(primary: false))
          Spacer()
          if store.config.plans.contains(where: { $0.id == plan.id }) && !locked {
            Button("Löschen") {
              store.remove(plan)
              done()
            }
            .buttonStyle(.plain).kiez(TextStyles.body, color: Palette.signal)
          }
        }
      }
      .padding(Space.s48)
      .frame(width: 520, alignment: .leading)
    }
    .frame(minHeight: 640)
    .background(Palette.screen)
  }

  private func group<C: View>(_ heading: String, @ViewBuilder content: () -> C) -> some View {
    VStack(alignment: .leading, spacing: Space.s12) {
      Text(heading).kiez(TextStyles.settingsHeading)
      content()
    }
  }

  private func row(_ title: String, remove: @escaping () -> Void) -> some View {
    HStack {
      Text(title).kiez(TextStyles.body)
      Spacer()
      if !locked {
        Button(action: remove) { Image(systemName: "xmark").foregroundStyle(Palette.textSecondary) }.buttonStyle(.plain)
      }
    }
    .padding(.vertical, Space.s8)
    .overlay(alignment: .bottom) { Rectangle().fill(Palette.lineRow).frame(height: 1) }
  }

  private func timeField(_ label: String, text: Binding<String>) -> some View {
    VStack(alignment: .leading, spacing: Space.s4) {
      Text(label).kiez(TextStyles.body, color: Palette.textSecondary)
      TextField("22:00", text: text).textFieldStyle(.plain).kiez(TextStyles.bodyLarge)
        .padding(Space.s12)
        .frame(width: 100)
        .background(RoundedRectangle(cornerRadius: Radius.sm).stroke(Palette.lineSection))
    }
  }

  private func addSite() {
    guard let s = normalizeSite(site), !plan.sites.contains(s) else { return }
    plan.sites.append(s)
    site = ""
  }

  /// Programme aus /Programme wählen, gespeichert wird die Bundle-ID
  private func pickApps() {
    let panel = NSOpenPanel()
    panel.allowsMultipleSelection = true
    panel.canChooseDirectories = false
    panel.allowedContentTypes = [.application]
    panel.directoryURL = URL(fileURLWithPath: "/Applications")
    guard panel.runModal() == .OK else { return }
    for url in panel.urls {
      if let id = Bundle(url: url)?.bundleIdentifier, !plan.apps.contains(id) { plan.apps.append(id) }
    }
  }

  private func appName(_ id: String) -> String {
    guard let url = NSWorkspace.shared.urlForApplication(withBundleIdentifier: id) else { return id }
    return FileManager.default.displayName(atPath: url.path).replacingOccurrences(of: ".app", with: "")
  }
}

/// Chips wie `Chips` in packages/ui: Umriss, gewählt mit Markerfläche; einer oder mehrere
struct FlowChips: View {
  let items: [String]
  var selected: Int? = nil
  var multi: Set<Int>? = nil
  let tap: (Int) -> Void

  var body: some View {
    FlowLayout(spacing: Space.s8) {
      ForEach(items.indices, id: \.self) { i in
        let on = multi?.contains(i) ?? (selected == i)
        Button { tap(i) } label: {
          Text(items[i]).kiez(TextStyles.body)
            .padding(.horizontal, Space.s16)
            .frame(minHeight: 36)
            .background(Capsule().fill(on ? Palette.marker : Color.clear))
            .overlay(Capsule().stroke(on ? Color.clear : Palette.lineSection, lineWidth: 1))
            .contentShape(Capsule())
        }
        .buttonStyle(.plain)
      }
    }
  }
}

/// Zeile mit Umbruch (Flex-Muster „flex-row wrap“)
struct FlowLayout: Layout {
  var spacing: CGFloat

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    arrange(proposal.width ?? .infinity, subviews).size
  }

  func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
    for (i, p) in arrange(bounds.width, subviews).points.enumerated() {
      subviews[i].place(at: CGPoint(x: bounds.minX + p.x, y: bounds.minY + p.y), proposal: .unspecified)
    }
  }

  private func arrange(_ width: CGFloat, _ subviews: Subviews) -> (points: [CGPoint], size: CGSize) {
    var points: [CGPoint] = []
    var x: CGFloat = 0, y: CGFloat = 0, line: CGFloat = 0, maxX: CGFloat = 0
    for s in subviews {
      let size = s.sizeThatFits(.unspecified)
      if x > 0 && x + size.width > width {
        x = 0
        y += line + spacing
        line = 0
      }
      points.append(CGPoint(x: x, y: y))
      x += size.width + spacing
      line = max(line, size.height)
      maxX = max(maxX, x - spacing)
    }
    return (points, CGSize(width: maxX, height: y + line))
  }
}
