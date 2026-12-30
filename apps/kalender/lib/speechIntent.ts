/**
 * Was ein gesprochener Satz am Kalender ändern soll (Maria Arkadieff, 2026-12-29, Testfassung „Sprechen“). Feste
 * Sätze, auf dem Handy gedeutet, nichts verlässt das Gerät: verschieben, anlegen, absagen, abhaken. Versteht die Deutung
 * einen Satz nicht sicher, sagt sie es und ändert nichts.
 *
 * Freiere Sätze deutet auf neueren iPhones Apples Modell auf dem Gerät (`checkGuess`, `inTurn`). Später kann Claude freie Sätze deuten (Korrekturen, andere Sprachen). Dafür gibt es `Interpreter`: dieselbe Frage,
 * dieselbe Antwortform. Ob Sätze dafür an Anthropic gehen dürfen, hat Maria noch nicht entschieden; bis dahin gilt nur
 * `interpretLocally`.
 *
 * Reine Logik ohne React Native, getestet in tests/speechIntent.test.ts.
 */

import { MODEL_INSTRUCTIONS } from './speechPrompt';

/** Ein Eintrag, den ein Satz meinen kann */
export type Candidate = {
  id: string;
  title: string;
  /** Einmalig: Tag „JJJJ-MM-TT“; fehlt bei Aufgaben ohne Datum und bei Wiederkehrendem */
  onDate?: string;
  atTime?: string;
  untilTime?: string;
  /** Habit oder feste Tage: lässt sich abhaken, aber nicht per Sprache verschieben oder absagen */
  repeating?: boolean;
  /** Aus Google und Co.: nur zum Lesen */
  readOnly?: boolean;
};

export type Intent =
  | { kind: 'move'; id: string; title: string; onDate: string; atTime: string; untilTime: string | null }
  | { kind: 'create'; title: string; onDate: string; atTime: string | null; untilTime: string | null }
  | { kind: 'cancel'; id: string; title: string }
  | { kind: 'done'; id: string; title: string }
  /** `open`: der Satz selbst war nicht zu deuten; nur dann darf eine zweite Deutung es versuchen (nicht bei „Meinst Du …?“) */
  | { kind: 'unclear'; why: string; vars?: Record<string, string>; example?: boolean; open?: boolean };

export type Interpreter = (said: string, candidates: Candidate[], now: Date) => Promise<Intent>;

export const EXAMPLE = 'Sag zum Beispiel „Yoga auf 18 Uhr“, „Zahnarzt absagen“ oder „Neuer Termin Friseur morgen um 10“.';

/** Zahlwörter, wie die Erkennung sie manchmal statt Ziffern schreibt */
const NUMBERS: Record<string, number> = {
  null: 0, eins: 1, ein: 1, eine: 1, einer: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10,
  elf: 11, zwölf: 12, dreizehn: 13, vierzehn: 14, fünfzehn: 15, sechzehn: 16, siebzehn: 17, achtzehn: 18, neunzehn: 19,
  zwanzig: 20, einundzwanzig: 21, zweiundzwanzig: 22, dreiundzwanzig: 23, vierundzwanzig: 24, dreißig: 30, fünfundvierzig: 45,
};
/** Vergangenes: berichtet, legt nichts an */
const PAST = /\b(war|waren|hab|habe|hatte|gewesen|schon)\b/;
const MONTHS = ['januar', 'februar', 'märz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember'];
const WEEKDAYS = ['sonntag', 'montag', 'dienstag', 'mittwoch', 'donnerstag', 'freitag', 'samstag'];

const pad = (n: number) => String(n).padStart(2, '0');
const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hhmm = (m: number) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const minutesOf = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

/** Kleinbuchstaben, Satzzeichen weg, Zahlwörter als Ziffern */
export function normalize(said: string): string {
  return said
    .toLowerCase()
    .replace(/[„“"'.,!?;]/g, ' ')
    // Die Erkennung schreibt Befehl und Namen manchmal zusammen („Verschieb-Yoga“, „Neuer Terminfriseur“, Test 30.12.)
    .replace(/-/g, ' ')
    .replace(/\b(neue[rnms]? )(termin|aufgabe|eintrag)(?=[a-zäöüß]{3,})/g, '$1$2 ')
    .replace(/(\d{1,2})[.:](\d{2})\b/g, '$1:$2')
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => (w in NUMBERS && w !== 'ein' && w !== 'eine' && w !== 'einer' ? String(NUMBERS[w]) : w))
    .join(' ');
}

/** Uhrzeit im Satz in Minuten seit Mitternacht; `null` ohne Uhrzeit */
export function timeIn(s: string): number | null {
  const early = /\b(früh|morgens|vormittags|in der früh)\b/.test(s);
  const late = /\b(abends|nachmittags|abend|nachmittag)\b/.test(s);
  const hour = (h: number) => (late && h < 12 ? h + 12 : !early && h >= 1 && h <= 7 ? h + 12 : h);
  let m = s.match(/\b(\d{1,2}):(\d{2})\b/);
  if (m) return hour(Number(m[1])) * 60 + Number(m[2]);
  m = s.match(/\bhalb (\d{1,2})\b/);
  if (m) return (hour(Number(m[1])) - 1) * 60 + 30;
  m = s.match(/\bviertel nach (\d{1,2})\b/);
  if (m) return hour(Number(m[1])) * 60 + 15;
  m = s.match(/\bviertel vor (\d{1,2})\b/);
  if (m) return hour(Number(m[1])) * 60 - 15;
  m = s.match(/\b(\d{1,2}) uhr( (\d{1,2}))?\b/);
  if (m) return hour(Number(m[1])) * 60 + (m[3] ? Number(m[3]) : 0);
  m = s.match(/\b(?:um|auf|gegen|ab) (\d{1,2})\b(?! (?:minuten|stunden?|tage?n?))/);
  if (m && Number(m[1]) <= 24) return hour(Number(m[1])) * 60;
  return null;
}

/** Tag im Satz; `null` ohne Tag */
export function dayIn(s: string, now: Date): string | null {
  // `\b` kennt kein „ü“, darum Leerzeichen als Grenze
  if (/(^| )übermorgen( |$)/.test(s)) return isoDay(addDays(now, 2));
  // „morgen früh“ ist ein Tag, „morgens“ nicht
  if (/(^| )morgen( |$)/.test(s)) return isoDay(addDays(now, 1));
  if (/\bheute\b/.test(s)) return isoDay(now);
  for (let i = 0; i < 7; i++) {
    if (new RegExp(`\\b${WEEKDAYS[i]}s?\\b`).test(s)) {
      const ahead = (i - now.getDay() + 7) % 7 || 7;
      return isoDay(addDays(now, ahead));
    }
  }
  const m = s.match(new RegExp(`(?:^| )(?:am |zum |den )?(\\d{1,2})(?: (\\d{1,2}|${MONTHS.join('|')}))(?= |$)|\\bam (\\d{1,2})\\b`));
  if (m) {
    const day = Number(m[1] ?? m[3]);
    const named = m[2] ? MONTHS.indexOf(m[2]) : -1;
    const month = named >= 0 ? named : m[2] ? Number(m[2]) - 1 : now.getMonth();
    let d = new Date(now.getFullYear(), month, day);
    if (d < new Date(now.getFullYear(), now.getMonth(), now.getDate())) d = new Date(now.getFullYear() + (m[2] ? 1 : 0), month + (m[2] ? 0 : 1), day);
    if (day >= 1 && day <= 31 && month >= 0 && month <= 11) return isoDay(d);
  }
  return null;
}

/** Verschiebung um eine Spanne: „eine Stunde später“, „30 Minuten früher“ */
function shiftIn(s: string): number | null {
  const m = s.match(/\b(?:um )?(\d{1,3}|eine?|halbe?)\s*(minuten?|stunden?|halbe stunde)\s+(später|früher|nach hinten|nach vorne)\b/);
  if (!m) return null;
  const n = m[1] === 'halbe' || m[1] === 'halb' ? 0.5 : m[1] === 'ein' || m[1] === 'eine' ? 1 : Number(m[1]);
  const minutes = m[2].startsWith('stunde') ? n * 60 : m[2] === 'halbe stunde' ? 30 : n;
  return /früher|vorne/.test(m[3]) ? -minutes : minutes;
}

/** Wörter eines Titels, die im Satz vorkommen müssen (ohne Füllwörter) */
const words = (title: string) =>
  normalize(title)
    .split(' ')
    .filter((w) => w.length > 2 && !['mit', 'und', 'der', 'die', 'das', 'den', 'dem', 'beim', 'zum', 'zur', 'von'].includes(w));

/** Passt der Titel zum Satz? Kleine Abweichungen der Erkennung (Endungen) zählen mit */
function mentions(s: string, title: string): number {
  const said = s.split(' ');
  const parts = words(title);
  if (!parts.length) return 0;
  const hit = parts.filter((w) => said.some((x) => x === w || (w.length >= 5 && x.length >= 5 && (x.startsWith(w.slice(0, -1)) || w.startsWith(x.slice(0, -1))))));
  return hit.length / parts.length;
}

/** Jedes Wort des Titels steht genau so im Satz, nicht nur ähnlich */
const exactly = (s: string, title: string) => {
  const said = s.split(' ');
  return words(title).every((w) => said.includes(w));
};

/** Welcher Eintrag gemeint ist: der mit den meisten passenden Wörtern; bei Gleichstand der zeitlich nächste */
function pick(s: string, candidates: Candidate[], now: Date): { one: Candidate; exact: boolean } | { many: Candidate[] } | null {
  const scored = candidates.map((c) => ({ c, score: mentions(s, c.title) })).filter((x) => x.score >= 0.5);
  if (!scored.length) return null;
  const best = Math.max(...scored.map((x) => x.score));
  const top = scored.filter((x) => x.score === best).map((x) => x.c);
  if (top.length === 1) return { one: top[0], exact: best === 1 && exactly(s, top[0].title) };
  // Derselbe Titel mehrmals (Yoga jede Woche einzeln eingetragen): der nächste ab heute
  const today = isoDay(now);
  const ahead = top.filter((c) => c.onDate && c.onDate >= today).sort((a, b) => `${a.onDate}${a.atTime ?? ''}`.localeCompare(`${b.onDate}${b.atTime ?? ''}`));
  const sameTitle = new Set(top.map((c) => normalize(c.title))).size === 1;
  if (sameTitle && ahead.length) return { one: ahead[0], exact: best === 1 && exactly(s, ahead[0].title) };
  return { many: top };
}

const CREATE = /\b(neue[rnms]? (termin|aufgabe|eintrag)|trag\w* .*\bein\b|leg\w* .*\ban\b|erinner\w* mich)\b/;
const CANCEL = /\b(sag\w* .*\bab\b|absagen|abgesagt|streich\w*|lösch\w*|fällt (aus|weg)|entfällt|cancel\w*)\b/;
const DONE = /\b(erledigt|hak\w* .*\bab\b|abhaken|abgehakt|geschafft|gemacht)\b/;
/**
 * Ändern nur mit ausdrücklichem Wort (Test Maria Arkadieff, 2026-12-30: „Am 31. Dezember, Larissa gegen 13 Uhr, ich
 * koche Reis mit Kokosnuss“ verschob „Larisa Blumentöpfe“). Ein Tag, eine Uhrzeit oder ein ähnlicher Name allein
 * ändern nie etwas Vorhandenes; ohne Befehlswort, aber mit Tag oder Uhrzeit entsteht ein neuer Eintrag.
 */
const MOVE = /\b(verschieb\w*|verleg\w*|versetz\w*|umleg\w*|änder\w*|später|früher|nach hinten|nach vorne|auf (heute|morgen|übermorgen|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|\d+))\b|(^| )(auf|statt) übermorgen( |$)/;

/** Füllwörter, Tag und Uhrzeit, die nicht in den Titel gehören */
const NOT_TITLE = new RegExp(
  [
    'neue[rnms]?', 'termin', 'aufgabe', 'eintrag', 'trag\\w*', 'leg\\w*', 'erinner\\w*', 'mich', 'bitte', 'ein', 'eine', 'einen',
    'an', 'für', 'am', 'um', 'ab', 'gegen', 'uhr', 'heute', 'morgen', 'früh', 'morgens', 'vormittags',
    'nachmittags', 'abends', 'abend', 'nachmittag', 'halb', 'viertel', 'nach', 'vor', 'nächste[nrs]?', 'diese[nrs]?', 'kommende[nrs]?',
    'im kalender', 'in den kalender', ...MONTHS, ...WEEKDAYS.map((d) => `${d}s?`),
  ].map((w) => `(?<![\\p{L}\\d])(?:${w})(?![\\p{L}\\d])`).join('|'),
  'giu',
);

/**
 * Was vom Satz als Titel übrig bleibt, wenn Befehl, Tag und Uhrzeit weg sind. Aus dem Satz, wie er erkannt wurde:
 * Groß- und Kleinschreibung und Kommas bleiben („Larissa, ich koche Reis mit Kokosnuss“).
 */
function titleOf(said: string): string {
  const rest = said
    .replace(/[„“"!?;]/g, ' ')
    .replace(/(\d{1,2})[.:](\d{2})\b/g, ' ')
    .replace(/\b(neue[rnms]? )(termin|aufgabe|eintrag)(?=[a-zäöüß]{3,})/gi, '$1$2 ')
    .replace(new RegExp(CREATE.source, 'gi'), ' ')
    .replace(/(^|\s)übermorgen(?=\s|[,.]|$)/giu, ' ')
    .replace(NOT_TITLE, ' ')
    .replace(/(?<![\p{L}])\d{1,2}\.?(?![\p{L}\d])/gu, ' ')
    .replace(/-/g, ' ')
    // Was vom Weglassen bleibt: doppelte Kommas, Komma am Anfang, Punkt am Ende
    .replace(/\s+([,.])/g, '$1')
    .replace(/([,.])(\s*[,.])+/g, '$1')
    .replace(/^[\s,.]+|[\s,.]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return rest ? rest[0].toUpperCase() + rest.slice(1) : '';
}

/** Neuer Eintrag aus dem Satz: Titel, Tag (sonst heute), Uhrzeit mit einer Stunde Dauer */
function createFrom(said: string, s: string, now: Date): Intent {
  const title = titleOf(said);
  if (!title) return { kind: 'unclear', why: 'Wie soll der neue Termin heißen? Sag zum Beispiel „Neuer Termin Friseur morgen um 10“.', open: true };
  const at = timeIn(s);
  const onDate = dayIn(s, now) ?? isoDay(now);
  return { kind: 'create', title, onDate, atTime: at === null ? null : hhmm(at), untilTime: at === null ? null : hhmm(Math.min(24 * 60 - 1, at + 60)) };
}

/** Deutung auf dem Handy, nur feste Sätze */
export function interpretLocally(said: string, candidates: Candidate[], now: Date): Intent {
  const s = normalize(said);
  if (!s) return { kind: 'unclear', why: 'Das System konnte in Deinem Satz nichts erkennen.', example: true, open: true };

  if (CREATE.test(s)) return createFrom(said, s, now);

  const kind = CANCEL.test(s) ? 'cancel' : DONE.test(s) ? 'done' : MOVE.test(s) ? 'move' : null;
  // Ohne Befehlswort: mit Tag oder Uhrzeit ein neuer Eintrag, sonst nachfragen. Was schon war („Ich war heute
  // schon joggen“), ist kein neuer Termin; das deutet, wenn vorhanden, das Modell auf dem Gerät.
  if (!kind) {
    const fresh = !PAST.test(s) && (timeIn(s) !== null || dayIn(s, now) !== null);
    return fresh ? createFrom(said, s, now) : { kind: 'unclear', why: 'Was soll sich ändern?', example: true, open: true };
  }

  const found = pick(s, candidates, now);
  if (!found) return { kind: 'unclear', why: 'Welchen Termin meinst Du? Das System findet keinen passenden.', example: true, open: true };
  if ('many' in found) {
    const names = [...new Set(found.many.map((c) => `„${c.title}“`))].slice(0, 3).join(', ');
    return { kind: 'unclear', why: 'Meinst Du {names}? Sag den Namen bitte genauer.', vars: { names } };
  }
  const c = found.one;
  if (c.readOnly) return { kind: 'unclear', why: '„{title}“ kommt aus einem verbundenen Kalender. Diesen Termin kann die App hier nicht ändern.', vars: { title: c.title } };
  // Nur ein Teil des Namens passt (oder ähnlich geschrieben): erst nachfragen, nichts ändern
  if (!found.exact) return { kind: 'unclear', why: 'Meinst Du „{title}“? Sag den Namen bitte so, wie er im Kalender steht.', vars: { title: c.title } };

  if (kind === 'done') return { kind: 'done', id: c.id, title: c.title };
  if (c.repeating) return { kind: 'unclear', why: '„{title}“ wiederholt sich. Das änderst Du bitte im Eintrag selbst, abhaken geht per Sprache.', vars: { title: c.title } };
  if (kind === 'cancel') return { kind: 'cancel', id: c.id, title: c.title };

  // Verschieben: neuer Tag und/oder neue Uhrzeit, die Dauer bleibt
  const shift = shiftIn(s);
  const at = timeIn(s);
  const onDay = dayIn(s, now);
  const length = c.atTime && c.untilTime ? minutesOf(c.untilTime) - minutesOf(c.atTime) : null;
  let start: number | null = null;
  if (shift !== null && c.atTime) start = minutesOf(c.atTime) + shift;
  else if (at !== null) start = at;
  else if (c.atTime) start = minutesOf(c.atTime);
  if (start === null) return { kind: 'unclear', why: 'Um wie viel Uhr soll „{title}“ sein? Sag zum Beispiel „{title} auf 18 Uhr“.', vars: { title: c.title } };
  if (start < 0 || start >= 24 * 60) return { kind: 'unclear', why: 'Das ginge über Mitternacht hinaus. Sag bitte eine Uhrzeit dazu.' };
  const onDate = onDay ?? c.onDate ?? isoDay(now);
  const until = length && length > 0 ? hhmm(Math.min(24 * 60 - 1, start + length)) : null;
  if (onDate === c.onDate && hhmm(start) === c.atTime) return { kind: 'unclear', why: '„{title}“ ist schon um {time}. Was soll sich ändern?', vars: { title: c.title, time: c.atTime ?? '' } };
  return { kind: 'move', id: c.id, title: c.title, onDate, atTime: hhmm(start), untilTime: until };
}

export const localInterpreter: Interpreter = async (said, candidates, now) => interpretLocally(said, candidates, now);

/**
 * Antwort eines Sprachmodells auf dem Gerät (Apple, ab iOS 26): roh, noch nicht geprüft. `entry` ist die Nummer in der
 * Liste aus `promptFor`, -1 für keinen Eintrag. Leere Felder heißen „bleibt“.
 */
export type Guess = { kind: string; entry: number; title: string; onDate: string; atTime: string };

/** Höchstens so viele Einträge gehen ans Modell (Apples Modell hat ein kleines Fenster) */
const MODEL_CANDIDATES = 40;

/** Welche Einträge das Modell sieht: zuerst die nächsten Termine, dann Aufgaben und Wiederkehrendes */
export function shortlist(candidates: Candidate[], now: Date): Candidate[] {
  const today = isoDay(now);
  const dated = candidates.filter((c) => c.onDate && c.onDate >= today).sort((a, b) => (a.onDate! + (a.atTime ?? '')).localeCompare(b.onDate! + (b.atTime ?? '')));
  const rest = candidates.filter((c) => !c.onDate);
  return [...dated, ...rest].slice(0, MODEL_CANDIDATES);
}

/** Anweisung und Frage für das Modell auf dem Gerät; die Liste ist `shortlist` in derselben Reihenfolge */
export function promptFor(said: string, list: Candidate[], now: Date): { instructions: string; prompt: string } {
  const instructions = MODEL_INSTRUCTIONS;
  const rows = list.map((c, i) => `${i}: ${c.title}${c.onDate ? `, ${c.onDate}` : ''}${c.atTime ? ` ${c.atTime}` : ''}${c.untilTime ? `–${c.untilTime}` : ''}`);
  const prompt = `Heute ist ${WEEKDAYS[now.getDay()]}, ${isoDay(now)}, ${hhmm(now.getHours() * 60 + now.getMinutes())} Uhr.\nEinträge:\n${rows.join('\n') || '(keine)'}\nSatz: ${said}`;
  return { instructions, prompt };
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * Prüft die Antwort des Modells mit denselben Regeln wie die festen Sätze: nur bekannte Einträge, Google-Termine nur
 * lesen, Wiederkehrendes nur abhaken, gültiger Tag und Uhrzeit, Ändern nur mit Befehlswort im Satz (`said`), sonst unklar. Das Absagen fragt danach wie immer nach.
 */
export function checkGuess(guess: Guess, list: Candidate[], now: Date, said?: string): Intent {
  const unclear: Intent = { kind: 'unclear', why: 'Das System konnte Deinen Satz nicht sicher erkennen. Im Kalender ändert sich nichts.', example: true };
  // Dieselbe Regel wie bei den festen Sätzen: Vorhandenes ändert sich nur mit ausdrücklichem Wort im Satz
  if (said !== undefined) {
    const s = normalize(said);
    const word = guess.kind === 'move' ? MOVE : guess.kind === 'cancel' ? CANCEL : guess.kind === 'done' ? DONE : null;
    if (word && !word.test(s)) return unclear;
  }
  const onDate = guess.onDate?.trim() ?? '';
  const atTime = guess.atTime?.trim() ?? '';
  if (onDate && (!DAY.test(onDate) || Number.isNaN(new Date(onDate).getTime()) || onDate < isoDay(now))) return unclear;
  if (atTime && !TIME.test(atTime)) return unclear;

  if (guess.kind === 'create') {
    const title = guess.title?.trim().slice(0, 120) ?? '';
    if (!title) return unclear;
    const at = atTime ? minutesOf(atTime) : null;
    return { kind: 'create', title, onDate: onDate || isoDay(now), atTime: at === null ? null : atTime, untilTime: at === null ? null : hhmm(Math.min(24 * 60 - 1, at + 60)) };
  }
  if (guess.kind !== 'move' && guess.kind !== 'cancel' && guess.kind !== 'done') return unclear;
  const c = Number.isInteger(guess.entry) ? list[guess.entry] : undefined;
  if (!c) return unclear;
  if (c.readOnly) return { kind: 'unclear', why: '„{title}“ kommt aus einem verbundenen Kalender. Diesen Termin kann die App hier nicht ändern.', vars: { title: c.title } };
  if (guess.kind === 'done') return { kind: 'done', id: c.id, title: c.title };
  if (c.repeating) return { kind: 'unclear', why: '„{title}“ wiederholt sich. Das änderst Du bitte im Eintrag selbst, abhaken geht per Sprache.', vars: { title: c.title } };
  if (guess.kind === 'cancel') return { kind: 'cancel', id: c.id, title: c.title };

  const start = atTime ? minutesOf(atTime) : c.atTime ? minutesOf(c.atTime) : null;
  if (start === null) return { kind: 'unclear', why: 'Um wie viel Uhr soll „{title}“ sein? Sag zum Beispiel „{title} auf 18 Uhr“.', vars: { title: c.title } };
  const day = onDate || c.onDate || isoDay(now);
  if (day === c.onDate && hhmm(start) === c.atTime) return unclear;
  const length = c.atTime && c.untilTime ? minutesOf(c.untilTime) - minutesOf(c.atTime) : null;
  return { kind: 'move', id: c.id, title: c.title, onDate: day, atTime: hhmm(start), untilTime: length && length > 0 ? hhmm(Math.min(24 * 60 - 1, start + length)) : null };
}

/**
 * Erst die festen Sätze; nur was dort unklar bleibt, fragt `second` (das Modell auf dem Gerät). Bleibt es auch dort
 * unklar oder geht etwas schief, gilt die Antwort der festen Sätze: lieber nichts ändern als falsch.
 */
export function inTurn(first: Interpreter, second: Interpreter | null): Interpreter {
  return async (said, candidates, now) => {
    const one = await first(said, candidates, now);
    if (one.kind !== 'unclear' || !one.open || !second) return one;
    try {
      const two = await second(said, candidates, now);
      return two.kind === 'unclear' ? one : two;
    } catch {
      return one;
    }
  };
}
