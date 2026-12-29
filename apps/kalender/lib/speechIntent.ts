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
  | { kind: 'unclear'; why: string; open?: boolean };

export type Interpreter = (said: string, candidates: Candidate[], now: Date) => Promise<Intent>;

const EXAMPLE = 'Sag zum Beispiel „Yoga auf 18 Uhr“, „Zahnarzt absagen“ oder „Neuer Termin Friseur morgen um 10“.';

/** Zahlwörter, wie die Erkennung sie manchmal statt Ziffern schreibt */
const NUMBERS: Record<string, number> = {
  null: 0, eins: 1, ein: 1, eine: 1, einer: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10,
  elf: 11, zwölf: 12, dreizehn: 13, vierzehn: 14, fünfzehn: 15, sechzehn: 16, siebzehn: 17, achtzehn: 18, neunzehn: 19,
  zwanzig: 20, einundzwanzig: 21, zweiundzwanzig: 22, dreiundzwanzig: 23, vierundzwanzig: 24, dreißig: 30, fünfundvierzig: 45,
};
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
    .replace(/(\d{1,2})[.:](\d{2})\b/g, '$1:$2')
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => (w in NUMBERS && w !== 'ein' && w !== 'eine' && w !== 'einer' ? String(NUMBERS[w]) : w))
    .join(' ');
}

/** Uhrzeit im Satz in Minuten seit Mitternacht; `null` ohne Uhrzeit */
export function timeIn(s: string): number | null {
  const early = /\b(früh|morgens|vormittags|in der früh)\b/.test(s);
  const late = /\b(abends|nachmittags|am abend|am nachmittag)\b/.test(s);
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
  const m = s.match(/\bam (\d{1,2})(?: (\d{1,2}))?\b/);
  if (m) {
    const day = Number(m[1]);
    const month = m[2] ? Number(m[2]) - 1 : now.getMonth();
    let d = new Date(now.getFullYear(), month, day);
    if (d < new Date(now.getFullYear(), now.getMonth(), now.getDate())) d = new Date(now.getFullYear() + (m[2] ? 1 : 0), month + (m[2] ? 0 : 1), day);
    if (day >= 1 && day <= 31) return isoDay(d);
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

/** Welcher Eintrag gemeint ist: der mit den meisten passenden Wörtern; bei Gleichstand der zeitlich nächste */
function pick(s: string, candidates: Candidate[], now: Date): { one: Candidate } | { many: Candidate[] } | null {
  const scored = candidates.map((c) => ({ c, score: mentions(s, c.title) })).filter((x) => x.score >= 0.5);
  if (!scored.length) return null;
  const best = Math.max(...scored.map((x) => x.score));
  const top = scored.filter((x) => x.score === best).map((x) => x.c);
  if (top.length === 1) return { one: top[0] };
  // Derselbe Titel mehrmals (Yoga jede Woche einzeln eingetragen): der nächste ab heute
  const today = isoDay(now);
  const ahead = top.filter((c) => c.onDate && c.onDate >= today).sort((a, b) => `${a.onDate}${a.atTime ?? ''}`.localeCompare(`${b.onDate}${b.atTime ?? ''}`));
  const sameTitle = new Set(top.map((c) => normalize(c.title))).size === 1;
  if (sameTitle && ahead.length) return { one: ahead[0] };
  return { many: top };
}

const CREATE = /\b(neue[rnms]? (termin|aufgabe|eintrag)|trag\w* .*\bein\b|leg\w* .*\ban\b|erinner\w* mich)\b/;
const CANCEL = /\b(sag\w* .*\bab\b|absagen|abgesagt|streich\w*|lösch\w*|fällt (aus|weg)|entfällt|cancel\w*)\b/;
const DONE = /\b(erledigt|hak\w* .*\bab\b|abhaken|abgehakt|geschafft|gemacht)\b/;
const MOVE = /\b(verschieb\w*|verleg\w*|später|früher|auf (heute|morgen|übermorgen|\d)|(montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag))\b/;

/** Was vom Satz als Titel übrig bleibt, wenn Befehl, Tag und Uhrzeit weg sind */
function titleOf(s: string): string {
  const rest = s
    .replace(CREATE, ' ')
    // `\b` kennt kein „ü“: „übermorgen“ vorher eigens entfernen
    .replace(/(^| )übermorgen(?= |$)/g, ' ')
    .replace(/\b(neue[rnms]?|termin|aufgabe|eintrag|trag\w*|leg\w*|erinner\w*|mich|bitte|ein|eine|einen|an|für|am|um|ab|gegen|uhr|heute|übermorgen|morgen|früh|morgens|vormittags|nachmittags|abends|halb|viertel|nach|vor|nächste[nrs]?|diese[nrs]?|kommende[nrs]?|im kalender|in den kalender)\b/g, ' ')
    .replace(new RegExp(`\\b(${WEEKDAYS.join('|')})s?\\b`, 'g'), ' ')
    .replace(/\b\d{1,2}(:\d{2})?\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return rest ? rest[0].toUpperCase() + rest.slice(1) : '';
}

/** Deutung auf dem Handy, nur feste Sätze */
export function interpretLocally(said: string, candidates: Candidate[], now: Date): Intent {
  const s = normalize(said);
  if (!s) return { kind: 'unclear', why: `Ich habe nichts verstanden. ${EXAMPLE}`, open: true };

  if (CREATE.test(s)) {
    const title = titleOf(s);
    if (!title) return { kind: 'unclear', why: 'Wie soll der neue Termin heißen? Sag zum Beispiel „Neuer Termin Friseur morgen um 10“.', open: true };
    const at = timeIn(s);
    const onDate = dayIn(s, now) ?? isoDay(now);
    return { kind: 'create', title, onDate, atTime: at === null ? null : hhmm(at), untilTime: at === null ? null : hhmm(Math.min(24 * 60 - 1, at + 60)) };
  }

  const kind = CANCEL.test(s) ? 'cancel' : DONE.test(s) ? 'done' : MOVE.test(s) || timeIn(s) !== null || dayIn(s, now) !== null ? 'move' : null;
  if (!kind) return { kind: 'unclear', why: `Was soll sich ändern? ${EXAMPLE}`, open: true };

  const found = pick(s, candidates, now);
  if (!found) return { kind: 'unclear', why: `Welchen Termin meinst Du? Ich finde keinen passenden. ${EXAMPLE}`, open: true };
  if ('many' in found) {
    const names = [...new Set(found.many.map((c) => `„${c.title}“`))].slice(0, 3).join(' oder ');
    return { kind: 'unclear', why: `Meinst Du ${names}? Sag den Namen bitte genauer.` };
  }
  const c = found.one;
  if (c.readOnly) return { kind: 'unclear', why: `„${c.title}“ kommt aus einem verbundenen Kalender. Den kann ich hier nicht ändern.` };

  if (kind === 'done') return { kind: 'done', id: c.id, title: c.title };
  if (c.repeating) return { kind: 'unclear', why: `„${c.title}“ wiederholt sich. Das änderst Du bitte im Eintrag selbst, abhaken geht per Sprache.` };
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
  if (start === null) return { kind: 'unclear', why: `Um wie viel Uhr soll „${c.title}“ sein? Sag zum Beispiel „${c.title} auf 18 Uhr“.` };
  if (start < 0 || start >= 24 * 60) return { kind: 'unclear', why: 'Das ginge über Mitternacht hinaus. Sag bitte eine Uhrzeit dazu.' };
  const onDate = onDay ?? c.onDate ?? isoDay(now);
  const until = length && length > 0 ? hhmm(Math.min(24 * 60 - 1, start + length)) : null;
  if (onDate === c.onDate && hhmm(start) === c.atTime) return { kind: 'unclear', why: `„${c.title}“ ist schon um ${c.atTime}. Was soll sich ändern?` };
  return { kind: 'move', id: c.id, title: c.title, onDate, atTime: hhmm(start), untilTime: until };
}

export const localInterpreter: Interpreter = async (said, candidates, now) => interpretLocally(said, candidates, now);

/** „2026-12-30“ → „morgen“, „Mittwoch, 6.1.“ usw., für die Antwort im Fenster */
export function dayWord(onDate: string, now: Date): string {
  const today = isoDay(now);
  if (onDate === today) return 'heute';
  if (onDate === isoDay(addDays(now, 1))) return 'morgen';
  if (onDate === isoDay(addDays(now, 2))) return 'übermorgen';
  const [y, m, d] = onDate.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  const name = WEEKDAYS[date.getDay()];
  return `${name[0].toUpperCase()}${name.slice(1)}, ${d}.${m}.`;
}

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
  const instructions = [
    'Du deutest einen gesprochenen Satz für einen Kalender. Antworte nur mit der verlangten Form.',
    'kind: move = Termin auf anderen Tag oder andere Uhrzeit, create = neuer Termin, cancel = absagen oder löschen, done = erledigt, unclear = alles andere oder wenn Du unsicher bist.',
    'entry: Nummer des gemeinten Eintrags aus der Liste. Bei create oder unclear -1. Rate nie: passt kein Eintrag sicher, ist es unclear.',
    'onDate als JJJJ-MM-TT, atTime als HH:MM im 24-Stunden-Format, leer wenn der Satz sie nicht nennt. title nur bei create.',
  ].join('\n');
  const rows = list.map((c, i) => `${i}: ${c.title}${c.onDate ? `, ${c.onDate}` : ''}${c.atTime ? ` ${c.atTime}` : ''}${c.untilTime ? `–${c.untilTime}` : ''}`);
  const prompt = `Heute ist ${WEEKDAYS[now.getDay()]}, ${isoDay(now)}, ${hhmm(now.getHours() * 60 + now.getMinutes())} Uhr.\nEinträge:\n${rows.join('\n') || '(keine)'}\nSatz: ${said}`;
  return { instructions, prompt };
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * Prüft die Antwort des Modells mit denselben Regeln wie die festen Sätze: nur bekannte Einträge, Google-Termine nur
 * lesen, Wiederkehrendes nur abhaken, gültiger Tag und Uhrzeit, sonst unklar. Das Absagen fragt danach wie immer nach.
 */
export function checkGuess(guess: Guess, list: Candidate[], now: Date): Intent {
  const unclear: Intent = { kind: 'unclear', why: `Das habe ich nicht sicher verstanden, im Kalender ändert sich nichts. ${EXAMPLE}` };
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
  if (c.readOnly) return { kind: 'unclear', why: `„${c.title}“ kommt aus einem verbundenen Kalender. Den kann ich hier nicht ändern.` };
  if (guess.kind === 'done') return { kind: 'done', id: c.id, title: c.title };
  if (c.repeating) return { kind: 'unclear', why: `„${c.title}“ wiederholt sich. Das änderst Du bitte im Eintrag selbst, abhaken geht per Sprache.` };
  if (guess.kind === 'cancel') return { kind: 'cancel', id: c.id, title: c.title };

  const start = atTime ? minutesOf(atTime) : c.atTime ? minutesOf(c.atTime) : null;
  if (start === null) return { kind: 'unclear', why: `Um wie viel Uhr soll „${c.title}“ sein? Sag zum Beispiel „${c.title} auf 18 Uhr“.` };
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
