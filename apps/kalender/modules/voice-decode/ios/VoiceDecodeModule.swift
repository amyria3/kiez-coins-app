import AVFoundation
import ExpoModulesCore
import Speech

/// Wandelt Sprachnachrichten auf dem iPhone in Ton für die Spracherkennung um: 16 kHz, mono, 16 Bit
/// (Maria Arkadieff, 2026-12-30: Sprachnachrichten aus Messengern in Termine, auf dem Gerät).
///
/// iOS liest Ogg nicht verlässlich, kennt aber den Opus-Codec. Darum zerlegt die App die Datei selbst in Pakete
/// (lib/voiceMessage.ts) und gibt sie hier einzeln an AVAudioConverter. Andere Formate (m4a, mp3, wav, caf) liest
/// AVAudioFile direkt. Alles bleibt auf dem Gerät; zurück geht der Ton als Base64.
public class VoiceDecodeModule: Module {
  public func definition() -> ModuleDefinition {
    Name("VoiceDecode")

    // Bisher aufgeschriebener Text von Apples Spracherkennung, damit er Stück für Stück erscheint
    // und Anteil der Sprachdateien von Apple, die beim ersten Mal laden (0…1)
    Events("onAppleText", "onAppleLoad")

    AsyncFunction("appleSpeechAvailable") { () async -> Bool in
      if #available(iOS 26.0, *) {
        // supportedLocales ist async und darf nicht rechts von || stehen (Xcode: autoclosure ohne Concurrency)
        let locales = await DictationTranscriber.supportedLocales
        return SpeechTranscriber.isAvailable || !locales.isEmpty
      }
      return false
    }

    // `nil`: Apple kann die Sprache nicht, die Dateien laden nicht oder die Erkennung scheitert. Dann schreibt die App
    // mit ihrem eigenen Sprachmodell auf (components/VoiceReader.tsx).
    AsyncFunction("transcribeApple") { (pcm: String, language: String) async -> String? in
      guard #available(iOS 26.0, *), let data = Data(base64Encoded: pcm) else { return nil }
      return try? await appleTranscribe(
        pcm16: data,
        language: language,
        onPart: { [weak self] text in self?.sendEvent("onAppleText", ["text": text]) },
        onLoad: { [weak self] share in self?.sendEvent("onAppleLoad", ["share": share]) }
      )
    }

    AsyncFunction("decodeOpus") { (packets: [String], channels: Int, preSkip: Int) throws -> String in
      let pcm = try decodeOpus(packets: packets.compactMap { Data(base64Encoded: $0) }, channels: max(1, channels), preSkip: preSkip)
      return pcm.base64EncodedString()
    }

    AsyncFunction("decodeFile") { (path: String) throws -> String in
      let url = path.hasPrefix("file://") ? URL(string: path)! : URL(fileURLWithPath: path)
      return try decodeFile(url: url).base64EncodedString()
    }
  }
}

enum VoiceDecodeError: Error {
  case format
  case convert(String)
}

/// Ziel für Whisper: 16 kHz, mono, Int16
private let target = AVAudioFormat(commonFormat: .pcmFormatInt16, sampleRate: 16000, channels: 1, interleaved: true)!

/// Ton beliebigen PCM-Formats nach 16 kHz mono Int16, in einem Durchgang
private func resample(_ input: AVAudioPCMBuffer) throws -> Data {
  guard let converter = AVAudioConverter(from: input.format, to: target) else { throw VoiceDecodeError.format }
  let ratio = target.sampleRate / input.format.sampleRate
  let capacity = AVAudioFrameCount(Double(input.frameLength) * ratio) + 1024
  guard let output = AVAudioPCMBuffer(pcmFormat: target, frameCapacity: capacity) else { throw VoiceDecodeError.format }
  var given = false
  var error: NSError?
  let status = converter.convert(to: output, error: &error) { _, outStatus in
    if given {
      outStatus.pointee = .endOfStream
      return nil
    }
    given = true
    outStatus.pointee = .haveData
    return input
  }
  if status == .error { throw VoiceDecodeError.convert(error?.localizedDescription ?? "resample") }
  guard let samples = output.int16ChannelData else { throw VoiceDecodeError.format }
  return Data(bytes: samples[0], count: Int(output.frameLength) * 2)
}

/// Opus-Pakete (je ein Paket, 48 kHz) → PCM. Der Decoder liefert bis zu 120 ms je Paket.
func decodeOpus(packets: [Data], channels: Int, preSkip: Int) throws -> Data {
  var description = AudioStreamBasicDescription(
    mSampleRate: 48000, mFormatID: kAudioFormatOpus, mFormatFlags: 0, mBytesPerPacket: 0, mFramesPerPacket: 960,
    mBytesPerFrame: 0, mChannelsPerFrame: UInt32(channels), mBitsPerChannel: 0, mReserved: 0)
  guard let opus = AVAudioFormat(streamDescription: &description),
        let float = AVAudioFormat(commonFormat: .pcmFormatFloat32, sampleRate: 48000, channels: AVAudioChannelCount(channels), interleaved: false),
        let converter = AVAudioConverter(from: opus, to: float) else { throw VoiceDecodeError.format }

  var frames: [[Float]] = Array(repeating: [], count: channels)
  let step = AVAudioFrameCount(5760)
  for packet in packets where !packet.isEmpty {
    let compressed = AVAudioCompressedBuffer(format: opus, packetCapacity: 1, maximumPacketSize: packet.count)
    packet.withUnsafeBytes { raw in
      compressed.data.copyMemory(from: raw.baseAddress!, byteCount: packet.count)
    }
    compressed.byteLength = UInt32(packet.count)
    compressed.packetCount = 1
    compressed.packetDescriptions?.pointee = AudioStreamPacketDescription(mStartOffset: 0, mVariableFramesInPacket: 0, mDataByteSize: UInt32(packet.count))
    guard let out = AVAudioPCMBuffer(pcmFormat: float, frameCapacity: step) else { throw VoiceDecodeError.format }
    var given = false
    var error: NSError?
    let status = converter.convert(to: out, error: &error) { _, outStatus in
      if given {
        outStatus.pointee = .noDataNow
        return nil
      }
      given = true
      outStatus.pointee = .haveData
      return compressed
    }
    if status == .error { throw VoiceDecodeError.convert(error?.localizedDescription ?? "opus") }
    guard let data = out.floatChannelData else { continue }
    for c in 0..<channels {
      frames[c].append(contentsOf: UnsafeBufferPointer(start: data[c], count: Int(out.frameLength)))
    }
  }

  let skip = min(preSkip, frames[0].count)
  let length = frames[0].count - skip
  guard length > 0, let all = AVAudioPCMBuffer(pcmFormat: float, frameCapacity: AVAudioFrameCount(length)) else { return Data() }
  all.frameLength = AVAudioFrameCount(length)
  for c in 0..<channels {
    frames[c].withUnsafeBufferPointer { src in
      all.floatChannelData![c].update(from: src.baseAddress! + skip, count: length)
    }
  }
  return try resample(all)
}

/// m4a, mp3, wav, caf → PCM über AVAudioFile
func decodeFile(url: URL) throws -> Data {
  let file = try AVAudioFile(forReading: url)
  guard let buffer = AVAudioPCMBuffer(pcmFormat: file.processingFormat, frameCapacity: AVAudioFrameCount(file.length)) else { throw VoiceDecodeError.format }
  try file.read(into: buffer)
  return try resample(buffer)
}

// MARK: - Apples Spracherkennung (iOS 26)

/// Sprachnachricht mit Apples Spracherkennung aufschreiben (Maria Arkadieff, 2026-12-30: „von Fall zu Fall
/// entscheiden“, ob Apple oder unser Sprachmodell). Erst `SpeechTranscriber`, kann der die Sprache nicht,
/// `DictationTranscriber`. Laut Apple läuft beides auf dem Gerät („transcription is entirely on device but the models
/// need to be fetched“, WWDC25 „Bring advanced speech-to-text to your app with SpeechAnalyzer“); übers Netz kommen
/// nur Apples Sprachdateien, nicht der Ton. Kein `SFSpeechRecognizer`: Der kann Ton an Apples Server schicken.
@available(iOS 26.0, *)
func appleTranscribe(
  pcm16: Data,
  language: String,
  onPart: @escaping @Sendable (String) -> Void,
  onLoad: @escaping @Sendable (Double) -> Void
) async throws -> String? {
  let wanted = Locale(identifier: language)
  let module: any SpeechModule
  let texts: AsyncThrowingStream<AttributedString, Error>
  if SpeechTranscriber.isAvailable, let locale = await SpeechTranscriber.supportedLocale(equivalentTo: wanted) {
    let transcriber = SpeechTranscriber(locale: locale, preset: .transcription)
    module = transcriber
    texts = stream(transcriber.results) { $0.text }
  } else if let locale = await DictationTranscriber.supportedLocale(equivalentTo: wanted) {
    let transcriber = DictationTranscriber(locale: locale, preset: .longDictation)
    module = transcriber
    texts = stream(transcriber.results) { $0.text }
  } else {
    return nil
  }

  // Sprachdateien von Apple laden, falls noch nicht da. Scheitert das (berichtet für Arabisch), übernimmt unser Modell.
  // Die App wartet darauf und zeigt den Fortschritt (onLoad), damit die erste Nachricht nicht gleich bei unserem Modell landet.
  if let request = try await AssetInventory.assetInstallationRequest(supporting: [module]) {
    onLoad(0)
    let progress = request.progress
    let watcher = Task {
      while !Task.isCancelled {
        onLoad(progress.fractionCompleted)
        try? await Task.sleep(nanoseconds: 300_000_000)
      }
    }
    defer { watcher.cancel() }
    try await request.downloadAndInstall()
    onLoad(1)
  }

  // Ton als Datei, die SpeechAnalyzer selbst in sein Format umwandelt; danach gleich gelöscht
  let url = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString + ".caf")
  defer { try? FileManager.default.removeItem(at: url) }
  try writePcm16(pcm16, to: url)

  let collector = Task { () throws -> String in
    var parts: [String] = []
    for try await text in texts {
      let part = String(text.characters).trimmingCharacters(in: .whitespacesAndNewlines)
      guard !part.isEmpty else { continue }
      parts.append(part)
      onPart(parts.joined(separator: " "))
    }
    return parts.joined(separator: " ")
  }
  let analyzer = SpeechAnalyzer(modules: [module])
  do {
    if let last = try await analyzer.analyzeSequence(from: try AVAudioFile(forReading: url)) {
      try await analyzer.finalizeAndFinish(through: last)
    } else {
      await analyzer.cancelAndFinishNow()
    }
  } catch {
    collector.cancel()
    throw error
  }
  return try await collector.value
}

/// Ergebnisse beider Transcriber als eine Folge von Texten
@available(iOS 26.0, *)
private func stream<S: AsyncSequence & Sendable>(_ results: S, _ text: @escaping @Sendable (S.Element) -> AttributedString) -> AsyncThrowingStream<AttributedString, Error> {
  AsyncThrowingStream { continuation in
    let task = Task {
      do {
        for try await result in results { continuation.yield(text(result)) }
        continuation.finish()
      } catch {
        continuation.finish(throwing: error)
      }
    }
    continuation.onTermination = { _ in task.cancel() }
  }
}

/// PCM16, 16 kHz, mono → CAF-Datei
private func writePcm16(_ data: Data, to url: URL) throws {
  let frames = AVAudioFrameCount(data.count / 2)
  guard frames > 0, let buffer = AVAudioPCMBuffer(pcmFormat: target, frameCapacity: frames), let samples = buffer.int16ChannelData else {
    throw VoiceDecodeError.format
  }
  buffer.frameLength = frames
  data.withUnsafeBytes { raw in
    samples[0].update(from: raw.bindMemory(to: Int16.self).baseAddress!, count: Int(frames))
  }
  // Eigener Gültigkeitsbereich: Die Datei ist erst nach dem Schließen vollständig
  do {
    let file = try AVAudioFile(forWriting: url, settings: target.settings, commonFormat: .pcmFormatInt16, interleaved: true)
    try file.write(from: buffer)
  }
}
