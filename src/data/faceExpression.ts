/**
 * „Gesicht zeigen“ auf der Seite „Auf eine Frotzerei“ (Maria Arkadieff, 2026-12-22): Die Kamera läuft etwa zwei
 * Sekunden, MediaPipe erkennt auf dem Gerät, was das Gesicht sichtbar tut. Nur dieser Ausdruck geht als ein paar Wörter
 * an das Modell, mit dem man redet (Maria: „Die augenblickliche Auswertung des Gesichtsausdrucks geht da an das
 * Modell, mit dem man redet“). Der Kater rät daraus eine Stimmung und fragt nach: „Du wirkst auf mich ein wenig … .
 * Liege ich richtig oder falsch?“ (Maria, 2026-12-22).
 *
 * Das Raten ist Gefühlserkennung nach KI-Verordnung Art. 3 Nr. 39: privat erlaubt mit Hinweis (Art. 50 Abs. 3), bei
 * Betrieben und Schulen verboten (Art. 5 Abs. 1 Buchst. f). Darum nur in „Meine Struktur“ und auf der Kater-Seite,
 * freiwillig, und die Person korrigiert. Diese Datei übersetzt die Werte von MediaPipe (Blendshapes, 0 bis 1,
 * gemittelt über alle Bilder mit Gesicht) in einen sichtbaren Ausdruck; gedeutet wird erst im Gespräch.
 *
 * Reine Logik ohne React Native, getestet in `tests/faceExpression.test.ts`. Die Seite, die misst, liegt unter
 * `public/gesicht/` und schickt genau die Namen aus `BLENDSHAPES`.
 */

/** Sichtbare Ausdrücke */
export type FaceExpression =
  | 'laecheln'
  | 'augen-zu'
  | 'zwinkern'
  | 'mund-auf'
  | 'stirn-hoch'
  | 'stirn-runzeln'
  | 'zunge'
  | 'backen'
  | 'kussmund'
  | 'ruhig'
  | 'niemand';

/** Blendshapes, die die Seite mittelt und schickt (Namen wie bei MediaPipe) */
export const BLENDSHAPES = [
  'mouthSmileLeft',
  'mouthSmileRight',
  'eyeBlinkLeft',
  'eyeBlinkRight',
  'jawOpen',
  'browInnerUp',
  'browOuterUpLeft',
  'browOuterUpRight',
  'browDownLeft',
  'browDownRight',
  'tongueOut',
  'cheekPuff',
  'mouthPucker',
] as const;

export type Blendshape = (typeof BLENDSHAPES)[number];
export type FaceScores = Partial<Record<Blendshape, number>>;

/** Was die Seite nach der Messung meldet */
export type FaceMeasure = { frames: number; faceFrames: number; scores: FaceScores };

/** Mindestens so viele Bilder müssen ein Gesicht zeigen, sonst sieht der Kater niemanden */
export const MIN_FACE_SHARE = 0.4;

const v = (s: FaceScores, k: Blendshape) => {
  const x = s[k];
  return typeof x === 'number' && Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0;
};
const both = (s: FaceScores, a: Blendshape, b: Blendshape) => (v(s, a) + v(s, b)) / 2;

/**
 * Je Ausdruck: Stärke geteilt durch seine Schwelle. Ab 1 ist er zu sehen; es gewinnt der deutlichste. Die Schwellen
 * sind am Beispielbild und an MediaPipes eigenen Beispielen eingestellt (22.12.2026); Zunge und Backen kommen bei
 * MediaPipe schwach an, darum niedriger. Stirn runzeln hoch: Beim breiten Lächeln senken sich die Brauen mit (0,76 im Beispielbild).
 */
function strengths(s: FaceScores): [Exclude<FaceExpression, 'ruhig' | 'niemand'>, number][] {
  const blinkL = v(s, 'eyeBlinkLeft');
  const blinkR = v(s, 'eyeBlinkRight');
  const closed = Math.min(blinkL, blinkR);
  // Zwinkern: ein Auge deutlich zu, das andere offen
  const wink = Math.abs(blinkL - blinkR) > 0.35 ? Math.max(blinkL, blinkR) : 0;
  return [
    ['laecheln', both(s, 'mouthSmileLeft', 'mouthSmileRight') / 0.45],
    ['augen-zu', closed / 0.5],
    ['zwinkern', wink / 0.55],
    ['mund-auf', v(s, 'jawOpen') / 0.4],
    ['stirn-hoch', Math.max(v(s, 'browInnerUp'), both(s, 'browOuterUpLeft', 'browOuterUpRight')) / 0.5],
    ['stirn-runzeln', both(s, 'browDownLeft', 'browDownRight') / 0.85],
    ['zunge', v(s, 'tongueOut') / 0.25],
    ['backen', v(s, 'cheekPuff') / 0.35],
    ['kussmund', v(s, 'mouthPucker') / 0.6],
  ];
}

/** Sichtbarer Ausdruck aus einer Messung: niemand, ruhig oder der deutlichste über seiner Schwelle */
export function faceExpression(m: FaceMeasure): FaceExpression {
  if (!m.frames || m.faceFrames / m.frames < MIN_FACE_SHARE) return 'niemand';
  let best: FaceExpression = 'ruhig';
  let top = 1;
  for (const [key, strength] of strengths(m.scores)) {
    if (strength >= top) {
      best = key;
      top = strength;
    }
  }
  return best;
}

/** Nachricht der Seite `public/gesicht/` prüfen; alles andere ist `null` */
export type FacePageMessage =
  | { kiezGesicht: 'kamera' }
  | { kiezGesicht: 'fertig'; messung: FaceMeasure }
  | { kiezGesicht: 'fehler'; grund: 'erlaubnis' | 'kamera' | 'laden' };

export function parseFacePage(data: unknown): FacePageMessage | null {
  let d = data;
  if (typeof d === 'string') {
    try {
      d = JSON.parse(d);
    } catch {
      return null;
    }
  }
  if (!d || typeof d !== 'object') return null;
  const o = d as Record<string, unknown>;
  if (o.kiezGesicht === 'kamera') return { kiezGesicht: 'kamera' };
  if (o.kiezGesicht === 'fehler') {
    const grund = o.grund === 'erlaubnis' || o.grund === 'kamera' ? o.grund : 'laden';
    return { kiezGesicht: 'fehler', grund };
  }
  if (o.kiezGesicht === 'fertig' && o.messung && typeof o.messung === 'object') {
    const m = o.messung as Record<string, unknown>;
    const scores: FaceScores = {};
    const raw = (m.scores ?? {}) as Record<string, unknown>;
    for (const k of BLENDSHAPES) if (typeof raw[k] === 'number') scores[k] = raw[k] as number;
    const n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? Math.floor(x) : 0);
    return { kiezGesicht: 'fertig', messung: { frames: n(m.frames), faceFrames: n(m.faceFrames), scores } };
  }
  return null;
}

/** Was das Gerät sieht, so wie es an das Gesprächsmodell geht (Ergänzung von „Mein Gerät sieht: …“) */
export const FACE_SEEN: Record<FaceExpression, string> = {
  laecheln: 'ein Lächeln',
  'augen-zu': 'geschlossene Augen',
  zwinkern: 'ein Zwinkern',
  'mund-auf': 'einen offenen Mund',
  'stirn-hoch': 'hochgezogene Augenbrauen',
  'stirn-runzeln': 'eine gerunzelte Stirn',
  zunge: 'eine herausgestreckte Zunge',
  backen: 'aufgeblasene Backen',
  kussmund: 'einen Kussmund',
  ruhig: 'ein ruhiges Gesicht ohne besonderen Ausdruck',
  niemand: 'kein Gesicht im Bild',
};

/** Markierung der Nachricht, die die App nach „Gesicht zeigen“ an den Kater schickt; die Function kennt sie */
export const FACE_MARK = '[Kamera]';

/** Nachricht an das Gesprächsmodell nach „Gesicht zeigen“ */
export const faceMessage = (e: FaceExpression) => `${FACE_MARK} Mein Gerät sieht: ${FACE_SEEN[e]}.`;

/**
 * Geratene Stimmung ohne Modell, für das Hallo im Onboarding: dieselbe Frage, wie sie der Kater im Gespräch stellt.
 * `null` heißt: kein Gesicht im Bild.
 */
export const FACE_GUESS: Record<Exclude<FaceExpression, 'niemand'>, string> = {
  laecheln: 'fröhlich',
  'augen-zu': 'müde',
  zwinkern: 'verschmitzt',
  'mund-auf': 'überrascht',
  'stirn-hoch': 'erstaunt',
  'stirn-runzeln': 'nachdenklich',
  zunge: 'albern',
  backen: 'ungeduldig',
  kussmund: 'charmant',
  ruhig: 'entspannt',
};
