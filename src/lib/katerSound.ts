import { AppState, Platform } from 'react-native';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';

/**
 * Laute des Katers (Daria, 2026-11-30), aus Darias Aufnahmen vom 11.11.2026 gebaut (scripts/katerlaute.py). Seit
 * Maria, 21.12.2026 („insgesamt mehr Geräusch nutzen, 1 Miau ist ein wenig dünn“) ist jeder Laut eine kleine Phrase,
 * und jede Bedeutung hat ihre eigene Melodie, damit man sie nach ein paar Mal am Ohr erkennt, ohne hinzusehen:
 * - `erinnerung`: „Miau – mrrp“, leise und fragend, wenn der Kater im Feed erinnert
 * - `aerger`: fünfmal tiefes Knurren, jedes etwas anders, die Pausen werden kürzer, wenn er drängelt (data/katerTone.ts)
 * - `begruessung`: „mrrp-mrrp“, wenn die Person den Kater antippt oder Hallo sagt
 * - `geschafft`: steigendes Trillern, wenn alles für heute erledigt ist, und im Check-in nach „Ich war da“
 * Jede Phrase gibt es in drei Stimmlagen. Gespielt wird eine zufällige: Die Melodie bleibt gleich, also lernbar, der
 * Kater klingt aber nicht jedes Mal wie dieselbe Aufnahme, und das Ohr gewöhnt sich langsamer daran.
 *
 * Erst das Bild, dann der Ton (Maria, 21.12.2026: „Geräusche immer ein bisschen hinter der Benachrichtigung“): Der
 * Laut kommt `delayMs` nach dem Aufruf. Wer etwas meldet, ruft mit `NOTICE_DELAY_MS`, die Antwort auf ein Tippen mit
 * `REPLY_DELAY_MS`.
 *
 * Ob ein Laut kommt, entscheidet der Aufrufer nach `useKaterSounds` (data/features.ts). Hier gilt dazu:
 * - Stumm bleibt stumm: `playsInSilentMode: false` (iPhone mit Stummschalter, Android lautlos oder Vibration).
 *   In Safari spielt die Seite als `ambient`, das hält sich ebenfalls an den Stummschalter.
 * - Der Kater unterbricht nichts: `mixWithOthers` fordert keinen Audiofokus an, Musik und Podcasts laufen weiter.
 *   Ob gerade andere Musik läuft, verrät expo-audio nicht; der Laut spielt dann darüber.
 * - Höchstens ein Laut auf einmal, danach `PAUSE_MS` Ruhe, und nur bei offener App.
 */
export type KaterSound = 'begruessung' | 'erinnerung' | 'aerger' | 'geschafft';

const SOURCES: Record<KaterSound, number[]> = {
  begruessung: [
    require('../../assets/kater/laute/kater-begruessung-a.m4a'),
    require('../../assets/kater/laute/kater-begruessung-b.m4a'),
    require('../../assets/kater/laute/kater-begruessung-c.m4a'),
  ],
  erinnerung: [
    require('../../assets/kater/laute/kater-erinnerung-a.m4a'),
    require('../../assets/kater/laute/kater-erinnerung-b.m4a'),
    require('../../assets/kater/laute/kater-erinnerung-c.m4a'),
  ],
  aerger: [
    require('../../assets/kater/laute/kater-aerger-a.m4a'),
    require('../../assets/kater/laute/kater-aerger-b.m4a'),
    require('../../assets/kater/laute/kater-aerger-c.m4a'),
  ],
  geschafft: [
    require('../../assets/kater/laute/kater-geschafft-a.m4a'),
    require('../../assets/kater/laute/kater-geschafft-b.m4a'),
    require('../../assets/kater/laute/kater-geschafft-c.m4a'),
  ],
};
/** Meldung (Erinnerung im Feed, Push bei offener App): erst sehen, dann hören */
export const NOTICE_DELAY_MS = 750;
/** Antwort auf ein Tippen: ein kurzer Moment, wie ein Kater, der sich erst umdreht */
export const REPLY_DELAY_MS = 300;
/** Ruhe nach einem Laut, länger als der längste (Ärger, 5,1 s), damit sich nichts überlagert */
const PAUSE_MS = 6000;

const players = new Map<number, AudioPlayer>();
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

/**
 * Spielt einen Laut nach `delayMs`, wenn gerade keiner läuft und die App dann noch offen ist. Fehler (z. B. Browser
 * ohne vorheriges Tippen) bleiben still.
 */
export function playKaterSound(sound: KaterSound, delayMs = 0): void {
  const now = Date.now();
  if (now < quietUntil || AppState.currentState !== 'active') return;
  quietUntil = now + delayMs + PAUSE_MS;
  const variants = SOURCES[sound];
  const source = variants[Math.floor(Math.random() * variants.length)];
  // Vorbereiten gleich, damit der Laut pünktlich kommt
  const prepared = prepare();
  setTimeout(() => {
    if (AppState.currentState !== 'active') return;
    void prepared
      .then(async () => {
        let player = players.get(source);
        if (!player) {
          player = createAudioPlayer(source);
          players.set(source, player);
        }
        await player.seekTo(0);
        player.play();
      })
      .catch(() => undefined);
  }, delayMs);
}
