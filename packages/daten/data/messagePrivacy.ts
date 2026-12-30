import { senderOf } from './messageEvents';

/**
 * Was vor „Mit Claude probieren“ aus einer Nachricht herauskommt (Maria Arkadieff, 2026-12-30: „dann wird nur der
 * Text geschickt und persönliche Informationen wie vollständige Namen oder Gesundheitsinformationen müssen vorher
 * rausgeschnitten werden“). Läuft ganz auf dem Gerät.
 *
 * Fest erkannt: Telefonnummern, Mail-Adressen, Links. Namen und Gesundheitsangaben erkennt eine feste Regel nicht
 * lückenlos; darum zeigt die Seite vorher, was genau rausgeht, und jedes weitere Wort lässt sich antippen und
 * entfernen. Was fehlt, steht als Platzhalter da („[Person 1]“). Kommt er in Titel, Ort oder Link zurück, setzt das
 * Gerät das Original wieder ein: „[Wort 1] bei Dr. [Person 1]“ wird wieder „Zahnarzt bei Dr. Weber“.
 *
 * Reine Logik ohne React Native, getestet in tests/messagePrivacy.test.ts.
 */

export type HiddenKind = 'person' | 'phone' | 'mail' | 'link' | 'word';

/** Ein Stück der Nachricht: ein Wort, ein Zwischenraum oder ein erkannter Teil, der nicht mitgeht */
export type Piece = { text: string; hide?: HiddenKind; /** Ein Wort, das man antippen kann */ word?: boolean };

/** Platzhalter je Art; die Zahl zählt je Art ab 1, gleiches Original bekommt denselben Platzhalter */
export type Labels = Record<HiddenKind, string>;

const PHONE = /(?<![\p{L}\p{N}])(?:\+|00|0)\d[\d ()/-]{5,}\d(?![\p{L}\p{N}])/gu;
const MAIL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.\p{L}{2,}/gu;
const URL = /(?:https?:\/\/|www\.)[^\s<>"]+[^\s<>".,;:!?)\]]/giu;

/** Nur der erste Buchstabe beliebig groß: Namen müssen groß beginnen, darum ohne Flag `i` */
const ci = (words: string) => words.replace(/(^|\|)(\p{L})/gu, (_, bar: string, c: string) => `${bar}[${c.toUpperCase()}${c.toLowerCase()}]`);
/** Großgeschriebene Wörter nach einer Anrede, die keine Namen sind */
const NOT_NAME = '(?!(?:Grüße|Gruß|Leute|Alle|Nachbarn|Nachbarinnen|Eltern|Freunde|Kollegen|Kolleginnen|Team|Zusammen|Familie|Damen|Herren|Kinder|Mitglieder)(?![\\p{L}]))';
const NAME = NOT_NAME + '\\p{Lu}[\\p{Ll}\\p{Lu}\'’-]{1,24}';
/** Anrede mit Namen: „Frau Schmidt“, „Dr. Weber“, „Herrn Anna Weber“, „Mrs Brown“ */
const TITLED = new RegExp(`(?<![\\p{L}])(?:Frau|Herrn?|Dr\\.|Prof\\.|Mr\\.?|Mrs\\.?|Ms\\.?|Dr|Prof)\\s+(?:(?:Dr|Prof)\\.\\s+)?(${NAME}(?:\\s+${NAME})?)`, 'gu');
/** Begrüßung mit Namen: „Hallo Esra,“, „Liebe Anna und Tom!“ */
const HELLO = new RegExp(`(?<![\\p{L}])(?:${ci('hallo|hi|hey|hej|moin|servus|lieber|liebe|liebes|hello|dear')})\\s+(${NAME}(?:\\s+(?:und|and|&)\\s+${NAME}|\\s+${NAME})?)(?=\\s*[,!.:\\n]|\\s*$)`, 'gmu');
/** Gruß am Schluss mit Namen: „LG Sam“, „Liebe Grüße, Ali Yilmaz“ */
const BYE = new RegExp(`(?:^|\\s)(?:LG|VG|lg|vg|${ci('liebe')}\\s+[Gg]rüße|${ci('viele')}\\s+[Gg]rüße|${ci('grüße|gruß|bis')}\\s*(?:dann)?|${ci('cheers|best')}|xx)[,!.:]?\\s+(${NAME}(?:\\s+${NAME})?)\\s*[.!]?\\s*$`, 'gmu');
/** Zwei Namen hintereinander nach „mit“, „bei“, „von“, „und“, „an“, „für“, „with“: „mit Anna Schmidt“ */
const FULL = new RegExp(`(?<![\\p{L}])(?:mit|bei|von|und|an|für|with|and)\\s+(${NAME}\\s+${NAME})(?![\\p{L}])`, 'gu');

/**
 * Wortteile, die auf Gesundheit deuten. Ein Wort, das einen davon enthält, geht nicht mit („Zahnarzttermin“,
 * „Physiotherapie“). Die Liste ist bewusst grob; was sie nicht kennt, entfernt man in der Vorschau selbst.
 */
const HEALTH = [
  'arzt', 'ärzt', 'praxis', 'klinik', 'krankenhaus', 'kranken', 'krank', 'notaufnahme', 'therapie', 'therapeut', 'psych',
  'physio', 'ergo', 'logopäd', 'hebamme', 'zahn', 'kieferorthop', 'orthopäd', 'gynäk', 'urolog', 'hno', 'derma',
  'kardio', 'neurolog', 'onkolog', 'radiolog', 'röntgen', 'mrt', 'ultraschall', 'blutabnahme', 'labor', 'impf',
  'vorsorge', 'untersuchung', 'diagnose', 'befund', 'rezept', 'operation', 'narkose', 'reha', 'dialyse', 'chemo',
  'schwanger', 'depress', 'diabet', 'krebs', 'tumor', 'covid', 'corona', 'apothek', 'medikament', 'pflege',
  'doctor', 'dentist', 'clinic', 'hospital', 'therapy', 'surgery', 'pregnan', 'prescription',
];
/** Ganze Abkürzungen, die sonst in anderen Wörtern stecken: „OP“, „HIV“, „ADHS“, „Reha“ */
const HEALTH_WORDS = new Set(['op', 'hiv', 'adhs', 'adhd', 'ms', 'ekg', 'ct', 'gp']);
const WORD = /[\p{L}\p{N}][\p{L}\p{N}'’-]*[\p{L}\p{N}]|[\p{L}\p{N}]/gu;

const isHealth = (w: string) => {
  const s = w.toLowerCase();
  return HEALTH_WORDS.has(s) || HEALTH.some((h) => s.includes(h));
};

type Range = { start: number; end: number; kind: HiddenKind };

/** Namen aus Kopfzeilen, Anrede und Gruß, auch einzeln an jeder anderen Stelle („Ali Yilmaz“ → auch „Ali“) */
function namesIn(message: string): string[] {
  const names = new Set<string>();
  for (const line of message.split('\n')) {
    const sender = senderOf(line);
    if (sender) names.add(sender);
  }
  for (const rx of [TITLED, HELLO, BYE, FULL]) {
    for (const m of message.matchAll(rx)) for (const n of m[1].split(/\s+(?:und|and|&)\s+/)) names.add(n.trim());
  }
  const parts = new Set<string>();
  for (const n of names) {
    // Nur Namen, keine Nummer, die WhatsApp statt eines unbekannten Kontakts zeigt (die erkennt PHONE)
    if (!/\p{L}/u.test(n)) continue;
    parts.add(n);
    for (const p of n.split(/\s+/)) if (p.length > 1 && /^\p{Lu}/u.test(p)) parts.add(p);
  }
  return [...parts].sort((a, b) => b.length - a.length);
}

function rangesIn(message: string): Range[] {
  const found: Range[] = [];
  const add = (rx: RegExp, kind: HiddenKind) => {
    for (const m of message.matchAll(rx)) found.push({ start: m.index!, end: m.index! + m[0].length, kind });
  };
  add(URL, 'link');
  add(MAIL, 'mail');
  add(PHONE, 'phone');
  for (const n of namesIn(message)) {
    const rx = new RegExp(`(?<![\\p{L}\\p{N}])${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'gu');
    add(rx, 'person');
  }
  for (const m of message.matchAll(WORD)) if (isHealth(m[0])) found.push({ start: m.index!, end: m.index! + m[0].length, kind: 'word' });
  // Früheste und längste zuerst; was sich überlappt, gehört zum ersten (eine Nummer im Link bleibt Teil des Links)
  found.sort((a, b) => a.start - b.start || b.end - a.end);
  const out: Range[] = [];
  for (const r of found) if (!out.length || r.start >= out[out.length - 1].end) out.push(r);
  return out;
}

/** Die Nachricht in Stücke: erkannte Teile ganz, der Rest in Wörter und Zwischenräume */
export function piecesOf(message: string): Piece[] {
  const pieces: Piece[] = [];
  const plain = (s: string) => {
    let at = 0;
    for (const m of s.matchAll(WORD)) {
      if (m.index! > at) pieces.push({ text: s.slice(at, m.index) });
      pieces.push({ text: m[0], word: true });
      at = m.index! + m[0].length;
    }
    if (at < s.length) pieces.push({ text: s.slice(at) });
  };
  let at = 0;
  for (const r of rangesIn(message)) {
    plain(message.slice(at, r.start));
    pieces.push({ text: message.slice(r.start, r.end), hide: r.kind });
    at = r.end;
  }
  plain(message.slice(at));
  return pieces;
}

/** Ein Wort antippen: entfernen oder wieder mitschicken (auch ein erkannter Name, falls er kein Name ist) */
export function toggle(pieces: Piece[], i: number): Piece[] {
  return pieces.map((p, n) => (n !== i ? p : p.hide ? { text: p.text, word: true } : p.word ? { ...p, hide: 'word' } : p));
}

export type Outgoing = {
  /** Was an Claude geht */
  text: string;
  /** Platzhalter → Original, zum Wiedereinsetzen */
  back: Record<string, string>;
  /** Je Stück der Platzhalter, für die Vorschau */
  shown: (string | undefined)[];
};

export function outgoing(pieces: Piece[], labels: Labels): Outgoing {
  const back: Record<string, string> = {};
  const byText = new Map<string, string>();
  const count: Record<HiddenKind, number> = { person: 0, phone: 0, mail: 0, link: 0, word: 0 };
  const shown = pieces.map((p) => {
    if (!p.hide) return undefined;
    const key = `${p.hide}:${p.text}`;
    let ph = byText.get(key);
    if (!ph) {
      ph = `[${labels[p.hide]} ${++count[p.hide]}]`;
      byText.set(key, ph);
      back[ph] = p.text;
    }
    return ph;
  });
  return { text: pieces.map((p, i) => shown[i] ?? p.text).join(''), back, shown };
}

/** Platzhalter in einer Antwort wieder durch das Original ersetzen, auch ohne Klammern („Person 1“) */
export function restore(s: string | undefined, back: Record<string, string>): string | undefined {
  if (!s) return s;
  let out = s;
  for (const [ph, original] of Object.entries(back).sort((a, b) => b[0].length - a[0].length)) {
    const bare = ph.slice(1, -1).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = out.replace(new RegExp(`\\[${bare}\\]|(?<![\\p{L}\\p{N}])${bare}(?!\\d)`, 'gu'), () => original);
  }
  return out;
}

/** Wie viel nicht mitgeht, je Art; für den Satz über der Vorschau */
export function hiddenCount(pieces: Piece[]): number {
  return pieces.filter((p) => p.hide).length;
}

/** Telefonnummern in einer Nachricht, für das Feld „Telefon“ des Termins (Maria Arkadieff, 2026-12-30) */
export function phonesIn(message: string): string[] {
  return [...message.matchAll(PHONE)].map((m) => m[0].trim());
}

/**
 * Ort aus der Nachricht als Suchtext für OpenStreetMap: ohne Wörter wie „bei“, „im“, „nach der“
 * („Physiotherapie bei Dr. Weber“ → „Physiotherapie Dr. Weber“). Mit Hausnummer ist es schon eine Adresse: `undefined`.
 */
export function placeQuery(place: string | undefined): string | undefined {
  if (!place?.trim() || /\d/.test(place)) return undefined;
  const q = place.replace(/(?<![\p{L}])(?:bei|beim|im|in der|in dem|in|nach der|nach dem|nach|zur|zum|at|in the)(?![\p{L}])/giu, ' ').replace(/\s+/g, ' ').trim();
  return q.length > 2 ? q : undefined;
}
