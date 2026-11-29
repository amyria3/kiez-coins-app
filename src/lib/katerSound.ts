import { AppState, Platform } from 'react-native';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';

/**
 * Laute des Katers (Daria, 2026-11-30), aufgenommen von Daria am 11.11.2026, Stille an Anfang und Ende entfernt:
 * - `begruessung`: kurz und gurrend, wenn die Person den Kater antippt oder Hallo sagt
 * - `erinnerung`: leise und hoch, wenn der Kater im Feed erinnert
 * - `aerger`: tief, wenn er drängelt (data/katerTone.ts)
 *
 * Ob ein Laut kommt, entscheidet der Aufrufer nach `useKaterSounds` (data/features.ts). Hier gilt dazu:
 * - Stumm bleibt stumm: `playsInSilentMode: false` (iPhone mit Stummschalter, Android lautlos oder Vibration).
 *   In Safari spielt die Seite als `ambient`, das hält sich ebenfalls an den Stummschalter.
 * - Der Kater unterbricht nichts: `mixWithOthers` fordert keinen Audiofokus an, Musik und Podcasts laufen weiter.
 *   Ob gerade andere Musik läuft, verrät expo-audio nicht; der Laut spielt dann darüber.
 * - Höchstens ein Laut auf einmal, danach `PAUSE_MS` Ruhe, und nur bei offener App.
 */
export type KaterSound = 'begruessung' | 'erinnerung' | 'aerger';

const SOURCES: Record<KaterSound, number> = {
  begruessung: require('../../assets/kater/laute/kater-begruessung.m4a'),
  erinnerung: require('../../assets/kater/laute/kater-erinnerung.m4a'),
  aerger: require('../../assets/kater/laute/kater-aerger.m4a'),
};
/** Ruhe nach einem Laut, länger als der längste (1,2 s), damit sich nichts überlagert */
const PAUSE_MS = 2500;

const players: Partial<Record<KaterSound, AudioPlayer>> = {};
let ready: Promise<void> | null = null;
let quietUntil = 0;

function prepare(): Promise<void> {
  if (!ready) {
    if (Platform.OS === 'web') {
      // Safari ab 16.4: wie ein Geräusch der Oberfläche, hält sich an den Stummschalter und mischt sich unter andere Töne
      const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
      if (session) session.type = 'ambient';
    }
    ready = setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers', shouldPlayInBackground: false }).catch(
      () => undefined,
    );
  }
  return ready;
}

/** Spielt einen Laut, wenn gerade keiner läuft. Fehler (z. B. Browser ohne vorheriges Tippen) bleiben still. */
export async function playKaterSound(sound: KaterSound): Promise<void> {
  const now = Date.now();
  if (now < quietUntil || AppState.currentState !== 'active') return;
  quietUntil = now + PAUSE_MS;
  try {
    await prepare();
    const player = (players[sound] ??= createAudioPlayer(SOURCES[sound]));
    await player.seekTo(0);
    player.play();
  } catch {
    // Ohne Ton geht alles weiter
  }
}
