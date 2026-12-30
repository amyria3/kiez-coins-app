import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { chunksOf, isOgg, MAX_VOICE_SECONDS, oggOpusPackets } from '../apps/kalender/lib/voiceMessage';

// 3 Sekunden Sprache als Opus in Ogg, 16 kHz mono, wie eine Sprachnachricht aus WhatsApp (ffmpeg, libopus)
const FILE = new Uint8Array(readFileSync('tests/fixtures-sprachnachricht.opus'));

describe('Sprachnachrichten (Maria, 2026-12-30)', () => {
  it('Ogg erkannt, Opus-Kopf gelesen, Pakete ohne Kopf und Tags', () => {
    assert.ok(isOgg(FILE));
    const ogg = oggOpusPackets(FILE)!;
    assert.equal(ogg.channels, 1);
    assert.equal(ogg.preSkip, 312);
    // ffprobe zählt 151 Tonpakete
    assert.equal(ogg.packets.length, 151);
    assert.ok(Math.abs(ogg.seconds - 3) < 0.05, String(ogg.seconds));
  });
  it('Keine Ogg-Datei', () => {
    assert.equal(oggOpusPackets(new TextEncoder().encode('RIFF....WAVE')), null);
  });
  it('Längste Sprachnachricht 5 Minuten', () => assert.equal(MAX_VOICE_SECONDS, 300));
  it('Stücke höchstens 28 Sekunden, Schnitt an der leisen Stelle, nichts geht verloren', () => {
    const rate = 16000;
    const audio = new Float32Array(rate * 70).map((_, i) => Math.sin(i / 5) * 0.5);
    // Stille bei 26,5 Sekunden
    audio.fill(0, Math.round(rate * 26.4), Math.round(rate * 26.6));
    const parts = chunksOf(audio, rate);
    assert.ok(parts.every((p) => p.length <= rate * 28));
    assert.equal(parts.reduce((n, p) => n + p.length, 0), audio.length);
    assert.ok(Math.abs(parts[0].length / rate - 26.5) < 0.1, String(parts[0].length / rate));
  });
});
