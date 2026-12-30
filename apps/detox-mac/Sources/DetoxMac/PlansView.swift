import AppKit
import DetoxCore
import SwiftUI

/// „Deine Sperrzeiten“ wie am iPhone (apps/detox/app/index.tsx): Liste mit Schalter, darunter „Neue Sperrzeit“.
/// Aufbau nach der Vorlage „Einstellungen“ am Desktop (420 breit, Linien statt Kästen, UX_UI_Regeln „Raster“).
struct PlansView: View {
  @EnvironmentObject var store: Store
  @EnvironmentObject var trust: Trust
  @State private var editing: Plan?

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 0) {
        Text("Deine Sperrzeiten").kiez(TextStyles.headline).padding(.bottom, Space.s24)
        if !store.helperRunning {
          Notice(text: "Der Hilfsdienst fehlt. Ohne ihn sperrt der Mac nichts. Installiere KiezCoins Digital Detox mit dem Installationspaket von kiezcoins.de.")
            .padding(.bottom, Space.s24)
        }
        if store.config.plans.isEmpty {
          Text("Noch keine Sperrzeit. Mit „Neue Sperrzeit“ legst Du die erste an.").kiez(TextStyles.body, color: Palette.textSecondary)
        }
        ForEach(store.config.plans) { plan in
          PlanRow(plan: plan) { editing = plan }
          Rectangle().fill(Palette.lineRow).frame(height: 1)
        }
        Button("Neue Sperrzeit") { editing = Plan(id: UUID().uuidString) }
          .buttonStyle(KiezButtonStyle())
          .padding(.top, Space.s32)
        TrustSection().padding(.top, Space.s48)
      }
      .frame(width: 420, alignment: .leading)
      .padding(.vertical, Space.s48)
      .frame(maxWidth: .infinity)
    }
    .sheet(item: $editing) { plan in
      PlanForm(plan: plan, locked: store.running(plan)) { editing = nil }.environmentObject(store).environmentObject(trust)
    }
  }
}

struct PlanRow: View {
  @EnvironmentObject var store: Store
  let plan: Plan
  let open: () -> Void

  var body: some View {
    HStack(alignment: .center, spacing: Space.s16) {
      Button(action: open) {
        VStack(alignment: .leading, spacing: Space.s4) {
          Text(plan.name).kiez(TextStyles.bodyLarge)
          Text(store.blocking(plan) ? "gesperrt bis \(timeFormat.string(from: store.end(plan)))" : describe(plan))
            .kiez(TextStyles.body, color: store.blocking(plan) ? Palette.signal : Palette.textSecondary)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .contentShape(Rectangle())
      }
      .buttonStyle(.plain)
      Toggle("", isOn: Binding(get: { plan.on }, set: { on in
        var p = plan
        p.on = on
        store.save(p)
      }))
      .toggleStyle(.switch)
      .tint(Palette.accent)
      .labelsHidden()
      // Laufende Sperre lässt sich nicht ausschalten (Maria, 2026-12-29); „immer“ wirkt ab 0:00
      .disabled(plan.on && store.running(plan) && plan.mode != .always)
    }
    .padding(.vertical, Space.s16)
  }
}

/// Hinweis wie `Notice` in packages/ui: Fläche, Text, keine Linie
struct Notice: View {
  let text: String
  var body: some View {
    Text(text).kiez(TextStyles.body)
      .padding(Space.s16)
      .frame(maxWidth: .infinity, alignment: .leading)
      .background(RoundedRectangle(cornerRadius: Radius.lg).fill(Palette.surface))
  }
}
