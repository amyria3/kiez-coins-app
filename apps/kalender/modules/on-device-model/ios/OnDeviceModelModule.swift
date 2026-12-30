import ExpoModulesCore
#if canImport(FoundationModels)
import FoundationModels
#endif

/// Apples Sprachmodell auf dem iPhone (Foundation Models, ab iOS 26, nur mit Apple Intelligence). Deutet im Kalender
/// gesprochene Sätze, die die festen Sätze nicht verstehen (Maria Arkadieff, 2026-12-29).
///
/// Nur `SystemLanguageModel.default`: Es läuft ganz auf dem Gerät, auch ohne Netz. Keine Server-Modelle und kein
/// Private Cloud Compute (dafür gäbe es die eigene Klasse `PrivateCloudComputeLanguageModel` mit Apples Freigabe, die wir nicht
/// haben und nicht nutzen), sonst stimmt der Satz beim Einschalten („nicht weitergesendet“) nicht mehr. Das Ergebnis ist
/// ein Vorschlag: Die App prüft es mit denselben Regeln wie die festen Sätze (lib/speechIntent.ts, `checkGuess`).
public class OnDeviceModelModule: Module {
  public func definition() -> ModuleDefinition {
    Name("OnDeviceModel")

    AsyncFunction("isAvailable") { () -> Bool in
      #if canImport(FoundationModels)
      if #available(iOS 26.0, *) {
        let model = SystemLanguageModel.default
        guard case .available = model.availability else { return false }
        return model.supportsLocale(Locale.current)
      }
      #endif
      return false
    }

    AsyncFunction("interpret") { (instructions: String, prompt: String) async throws -> [String: Any]? in
      #if canImport(FoundationModels)
      if #available(iOS 26.0, *) {
        let model = SystemLanguageModel.default
        guard case .available = model.availability else { return nil }
        let session = LanguageModelSession(model: model, instructions: instructions)
        let answer = try await session.respond(to: prompt, generating: SpokenChange.self, options: GenerationOptions(temperature: 0))
        let change = answer.content
        return ["kind": change.kind, "entry": change.entry, "title": change.title, "onDate": change.onDate, "atTime": change.atTime]
      }
      #endif
      return nil
    }

    // Termine aus einer weitergeleiteten Nachricht (2026-12-29, „mit einem lokalen Sprachmodell“). Die Antwort prüft
    // die App mit denselben Regeln wie ihre feste Deutung (packages/daten/data/messageEvents.ts, `checkFound`).
    AsyncFunction("readMessage") { (instructions: String, prompt: String) async throws -> [[String: Any]]? in
      #if canImport(FoundationModels)
      if #available(iOS 26.0, *) {
        let model = SystemLanguageModel.default
        guard case .available = model.availability else { return nil }
        let session = LanguageModelSession(model: model, instructions: instructions)
        let answer = try await session.respond(to: prompt, generating: MessageEvents.self, options: GenerationOptions(temperature: 0))
        return answer.content.events.map { e in
          ["title": e.title, "onDate": e.onDate, "atTime": e.atTime, "untilTime": e.untilTime, "place": e.place, "link": e.link]
        }
      }
      #endif
      return nil
    }
  }
}

#if canImport(FoundationModels)
/// Termine einer Nachricht, das Modell füllt nur diese Felder
@available(iOS 26.0, *)
@Generable
struct MessageEvents {
  @Guide(description: "Alle Termine der Nachricht, leer wenn keiner sicher genannt ist")
  var events: [MessageEvent]
}

@available(iOS 26.0, *)
@Generable
struct MessageEvent {
  @Guide(description: "Was stattfindet, kurz, ohne Tag und Uhrzeit")
  var title: String
  @Guide(description: "Tag als JJJJ-MM-TT")
  var onDate: String
  @Guide(description: "Beginn als HH:MM im 24-Stunden-Format, leer wenn nicht genannt")
  var atTime: String
  @Guide(description: "Ende als HH:MM im 24-Stunden-Format, leer wenn nicht genannt")
  var untilTime: String
  @Guide(description: "Ort oder Adresse, leer wenn nicht genannt")
  var place: String
  @Guide(description: "Adresse einer Webseite aus der Nachricht, leer wenn keine")
  var link: String
}

/// Feste Antwortform, das Modell füllt nur diese Felder
@available(iOS 26.0, *)
@Generable
struct SpokenChange {
  @Guide(description: "Art der Änderung", .anyOf(["move", "create", "cancel", "done", "unclear"]))
  var kind: String
  @Guide(description: "Nummer des gemeinten Eintrags aus der Liste, -1 bei create oder unclear")
  var entry: Int
  @Guide(description: "Titel eines neuen Termins, sonst leer")
  var title: String
  @Guide(description: "Neuer Tag als JJJJ-MM-TT, leer wenn der Satz keinen nennt")
  var onDate: String
  @Guide(description: "Neue Uhrzeit als HH:MM im 24-Stunden-Format, leer wenn der Satz keine nennt")
  var atTime: String
}
#endif
