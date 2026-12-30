/**
 * Termine aus einer weitergeleiteten Nachricht (WhatsApp, Telegram, Signal, Mail …), Maria Arkadieff 2026-12-29: „Ich
 * möchte Nachrichten aus WhatsApp oder Telegram … an KiezCoins Calendar weiterleiten, KiezCoins muss … den Termin
 * speichern.“
 *
 * Feste Deutung auf dem Gerät, dabei verlässt nichts das Telefon. Nur mit „Mit Claude probieren“ und Zustimmung geht der
 * Text an Claude (`ClaudePreview`, Function `nachricht`).
 * Sie liest Tag, Uhrzeit, Ort und Link in Deutsch und Englisch und findet mehrere Termine in einer Nachricht (eine
 * Zeile mit Tag ist ein Termin, ein Absatz mit einem Tag auch). Was sie nicht sicher liest, lässt sie weg: lieber kein
 * Termin als ein falscher. Freiere Sätze kann später ein Modell deuten (Apples Modell auf dem Gerät, `checkFound`
 * prüft dessen Antwort mit denselben Regeln).
 *
 * Bezug für „morgen“ und Wochentage ist der Tag, an dem die Nachricht geschrieben wurde, wenn die Kopie ihn nennt
 * („[29.12.26, 21:15] Ali: …“), sonst heute. Die ganze Nachricht kommt als Beschreibung mit: keine Angabe geht verloren
 * (Maria 2026-12-28: „Es sollen keine Informationen verloren gehen.“).
 *
 * Reine Logik ohne React Native, getestet in tests/messageEvents.test.ts.
 */

export type FoundEvent = {
  title: string;
  /** „JJJJ-MM-TT“ */
  onDate: string;
  /** „HH:MM“ */
  atTime?: string;
  /** „HH:MM“; ohne `atTime` eine Frist („bis 18 Uhr“) */
  untilTime?: string;
  place?: string;
  link?: string;
  /** Telefonnummer aus der Nachricht, auf dem Gerät gefunden (`phonesIn`), nie von Claude */
  phone?: string;
  /** Der Teil der Nachricht, aus dem der Termin stammt; bei nur einem Termin die ganze Nachricht */
  text: string;
};

export type Found = {
  events: FoundEvent[];
  /** Termine, deren Tag schon vorbei ist; sie fehlen in `events` */
  past: number;
  /**
   * Kein Tag, aber genau eine Uhrzeit („Ok dann vielleicht so um 10:00 (Kosmos)“): ein Vorschlag zum Bestätigen,
   * am nächsten Tag, an dem die Uhrzeit noch kommt (Maria Arkadieff, 2026-12-30). Nur ohne `events` und ohne `past`.
   */
  guess?: FoundEvent;
};

const pad = (n: number) => String(n).padStart(2, '0');
const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hhmm = (m: number) => `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`;
const dayOnly = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

/** Wörter „davor“ und „danach“ ohne `\b`: JavaScript kennt dort kein „ä“, „ö“, „ü“, „ß“ */
const L = '(?<![\\p{L}\\p{N}])';
const R = '(?![\\p{L}\\p{N}])';
const re = (s: string, flags = 'giu') => new RegExp(s, flags);

const MONTHS: Record<string, number> = {
  januar: 0, jänner: 0, jan: 0, january: 0,
  februar: 1, feb: 1, february: 1,
  märz: 2, maerz: 2, mär: 2, mrz: 2, march: 2, mar: 2,
  april: 3, apr: 3,
  mai: 4, may: 4,
  juni: 5, jun: 5, june: 5,
  juli: 6, jul: 6, july: 6,
  august: 7, aug: 7,
  september: 8, sept: 8, sep: 8,
  oktober: 9, okt: 9, october: 9, oct: 9,
  november: 10, nov: 10,
  dezember: 11, dez: 11, december: 11, dec: 11,
};
const MONTH = Object.keys(MONTHS).sort((a, b) => b.length - a.length).join('|');

// Sonntag = 0 wie Date.getDay()
const WEEKDAYS: [string, number][] = [
  ['sonntag', 0], ['montag', 1], ['dienstag', 2], ['mittwoch', 3], ['donnerstag', 4], ['freitag', 5], ['samstag', 6], ['sonnabend', 6],
  ['sunday', 0], ['monday', 1], ['tuesday', 2], ['wednesday', 3], ['thursday', 4], ['friday', 5], ['saturday', 6],
];
const WEEKDAY = WEEKDAYS.map(([w]) => w).join('|');
// Kurzformen nur direkt vor einem Datum („Sa 3.1.“, „Fr., 9. Jan“): Allein ist „so“ ein gewöhnliches Wort
const SHORT_DAY = 'mo|di|mi|do|fr|sa|so|mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun';

/** Kopfzeilen kopierter Nachrichten: WhatsApp (iPhone, Android), Telegram. Ihr Datum ist der Bezug, kein Termin. */
const HEADERS = [
  // [29.12.26, 21:15:03] Ali: …   ·   [29/12/2026, 9:15 PM] Ali: …
  /^\s*\[(\d{1,2})[./](\d{1,2})[./](\d{2,4}),? (\d{1,2}):(\d{2})(?::\d{2})?(?: ?[AP]M)?\]\s*([^:\n]{1,40}:\s*)?/i,
  // 29.12.26, 21:15 - Ali: …
  /^\s*(\d{1,2})[./](\d{1,2})[./](\d{2,4}),? (\d{1,2}):(\d{2})(?: ?[AP]M)? [-–] ([^:\n]{1,40}:\s*)?/i,
  // Ali, [29.12.2026 21:15]  (Telegram, eigene Zeile)
  /^\s*[^\n[]{1,40}, \[(\d{1,2})[./](\d{1,2})[./](\d{2,4}),? (\d{1,2}):(\d{2})\]\s*$/,
];

const URL_RE = /https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]]/gi;

/** Uhrzeit-Hinweise im Satz: „abends“ macht aus 7 Uhr 19 Uhr, „morgens“ lässt 7 Uhr */
const lateIn = (s: string) => re(`${L}(abends|nachmittags|am abend|am nachmittag|evening|tonight|afternoon|heute abend|pm)${R}`, 'iu').test(s);
const earlyIn = (s: string) => re(`${L}(morgens|vormittags|früh|in der früh|morning|am)${R}`, 'iu').test(s);

type Span = { start: number; end: number };
type DateHit = Span & { day: Date; explicitYear: boolean; range?: boolean };
type TimeHit = Span & { at?: number; until?: number };

const yearOf = (y: string | undefined, ref: Date) => (!y ? null : y.length === 2 ? 2000 + Number(y) : Number(y));

/** Ein Tag ohne Jahr: der nächste ab dem Bezug, außer er war vor Kurzem (dann ist der Termin vorbei) */
function nextDay(month: number, day: number, year: number | null, ref: Date): { day: Date; explicitYear: boolean } | null {
  if (month < 0 || month > 11 || day < 1 || day > 31) return null;
  const y = year ?? ref.getFullYear();
  const d = new Date(y, month, day);
  if (d.getMonth() !== month) return null;
  if (year !== null) return { day: d, explicitYear: true };
  const back = (dayOnly(ref).getTime() - d.getTime()) / 86400000;
  // Mehr als zwei Monate zurück: gemeint ist das nächste Jahr („am 3.1.“ im Dezember)
  if (back > 60) return { day: new Date(y + 1, month, day), explicitYear: false };
  return { day: d, explicitYear: false };
}

/** Alle Tage einer Zeile mit ihrer Stelle */
export function datesIn(line: string, ref: Date): DateHit[] {
  const hits: DateHit[] = [];
  const add = (m: RegExpMatchArray, found: { day: Date; explicitYear: boolean } | null) => {
    if (!found || m.index === undefined) return;
    const start = m.index;
    const end = start + m[0].length;
    if (hits.some((h) => start < h.end && end > h.start)) return;
    // „vom 3. bis 5.1.“, „3.–5. Januar“: der zweite Tag ist das Ende, kein eigener Termin
    const before = line.slice(Math.max(0, start - 6), start).toLowerCase();
    hits.push({ start, end, ...found, range: /(bis|–|-|to|until)\s*$/.test(before) && hits.length > 0 });
  };
  const short = `(?:(?:${SHORT_DAY}|${WEEKDAY})\\.?,?\\s+)?`;
  // 2027-01-03
  for (const m of line.matchAll(re(`${L}${short}(\\d{4})-(\\d{2})-(\\d{2})${R}`)))
    add(m, nextDay(Number(m[2]) - 1, Number(m[3]), Number(m[1]), ref));
  // 3.1.2027 · 03.01.27 · 3.1. · Sa 3.1 (Punkt am Ende nur mit Wochentag oder „am“ davor entbehrlich: 19.30 ist eine Uhrzeit)
  for (const m of line.matchAll(re(`${L}(${short}|am\\s+|den\\s+|on\\s+)?(\\d{1,2})\\.(\\d{1,2})\\.(\\d{4}|\\d{2}(?![\\d:.]))?`)))
    add(m, nextDay(Number(m[3]) - 1, Number(m[2]), yearOf(m[4], ref), ref));
  for (const m of line.matchAll(re(`${L}((?:${SHORT_DAY}|${WEEKDAY})\\.?,?\\s+|am\\s+)(\\d{1,2})\\.(\\d{1,2})(?![\\d.:])(?!\\s*(?:uhr|h${R}))`)))
    add(m, nextDay(Number(m[3]) - 1, Number(m[2]), null, ref));
  // 03/01/2027 (Tag zuerst, außer die zweite Zahl kann kein Monat sein)
  for (const m of line.matchAll(re(`${L}${short}(\\d{1,2})/(\\d{1,2})/(\\d{2,4})${R}`))) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    add(m, b > 12 ? nextDay(a - 1, b, yearOf(m[3], ref), ref) : nextDay(b - 1, a, yearOf(m[3], ref), ref));
  }
  // 3. Januar 2027 · 3 Jan · 3rd of January
  for (const m of line.matchAll(re(`${L}${short}(\\d{1,2})(?:\\.|st|nd|rd|th)?\\s*(?:of\\s+)?(${MONTH})\\.?(?:\\s+(\\d{4}))?${R}`)))
    add(m, nextDay(MONTHS[m[2].toLowerCase()], Number(m[1]), m[3] ? Number(m[3]) : null, ref));
  // January 3rd, 2027 · Jan 3
  for (const m of line.matchAll(re(`${L}${short}(${MONTH})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?${R}`)))
    add(m, nextDay(MONTHS[m[1].toLowerCase()], Number(m[2]), m[3] ? Number(m[3]) : null, ref));
  // Ein ausdrücklicher Tag geht vor: „Sa 3.1., heute in einer Woche“ zählt nur einmal
  if (hits.length) return hits.sort((a, b) => a.start - b.start);

  const relative: [string, number][] = [
    ['übermorgen', 2], ['day after tomorrow', 2], ['heute', 0], ['today', 0], ['tonight', 0], ['tomorrow', 1], ['morgen', 1],
  ];
  for (const [word, n] of relative) {
    for (const m of line.matchAll(re(`${L}${word}${R}`))) {
      // „Guten Morgen“ ist ein Gruß, „morgens“ fängt `R` ab
      if (word === 'morgen' && /guten\s+$/i.test(line.slice(0, m.index))) continue;
      add(m, { day: addDays(ref, n), explicitYear: false });
    }
  }
  if (hits.length) return hits.sort((a, b) => a.start - b.start);
  for (const m of line.matchAll(re(`${L}(nächsten?\\s+|kommenden?\\s+|diesen?\\s+|am\\s+|next\\s+|this\\s+|on\\s+)?(${WEEKDAY})${R}`))) {
    // „jeden Montag“, „montags“ (fängt `R` ab): wiederkehrend, kein einzelner Termin
    if (/(jeden|jede|every)\s+$/i.test(line.slice(0, m.index))) continue;
    const wd = WEEKDAYS.find(([w]) => w === m[2].toLowerCase())![1];
    const ahead = (wd - ref.getDay() + 7) % 7 || 7;
    add(m, { day: addDays(ref, ahead), explicitYear: false });
  }
  return hits.sort((a, b) => a.start - b.start);
}

/** Uhrzeit (Minuten seit Mitternacht) aus Stunde, Minute und Zusatz */
function clock(h: number, min: number, suffix: string | undefined, hint: { late: boolean; early: boolean; bare: boolean }): number | null {
  const s = (suffix ?? '').toLowerCase().replace(/\./g, '');
  // Nie eine unmögliche Uhrzeit (Maria Arkadieff, 2026-12-30: „30:00“ im Feld): 24 Uhr und mehr gibt es nicht
  if (h > 23 || min > 59) return null;
  if (s === 'pm' && h < 12) h += 12;
  else if (s === 'am' && h === 12) h = 0;
  else if (!s.startsWith('a') && !s.startsWith('p')) {
    if (hint.late && h < 12) h += 12;
    // „um 7“ ohne Zusatz ist abends; mit „morgens“ bleibt es früh (wie die festen Sätze beim Sprechen)
    else if (hint.bare && !hint.early && h >= 1 && h <= 7) h += 12;
  }
  return h * 60 + min;
}

/** Uhrzeiten einer Zeile (ohne die Stellen der Tage) */
export function timesIn(text: string): TimeHit[] {
  // Französisch „13h30“, „13 h 30“: wie „13:30“, gleich lang, damit die Stellen zu den Tagen passen
  const line = text.replace(/(?<![\p{L}\d])(\d{1,2})(\s?h\s?)(\d{2})(?![\p{L}\d])/giu, (all, h: string, _sep: string, min: string) => `${h}:${min}`.padEnd(all.length, ' '));
  const late = lateIn(line);
  const early = earlyIn(line);
  const hits: TimeHit[] = [];
  const add = (start: number, end: number, t: Omit<TimeHit, 'start' | 'end'>) => {
    if (hits.some((h) => start < h.end && end > h.start)) return;
    if (t.at === null || t.until === null) return;
    hits.push({ start, end, ...t });
  };
  const N = '(\\d{1,2})(?:[:.](\\d{2}))?';
  const SUF = '\\s*(uhr|h|a\\.?m\\.?|p\\.?m\\.?)?';
  // 19–21 Uhr · 19:00 - 21:30 · von 7 bis 9 pm · from 7 to 9pm
  for (const m of line.matchAll(re(`${L}(von\\s+|from\\s+|um\\s+|ab\\s+)?${N}${SUF}\\s*(?:-|–|—|bis|to|until|till)\\s*${N}${SUF}${R}`))) {
    const marked = !!(m[1] || m[3] || m[4] || m[6] || m[7]);
    if (!marked) continue;
    const suffix = m[7] ?? m[4];
    const at = clock(Number(m[2]), Number(m[3] ?? 0), m[4] ?? (m[7]?.match(/[ap]/i) ? m[7] : undefined), { late, early, bare: !m[3] && !m[4] });
    let until = clock(Number(m[5]), Number(m[6] ?? 0), suffix, { late, early, bare: !m[6] && !m[7] });
    // „19–21 Uhr“: Ende vor dem Anfang heißt meist dieselbe Tageshälfte („7 bis 9“ abends)
    if (at !== null && until !== null && until <= at && until + 720 > at) until += 720;
    add(m.index!, m.index! + m[0].length, { at: at ?? undefined, until: until ?? undefined });
  }
  // 19:30 · 19.30 Uhr · 19 Uhr · 19h · 7pm · 7:30 pm
  for (const m of line.matchAll(re(`${L}(um\\s+|ab\\s+|gegen\\s+|at\\s+|bis\\s+|until\\s+|by\\s+)?(\\d{1,2})(?:([:.])(\\d{2}))?\\s*(uhr|h|a\\.?m\\.?|p\\.?m\\.?)?${R}`))) {
    const [, pre, hRaw, sep, minRaw, suffix] = m;
    // Ohne Doppelpunkt, „Uhr“ oder „um“ ist eine Zahl keine Uhrzeit (Hausnummern, Preise)
    if (!suffix && sep !== ':' && !(pre && /um|at|gegen|ab/i.test(pre))) continue;
    if (sep === '.' && !suffix) continue;
    // „2h“ hinter „dauert“, „ca.“: eine Dauer
    if (suffix?.toLowerCase() === 'h' && /(dauert|ca\.?|etwa|für|for|lasts?)\s*$/i.test(line.slice(0, m.index))) continue;
    const value = clock(Number(hRaw), Number(minRaw ?? 0), suffix, { late, early, bare: !minRaw && !suffix });
    if (value === null) continue;
    const isUntil = !!pre && /bis|until|by/i.test(pre);
    add(m.index!, m.index! + m[0].length, isUntil ? { until: value } : { at: value });
  }
  // halb 8 · viertel nach 7 · viertel vor 8
  for (const m of line.matchAll(re(`${L}(um\\s+|ab\\s+|gegen\\s+)?(halb|viertel nach|viertel vor|dreiviertel)\\s+(\\d{1,2})${R}`))) {
    // „halb 8“ liegt in der Stunde davor: Die Tageshälfte richtet sich nach 7 (19:30), nicht nach 8
    const after = m[2] === 'viertel nach';
    const base = clock(Number(m[3]) - (after ? 0 : 1), 0, undefined, { late, early, bare: true });
    if (base === null) continue;
    const at = base + (after ? 15 : m[2] === 'halb' ? 30 : 45);
    add(m.index!, m.index! + m[0].length, { at });
  }
  return hits.sort((a, b) => a.start - b.start);
}

const PLACE_LABEL = /^\s*(?:📍|ort|wo|treffpunkt|adresse|location|where|venue|place|address)\s*[:：-]?\s*(.+)$/iu;
const PLACE_INLINE = /(?:📍\s*)([^\n]{3,80})/u;
const STREET = re(
  `([\\p{Lu}][\\p{L}.-]*(?:\\s+[\\p{Lu}][\\p{L}.-]*)*(?:straße|strasse|str\\.|weg|platz|allee|damm|ufer|gasse|ring|chaussee|markt|steig|street|st\\.|road|rd\\.|avenue|ave\\.)\\s*\\d+\\s?[a-z]?(?:\\s*,\\s*\\d{4,5}\\s+[\\p{Lu}][\\p{L}-]+)?)`,
  'u',
);

/** Füllwörter, die vom Titel weg kommen, wenn Tag und Uhrzeit fehlen */
const FILLER = re(`${L}(am|um|ab|von|vom|bis|den|on|at|from|until|uhr|gegen|nächsten?|kommenden?|diesen?|next|this|termin|date)${R}`);

/** Titel aus dem Rest der Zeile: Tag und Uhrzeit weg, Aufzählungszeichen und Satzzeichen am Rand weg */
function titleOf(line: string, spans: Span[]): string {
  let s = line;
  for (const sp of [...spans].sort((a, b) => b.start - a.start)) s = s.slice(0, sp.start) + ' ' + s.slice(sp.end);
  s = s
    .replace(URL_RE, ' ')
    .replace(re(`${L}(${SHORT_DAY}|${WEEKDAY})\\.?,?(?=\\s|$)`), ' ')
    .replace(FILLER, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s\-–—•*·:,;.|/>]+|[\s\-–—•*·:,;|/(]+$/gu, '')
    .replace(/\(\s*\)/g, '')
    .trim();
  if (s.length > 80) s = s.slice(0, 80).replace(/\s+\S*$/, '') + ' …';
  return s;
}

const GREETING = re(`^(hallo|hi|hey|hej|moin|servus|liebe[rs]?|guten (morgen|tag|abend)|hello|dear)${R}[^.!?\\n]*?[,!.:]\\s*`, 'iu');
const PREP = re(`\\s(?:in der|in dem|im|in|bei|beim|at|@)\\s+(?=[\\p{Lu}\\d])`, 'u');
/** Einladung ohne eigenes Thema („Treffen wir uns …?“, „Lass uns …“, „Sehen wir uns …“): Der Titel kommt aus dem Zweck */
const INVITE = re(`^\\s*(?:(?:treffen|sehen|hören|machen|gehen)\\s+wir\\s+uns|wollen\\s+wir|lass(?:t)?\\s+uns|let'?s|shall\\s+we)${R}`, 'iu');
/** Zweck am Ende: „… zum Kaffee“, „… zum Essen“, „… for coffee“ */
const PURPOSE = re(`\\s(?:zum|zur|auf\\s+(?:einen|ein|eine)|for(?:\\s+a)?)\\s+(\\p{L}[\\p{L}-]*)\\s*[.!?]?\\s*$`, 'iu');
/** Gruß am Schluss mit Namen: „LG Sam“, „Liebe Grüße, Ali“, „Cheers, Mira“ */
const SIGNATURE = re(`(?:^|\\s)(?:lg|vg|liebe\\s+grüße|viele\\s+grüße|grüße|gruß|bis\\s+dann|cheers|best|xx|xoxo)[,!.:]?\\s+(\\p{Lu}[\\p{L}-]{1,20})\\s*[.!]?\\s*$`, 'iu');

/** Wer schreibt: Kopfzeile, sonst der Gruß am Schluss */
function writerOf(message: string): string | undefined {
  return senderOf(message) ?? message.trim().match(SIGNATURE)?.[1];
}

/**
 * Titel und Ort aus der Zeile eines Termins: nur der Satz mit dem Tag, ohne Gruß; was nach „in der“, „im“, „bei“
 * steht, ist der Ort („Elternabend in der Aula, Schillerstraße 12“ → „Elternabend“, Ort „Aula, Schillerstraße 12“).
 */
function splitTitle(line: string, spans: Span[], writer?: string): { title: string; place?: string } {
  // Satz mit dem ersten Tag oder der ersten Uhrzeit
  const at = spans.length ? Math.min(...spans.map((sp) => sp.start)) : 0;
  // Satzende, aber nicht nach Abkürzungen („Dr. Weber“, „Str. 5“) oder einzelnen Buchstaben
  const bounds = [...line.matchAll(/(?<!(?:^|[\s(])(?:[dD]r|[pP]rof|[hH]r|[fF]r|[sS]tr?|[nN]r|ca|bzw|vgl|[mM]rs?|[mM]s|[jJ]r|[sS]r|\p{L}))[.!?](?=\s+\p{Lu})/gu)].map((m) => m.index! + 1)
    // Der Punkt eines Datums („9.1. Konzert“) beendet keinen Satz
    .filter((b) => !spans.some((sp) => b > sp.start && b <= sp.end));
  const from = Math.max(0, ...bounds.filter((b) => b <= at));
  const to = Math.min(line.length, ...bounds.filter((b) => b > at));
  const local = spans.filter((sp) => sp.start >= from && sp.end <= to).map((sp) => ({ start: sp.start - from, end: sp.end - from }));
  let sentence = line.slice(from, to);
  for (const sp of [...local].sort((a, b) => b.start - a.start)) sentence = sentence.slice(0, sp.start) + ' '.repeat(sp.end - sp.start) + sentence.slice(sp.end);
  sentence = sentence.replace(GREETING, (g) => ' '.repeat(g.length));
  // Einladung ohne Thema: Zweck („zum Kaffee“) wird der Titel, mit wem, wenn bekannt („Kaffee mit Sam“)
  const invite = INVITE.test(sentence.replace(/^\s+/, ''));
  const purpose = invite ? sentence.match(PURPOSE) : null;
  if (purpose?.index !== undefined) sentence = sentence.slice(0, purpose.index);
  const topic = invite ? upperFirst(purpose?.[1] ?? 'Treffen') + (writer ? ` mit ${writer}` : '') : undefined;
  const prep = sentence.match(PREP);
  if (prep && prep.index !== undefined) {
    const before = topic ?? titleOf(sentence.slice(0, prep.index), []);
    // Ort bis zum Satzende; nach einem Komma nur weiter, wenn eine Adresse folgt
    // Ein klein geschriebenes Wort beendet den Ort („bei Ali was essen“ → „Ali“), außer Artikel und Verbindungen
    const rest = sentence
      .slice(prep.index + prep[0].length)
      .replace(/[.!?]\s*$/, '')
      .replace(/\s+(?!(?:der|die|das|des|dem|den|am|an|von|vom|zum|zur|und|de|la|le|of|the)(?:\s|$))\p{Ll}[^,]*$/u, '');
    const parts = rest.split(/,\s*/);
    const kept = [parts[0], ...parts.slice(1).filter((x, i) => i === 0 && STREET.test(x))];
    const place = titleOf(kept.join(', '), []);
    if (meaningful(before)) return { title: before, ...(meaningful(place) ? { place } : {}) };
  }
  return { title: topic ?? titleOf(sentence, []) };
}

const meaningful = (s: string) => (s.match(/\p{L}/gu) ?? []).length >= 3;
const upperFirst = (s: string) => s.charAt(0).toLocaleUpperCase() + s.slice(1);

/** Ort aus einer Zeile: „Ort: …“, „📍 …“ oder eine Adresse mit Hausnummer */
function placeIn(line: string): string | undefined {
  const label = line.match(PLACE_LABEL);
  if (label && meaningful(label[1])) return label[1].replace(URL_RE, '').trim().replace(/[,;]$/, '') || undefined;
  const pin = line.match(PLACE_INLINE);
  if (pin) return pin[1].replace(URL_RE, '').trim() || undefined;
  return line.match(STREET)?.[1];
}

/** Ort in Klammern am Satzende: „um 10:00 (Kosmos)“; nur mit großem Anfangsbuchstaben, keine Uhrzeit darin */
const PAREN_PLACE = re(`\\((\\p{Lu}[^()\\n]{1,60})\\)\\s*[.!?]?\\s*$`, 'u');

/**
 * Vorschlag für eine Nachricht ohne Tag mit genau einer Uhrzeit: Tag ist der Bezugstag, wenn die Uhrzeit dort noch
 * kommt, sonst der Tag danach. Ort aus „Ort:“, einer Adresse, Klammern oder „im …“, „bei …“.
 */
function guessOf(text: string, ref: Date, now: Date, writer?: string): FoundEvent | undefined {
  const lines = text.split('\n').filter((l) => l.trim());
  const hits = lines.flatMap((line) => timesIn(line.replace(URL_RE, (u) => ' '.repeat(u.length))).map((h) => ({ line, h })));
  const atTimes = new Set(hits.map(({ h }) => h.at).filter((a) => a !== undefined));
  if (atTimes.size !== 1) return undefined;
  const { line, h } = hits.find(({ h }) => h.at !== undefined)!;
  const at = h.at!;
  const base = dayOnly(ref) > dayOnly(now) ? dayOnly(ref) : dayOnly(now);
  const sameDay = isoDay(base) === isoDay(now) ? now.getHours() * 60 + now.getMinutes() < at : true;
  const day = sameDay ? base : addDays(base, 1);
  const paren = line.match(PAREN_PLACE);
  const cut = paren?.index !== undefined ? line.slice(0, paren.index) : line;
  const split = splitTitle(cut, timesIn(cut), writer);
  const place = lines.map(placeIn).find(Boolean) ?? paren?.[1].trim() ?? split.place;
  const until = h.until !== undefined ? { untilTime: hhmm(h.until) } : {};
  return { title: writer ? `Treffen mit ${writer}` : 'Treffen', onDate: isoDay(day), atTime: hhmm(at), ...until, ...(place ? { place } : {}), text };
}

/** Kopfzeilen kopierter Nachrichten weg; ihr jüngstes Datum ist der Bezug für „morgen“ und Wochentage */
function stripHeaders(message: string, now: Date): { text: string; ref: Date } {
  let ref: Date | null = null;
  const lines = message.replace(/\r\n?/g, '\n').replace(/[\u00a0\u202f]/g, ' ').split('\n');
  const out: string[] = [];
  for (const line of lines) {
    let rest = line;
    for (const h of HEADERS) {
      const m = rest.match(h);
      if (!m) continue;
      const y = Number(m[3].length === 2 ? `20${m[3]}` : m[3]);
      // 29/12/2026 und 12/29/2026: Was kein Monat sein kann, ist der Tag
      const [d, mo] = Number(m[2]) > 12 ? [Number(m[2]), Number(m[1])] : [Number(m[1]), Number(m[2])];
      const at = new Date(y, mo - 1, d);
      if (!Number.isNaN(at.getTime()) && at <= now && (!ref || at > ref)) ref = at;
      rest = rest.slice(m[0].length);
      break;
    }
    out.push(rest);
  }
  return { text: out.join('\n').trim(), ref: ref ?? now };
}

/**
 * Alle Termine einer Nachricht. Je Zeile mit Tag ein Termin (mehrere Tage in einer Zeile: je einer); Uhrzeit aus
 * derselben Zeile, sonst aus der nächsten Zeile ohne eigenen Tag, sonst die eine Uhrzeit des Absatzes. Titel aus dem
 * Rest der Zeile, sonst aus der ersten Zeile des Absatzes oder der Nachricht ohne Tag.
 */
/**
 * Wer die Nachricht geschrieben hat, aus der Kopfzeile kopierter Nachrichten („[29.12.26, 21:02] Esra: …“,
 * „Esra, [29.12.2026 21:15]“). Ohne Kopfzeile, etwa beim Teilen einer einzelnen Nachricht, `undefined`.
 */
export function senderOf(message: string): string | undefined {
  for (const line of message.replace(/\r\n?/g, '\n').replace(/[\u00a0\u202f]/g, ' ').split('\n')) {
    const [whatsapp, android, telegram] = HEADERS.map((h) => line.match(h));
    const name = (whatsapp ?? android)?.[6]?.replace(/:\s*$/, '') ?? telegram?.[0].split(', [')[0];
    if (name?.trim()) return name.trim();
  }
  return undefined;
}

export function findEvents(message: string, now: Date = new Date()): Found {
  const { text, ref } = stripHeaders(message, now);
  const today = isoDay(now);
  const writer = writerOf(message);
  const blocks = text.split(/\n\s*\n/).map((b) => b.split('\n').filter((l) => l.trim()));
  const firstHeader = text.split('\n').find((l) => l.trim() && !datesIn(l, ref).length && meaningful(titleOf(l, timesIn(l))));
  const all: FoundEvent[] = [];
  const blockTexts: string[] = [];
  for (const lines of blocks) {
    if (!lines.length) continue;
    const blockText = lines.join('\n').trim();
    const rows = lines.map((line) => {
      const dates = datesIn(line, ref);
      // Uhrzeiten nur außerhalb der Tage („3.1.2027“ enthält keine Uhrzeit) und außerhalb von Links
      let masked = line.replace(URL_RE, (u) => ' '.repeat(u.length));
      for (const d of dates) masked = masked.slice(0, d.start) + ' '.repeat(d.end - d.start) + masked.slice(d.end);
      return { line, dates, times: timesIn(masked), place: placeIn(line), links: line.match(URL_RE) ?? [] };
    });
    const blockTimes = rows.flatMap((r) => r.times);
    const blockPlace = rows.find((r) => r.place)?.place;
    const blockLink = rows.find((r) => r.links.length)?.links[0];
    const header = rows.find((r) => !r.dates.length && !r.place && meaningful(titleOf(r.line, r.times)));
    const dated = rows.filter((r) => r.dates.some((d) => !d.range));
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const days = row.dates.filter((d) => !d.range);
      if (!days.length) continue;
      const next = rows[i + 1];
      const time =
        row.times[0] ??
        (next && !next.dates.length ? next.times[0] : undefined) ??
        (dated.length === 1 && blockTimes.length === 1 ? blockTimes[0] : undefined);
      const split = splitTitle(row.line, [...row.dates, ...row.times], writer);
      const own = split.title;
      const title = meaningful(own) ? own : header ? titleOf(header.line, header.times) : firstHeader ? titleOf(firstHeader, timesIn(firstHeader)) : '';
      // Eine Adresse oder ein „Ort:“ geht vor; sonst der Ort aus dem Satz
      const said = meaningful(own) ? split.place : undefined;
      const place = said && (!(row.place ?? blockPlace) || said.includes((row.place ?? blockPlace)!)) ? said : (row.place ?? blockPlace);
      for (const d of days) {
        all.push({
          title: upperFirst(title || 'Termin'),
          onDate: isoDay(d.day),
          ...(time?.at !== undefined ? { atTime: hhmm(time.at) } : {}),
          ...(time?.until !== undefined ? { untilTime: hhmm(time.until) } : {}),
          ...(place ? { place } : {}),
          ...((row.links[0] ?? blockLink) ? { link: row.links[0] ?? blockLink } : {}),
          text: dated.length > 1 ? row.line.trim() : blockText,
        });
        blockTexts.push(blockText);
      }
    }
  }
  // Doppelte (dieselbe Zeit, derselbe Titel) nur einmal
  const seen = new Set<string>();
  const unique = all.filter((e) => {
    const key = `${e.onDate} ${e.atTime ?? ''} ${e.title.toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const events = unique.filter((e) => e.onDate >= today);
  // Ein Termin: die ganze Nachricht als Beschreibung
  if (events.length === 1) events[0] = { ...events[0], text };
  const past = unique.length - events.length;
  const guess = !unique.length ? guessOf(text, ref, now, writer) : undefined;
  return { events, past, ...(guess ? { guess } : {}) };
}

/**
 * Prüft einen Vorschlag eines Modells (Apples Modell auf dem Gerät) mit denselben Regeln wie die feste Deutung: Tag
 * gültig und nicht vorbei, Uhrzeit gültig, Titel vorhanden. Alles andere fällt weg.
 */
export function checkFound(guess: Partial<FoundEvent>[], message: string, now: Date = new Date()): FoundEvent[] {
  const today = isoDay(now);
  const time = (s?: string) => (s && /^([01]\d|2[0-3]):[0-5]\d$/.test(s) ? s : undefined);
  return guess.flatMap((g) => {
    if (!g.onDate || !/^\d{4}-\d{2}-\d{2}$/.test(g.onDate) || g.onDate < today) return [];
    const d = new Date(`${g.onDate}T12:00:00`);
    if (Number.isNaN(d.getTime()) || isoDay(d) !== g.onDate) return [];
    const title = (g.title ?? '').trim().slice(0, 80);
    if (!meaningful(title)) return [];
    const atTime = time(g.atTime);
    const untilTime = time(g.untilTime);
    return [{ title: upperFirst(title), onDate: g.onDate, ...(atTime ? { atTime } : {}), ...(untilTime ? { untilTime } : {}), ...(g.place?.trim() ? { place: g.place.trim() } : {}), ...(g.link && /^https?:\/\//.test(g.link) ? { link: g.link } : {}), text: message.trim() }];
  });
}

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const hhmmOf = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/**
 * Ende nach geänderter Uhrzeit: Die Dauer wandert mit; ohne genanntes Ende bleibt es leer, nie über Mitternacht
 * (Maria Arkadieff, 2026-12-30: gespeichert „von 13:30 bis 23:59“, das Ende stammte aus der falsch gelesenen Zeit)
 */
export function untilAfter(guess: Pick<FoundEvent, 'atTime' | 'untilTime'>, at: string): string | undefined {
  if (!guess.untilTime) return undefined;
  if (!guess.atTime || !HHMM.test(guess.atTime) || !HHMM.test(guess.untilTime) || !HHMM.test(at)) return undefined;
  const length = minutes(guess.untilTime) - minutes(guess.atTime);
  const end = minutes(at) + length;
  return length > 0 && end < 24 * 60 ? hhmmOf(end) : undefined;
}
