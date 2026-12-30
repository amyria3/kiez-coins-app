import AVFoundation
import ExpoModulesCore

/// Wandelt Sprachnachrichten auf dem iPhone in Ton für die Spracherkennung um: 16 kHz, mono, 16 Bit
/// (Maria Arkadieff, 2026-12-30: Sprachnachrichten aus Messengern in Termine, auf dem Gerät).
///
/// iOS liest Ogg nicht verlässlich, kennt aber den Opus-Codec. Darum zerlegt die App die Datei selbst in Pakete
/// (lib/voiceMessage.ts) und gibt sie hier einzeln an AVAudioConverter. Andere Formate (m4a, mp3, wav, caf) liest
/// AVAudioFile direkt. Alles bleibt auf dem Gerät; zurück geht der Ton als Base64.
public class VoiceDecodeModule: Module {
  public func definition() -> ModuleDefinition {
    Name("VoiceDecode")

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
