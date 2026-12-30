import AppKit
import CoreImage.CIFilterBuiltins
import DetoxCore
import SwiftUI

/// Vertrauensperson und Freigaben am Mac, mit demselben Server wie am iPhone (apps/detox/app/vertrauen.tsx, freigaben.tsx).
/// Die Vertrauensperson kann am Mac und am iPhone freigeben (entschieden 2026-12-30, Bild `…mac-frage-3_freigeben.png`, A).
@MainActor
final class Trust: ObservableObject {
  @Published var hasTrusted = false
  @Published var requests: [[String: Any]] = []
  @Published var invite: String?
  @Published var message: String?
  /// Laufende Bitte im Notfall: Sperrzeit und Freigabe-ID beim Server
  @Published var asking: (planId: String, releaseId: String)?

  private var timer: Timer?
  private let store: Store

  init(store: Store) {
    self.store = store
    timer = Timer.scheduledTimer(withTimeInterval: 10, repeats: true) { [weak self] _ in
      Task { @MainActor in await self?.refresh() }
    }
    Task { await refresh() }
  }

  var identity: Server.Identity? { Server.loadIdentity() }

  func refresh() async {
    guard let id = identity else { return }
    let stand = await Server.call("stand", identity: id)
    hasTrusted = stand["vertrauensperson"] as? Bool ?? false
    let offen = await Server.call("offen", identity: id)
    requests = offen["bitten"] as? [[String: Any]] ?? []
    if let a = asking {
      let r = await Server.call("status", ["id": a.releaseId], identity: id)
      switch r["status"] as? String {
      case "frei":
        store.propose(release: a.releaseId, planId: a.planId)
        message = "Die Sperre ist bis zu ihrem Ende aufgehoben. Die nächste gilt wieder."
        asking = nil
      case "abgelehnt":
        message = "Deine Vertrauensperson hat abgelehnt. Die Sperre bleibt bis zu ihrem Ende."
        asking = nil
      default: break
      }
    }
  }

  func makeInvite() async {
    let r = await Server.call("einladen", ["name": ""], identity: identity)
    if let t = r["token"] as? String { invite = Server.inviteLink(t) } else { message = "Hat nicht geklappt. Prüfe die Verbindung." }
  }

  func accept(_ link: String) async {
    guard let t = Server.token(fromLink: link) else { message = "Das ist kein Einladungslink."; return }
    let r = await Server.call("annehmen", ["token": t], identity: identity)
    message = r["ok"] as? Bool == true ? "Du bist jetzt Vertrauensperson." : (r["error"] as? String == "abgelaufen" ? "Die Einladung ist abgelaufen." : "Hat nicht geklappt.")
    await refresh()
  }

  func answer(_ id: String, yes: Bool) async {
    _ = await Server.call("antworten", ["id": id, "ja": yes], identity: identity)
    await refresh()
  }

  /// Notfall: Bitte an die Vertrauensperson; ohne sie gibt es am Mac vorerst keinen Weg (Mail-Code folgt)
  func ask(plan: Plan) async {
    let r = await Server.call("bitten", ["plan": plan.name], identity: identity)
    if let id = r["id"] as? String {
      asking = (plan.id, id)
      message = "Deine Vertrauensperson ist gefragt. Bis dahin bleiben die Apps gesperrt."
    } else {
      message = hasTrusted ? "Hat nicht geklappt. Prüfe die Verbindung." : "Lade zuerst eine Vertrauensperson ein."
    }
  }
}

struct TrustSection: View {
  @EnvironmentObject var trust: Trust
  @State private var link = ""

  var body: some View {
    VStack(alignment: .leading, spacing: Space.s12) {
      Text("Vertrauensperson").kiez(TextStyles.settingsHeading)
      if trust.hasTrusted {
        Text("Deine Vertrauensperson ist verbunden. Im Notfall fragst Du sie um eine Freigabe.").kiez(TextStyles.body, color: Palette.textSecondary)
      } else if let invite = trust.invite {
        HStack(alignment: .top, spacing: Space.s16) {
          if let qr = qrImage(invite) { Image(nsImage: qr).interpolation(.none).resizable().frame(width: 120, height: 120) }
          VStack(alignment: .leading, spacing: Space.s8) {
            Text("Ist Deine Vertrauensperson bei Dir, scannt sie den QR-Code mit der Kamera ihres iPhones.").kiez(TextStyles.body)
            ShareLink(item: URL(string: invite)!) { Text("Einladung teilen") }.buttonStyle(KiezButtonStyle(primary: false))
          }
        }
      } else {
        Button("Vertrauensperson einladen") { Task { await trust.makeInvite() } }.buttonStyle(KiezButtonStyle(primary: false))
      }
      if !trust.requests.isEmpty {
        Text("Freigaben").kiez(TextStyles.settingsHeading).padding(.top, Space.s24)
        ForEach(trust.requests.indices, id: \.self) { i in
          let r = trust.requests[i]
          let id = r["id"] as? String ?? ""
          VStack(alignment: .leading, spacing: Space.s8) {
            Text("\((r["name"] as? String).flatMap { $0.isEmpty ? nil : $0 } ?? "Jemand") bittet um Freigabe für „\(r["plan"] as? String ?? "")“")
              .kiez(TextStyles.body)
            HStack(spacing: Space.s8) {
              Button("Freigeben") { Task { await trust.answer(id, yes: true) } }.buttonStyle(KiezButtonStyle())
              Button("Ablehnen") { Task { await trust.answer(id, yes: false) } }.buttonStyle(KiezButtonStyle(primary: false))
            }
          }
          .padding(.vertical, Space.s12)
          .overlay(alignment: .bottom) { Rectangle().fill(Palette.lineRow).frame(height: 1) }
        }
      }
      Text("Einladung annehmen").kiez(TextStyles.settingsHeading).padding(.top, Space.s24)
      HStack(spacing: Space.s8) {
        TextField("Einladungslink einfügen", text: $link).textFieldStyle(.plain).kiez(TextStyles.body)
          .padding(Space.s12)
          .background(RoundedRectangle(cornerRadius: Radius.sm).stroke(Palette.lineSection))
        Button("Annehmen") { Task { await trust.accept(link); link = "" } }.buttonStyle(KiezButtonStyle(primary: false))
          .disabled(Server.token(fromLink: link) == nil)
      }
      if let m = trust.message { Notice(text: m) }
    }
  }

  private func qrImage(_ text: String) -> NSImage? {
    let f = CIFilter.qrCodeGenerator()
    f.message = Data(text.utf8)
    guard let ci = f.outputImage?.transformed(by: CGAffineTransform(scaleX: 6, y: 6)),
          let cg = CIContext().createCGImage(ci, from: ci.extent) else { return nil }
    return NSImage(cgImage: cg, size: NSSize(width: ci.extent.width, height: ci.extent.height))
  }
}
