import { test } from 'node:test';
import assert from 'node:assert/strict';

import { dayIn, interpretLocally, timeIn, type Candidate } from '../apps/kalender/lib/speechIntent';
import { untilAfter } from '../packages/daten/data/messageEvents';

// Dienstag, 29.12.2026, 10 Uhr
const now = new Date(2026, 11, 29, 10, 0);
const list: Candidate[] = [
  { id: 'yoga', title: 'Yoga', onDate: '2026-12-29', atTime: '17:00', untilTime: '18:00' },
  { id: 'zahn', title: 'Zahnarzt', onDate: '2026-12-30', atTime: '09:00', untilTime: '09:30' },
  { id: 'lauf', title: 'Laufen', repeating: true },
  { id: 'g1', title: 'Teammeeting', readOnly: true },
];

test('Uhrzeiten', () => {
  assert.equal(timeIn('auf 18 uhr'), 18 * 60);
  assert.equal(timeIn('um 18:30'), 18 * 60 + 30);
  assert.equal(timeIn('um halb 7'), 18 * 60 + 30);
  assert.equal(timeIn('um 7 uhr morgens'), 7 * 60);
  assert.equal(timeIn('viertel nach 9'), 9 * 60 + 15);
  assert.equal(timeIn('yoga verschieben'), null);
});

test('Tage', () => {
  assert.equal(dayIn('morgen', now), '2026-12-30');
  assert.equal(dayIn('übermorgen', now), '2026-12-31');
  assert.equal(dayIn('am freitag', now), '2027-01-01');
});

test('verschieben behält die Dauer', () => {
  const i = interpretLocally('Yoga auf 18 Uhr', list, now);
  assert.deepEqual(i, { kind: 'move', id: 'yoga', title: 'Yoga', onDate: '2026-12-29', atTime: '18:00', untilTime: '19:00' });
  const z = interpretLocally('Verschieb den Zahnarzt auf Freitag um 10', list, now);
  assert.equal(z.kind, 'move');
  if (z.kind === 'move') assert.deepEqual([z.onDate, z.atTime, z.untilTime], ['2027-01-01', '10:00', '10:30']);
});

test('anlegen', () => {
  const i = interpretLocally('Neuer Termin Friseur morgen um 15 Uhr', list, now);
  assert.equal(i.kind, 'create');
  if (i.kind === 'create') assert.deepEqual([i.title, i.onDate, i.atTime], ['Friseur', '2026-12-30', '15:00']);
});

test('absagen und abhaken', () => {
  assert.equal(interpretLocally('Sag den Zahnarzt ab', list, now).kind, 'cancel');
  assert.equal(interpretLocally('Laufen erledigt', list, now).kind, 'done');
});

test('Unklares ändert nichts', () => {
  assert.equal(interpretLocally('Wie wird das Wetter', list, now).kind, 'unclear');
  assert.equal(interpretLocally('Kino auf 18 Uhr', list, now).kind, 'unclear');
  assert.equal(interpretLocally('Teammeeting auf 18 Uhr', list, now).kind, 'unclear');
  assert.equal(interpretLocally('Laufen auf 18 Uhr', list, now).kind, 'unclear');
});

test('„übermorgen“ gehört nicht in den Titel', () => {
  const i = interpretLocally('Neuer Termin Friseur übermorgen um 15 Uhr', list, now);
  assert.equal(i.kind, 'create');
  if (i.kind === 'create') assert.deepEqual([i.title, i.onDate], ['Friseur', '2026-12-31']);
});

test('Antwort des Modells auf dem Gerät durchläuft dieselben Regeln', async () => {
  const { checkGuess, inTurn, localInterpreter, shortlist } = await import('../apps/kalender/lib/speechIntent');
  const short = shortlist(list, now);
  const at = (title: string) => short.findIndex((c) => c.title === title);
  const move = checkGuess({ kind: 'move', entry: at('Yoga'), title: '', onDate: '', atTime: '19:00' }, short, now);
  assert.deepEqual(move, { kind: 'move', id: 'yoga', title: 'Yoga', onDate: '2026-12-29', atTime: '19:00', untilTime: '20:00' });
  assert.equal(checkGuess({ kind: 'cancel', entry: at('Zahnarzt'), title: '', onDate: '', atTime: '' }, short, now).kind, 'cancel');
  // Google-Termin, Wiederkehrendes verschieben, unbekannte Nummer, kaputte Uhrzeit, Vergangenheit: nichts ändern
  assert.equal(checkGuess({ kind: 'move', entry: at('Teammeeting'), title: '', onDate: '', atTime: '18:00' }, short, now).kind, 'unclear');
  assert.equal(checkGuess({ kind: 'move', entry: at('Laufen'), title: '', onDate: '', atTime: '18:00' }, short, now).kind, 'unclear');
  assert.equal(checkGuess({ kind: 'done', entry: 99, title: '', onDate: '', atTime: '' }, short, now).kind, 'unclear');
  assert.equal(checkGuess({ kind: 'move', entry: at('Yoga'), title: '', onDate: '', atTime: '25:00' }, short, now).kind, 'unclear');
  assert.equal(checkGuess({ kind: 'move', entry: at('Yoga'), title: '', onDate: '2026-12-01', atTime: '' }, short, now).kind, 'unclear');
  assert.equal(checkGuess({ kind: 'löschen', entry: at('Yoga'), title: '', onDate: '', atTime: '' }, short, now).kind, 'unclear');

  // Reihenfolge: feste Sätze zuerst, das Modell nur bei offenem Satz, Fehler ändern nichts
  let asked = 0;
  const model = async () => (asked++, { kind: 'done' as const, id: 'lauf', title: 'Laufen' });
  const both = inTurn(localInterpreter, model);
  assert.equal((await both('Yoga auf 18 Uhr', list, now)).kind, 'move');
  assert.equal(asked, 0);
  assert.equal((await both('Teammeeting auf 18 Uhr', list, now)).kind, 'unclear');
  assert.equal(asked, 0);
  assert.equal((await both('Ich war heute schon joggen', list, now)).kind, 'done');
  assert.equal(asked, 1);
  const broken = inTurn(localInterpreter, async () => { throw new Error('kaputt'); });
  assert.equal((await broken('Wie wird das Wetter', list, now)).kind, 'unclear');
});

test('zusammengeschriebene Befehle aus der Erkennung (Test 30.12.)', () => {
  const move = interpretLocally('Im Verschieb-Yoga. Auf morgen um 18 Uhr.', list, now);
  assert.equal(move.kind, 'move');
  const create = interpretLocally('Neuer Terminfriseur. Am Freitag um 10 Uhr.', list, now);
  assert.equal(create.kind, 'create');
  assert.equal(create.kind === 'create' && create.title, 'Friseur');
  assert.equal(create.kind === 'create' && create.onDate, '2027-01-01');
  // „Termine“ bleibt ein Wort
  assert.equal(interpretLocally('Neue Termine', list, now).kind, 'unclear');
});

// Test Maria Arkadieff am iPhone, 30.12.2026: ein ähnlicher Name allein verschob „Larisa Blumentöpfe“
test('ohne Befehlswort entsteht ein neuer Termin, Vorhandenes bleibt', () => {
  const today = new Date(2026, 11, 30, 9, 40);
  const mine: Candidate[] = [
    ...list,
    { id: 'lar', title: 'Larisa Blumentöpfe', onDate: '2026-12-30', atTime: '11:00', untilTime: '12:00' },
    { id: 'anna', title: 'Kaffee mit Anna', onDate: '2026-12-31', atTime: '10:00', untilTime: '11:00' },
  ];
  const maria = interpretLocally('Am 31. Dezember, Larissa gegen 13 Uhr, ich koche Reis mit Kokosnuss.', mine, today);
  assert.deepEqual(maria, { kind: 'create', title: 'Larissa, ich koche Reis mit Kokosnuss', onDate: '2026-12-31', atTime: '13:00', untilTime: null });
  const free: [string, string, string, string | null][] = [
    ['Morgen um 15 Uhr Kaffee mit Anna im Park', 'Kaffee mit Anna im Park', '2026-12-31', '15:00'],
    ['Larissa Blumen kaufen morgen', 'Larissa Blumen kaufen', '2026-12-31', null],
    ['Freitag 18 Uhr Yoga mit Larissa', 'Yoga mit Larissa', '2027-01-01', '18:00'],
    ['Zahnarzt am 4. Januar um 9', 'Zahnarzt', '2027-01-04', '09:00'],
    ['Heute Abend um 8 Kino mit Larisa', 'Kino mit Larisa', '2026-12-30', '20:00'],
  ];
  for (const [said, title, onDate, atTime] of free) {
    const i = interpretLocally(said, mine, today);
    assert.equal(i.kind, 'create', said);
    if (i.kind === 'create') assert.deepEqual([i.title, i.onDate, i.atTime], [title, onDate, atTime], said);
  }
  // Ohne Tag und Uhrzeit, ohne Befehlswort: nachfragen
  assert.equal(interpretLocally('Larissa Blumentöpfe', mine, today).kind, 'unclear');
});

test('mit Befehlswort, aber nur ähnlichem Namen: erst nachfragen', () => {
  const today = new Date(2026, 11, 30, 9, 40);
  const mine: Candidate[] = [{ id: 'lar', title: 'Larisa Blumentöpfe', onDate: '2026-12-30', atTime: '11:00', untilTime: '12:00' }];
  for (const said of ['Verschieb Larissa auf 13 Uhr', 'Larisa auf morgen verlegen', 'Sag Larissa ab']) {
    const i = interpretLocally(said, mine, today);
    assert.equal(i.kind, 'unclear', said);
    if (i.kind === 'unclear') assert.deepEqual(i.vars, { title: 'Larisa Blumentöpfe' }, said);
  }
  const ok = interpretLocally('Verschieb Larisa Blumentöpfe auf morgen 13 Uhr', mine, today);
  assert.equal(ok.kind, 'move');
});

test('das Modell darf ohne Befehlswort nichts Vorhandenes ändern', async () => {
  const { checkGuess, shortlist } = await import('../apps/kalender/lib/speechIntent');
  const today = new Date(2026, 11, 30, 9, 40);
  const mine: Candidate[] = [{ id: 'lar', title: 'Larisa Blumentöpfe', onDate: '2026-12-30', atTime: '11:00', untilTime: '12:00' }];
  const short = shortlist(mine, today);
  const said = 'Am 31. Dezember, Larissa gegen 13 Uhr, ich koche Reis mit Kokosnuss.';
  assert.equal(checkGuess({ kind: 'move', entry: 0, title: '', onDate: '2026-12-31', atTime: '13:00' }, short, today, said).kind, 'unclear');
  assert.equal(checkGuess({ kind: 'cancel', entry: 0, title: '', onDate: '', atTime: '' }, short, today, 'Larisa Blumentöpfe').kind, 'unclear');
  assert.equal(checkGuess({ kind: 'move', entry: 0, title: '', onDate: '2026-12-31', atTime: '13:00' }, short, today, 'Verschieb Larisa auf morgen 13 Uhr').kind, 'move');
});

test('Korrekturen der letzten Änderung (Sprechen mit Claude, 2026-12-30)', async () => {
  const { checkGuess, claudeRequest, correctionIn } = await import('../apps/kalender/lib/speechIntent');
  const last = { id: 'yoga', title: 'Yoga', kind: 'move' as const, before: { onDate: '2026-12-29', atTime: '17:00' }, after: { onDate: '2026-12-29', atTime: '18:00' }, at: now.getTime() - 5 * 60000 };

  // „Rückgängig“ erkennt das Telefon selbst, eine Korrektur mit neuer Angabe nur Claude
  assert.deepEqual(correctionIn('Rückgängig', last, now), { undo: { kind: 'undo', title: 'Yoga' } });
  assert.deepEqual(correctionIn('Ups, das war falsch.', last, now), { undo: { kind: 'undo', title: 'Yoga' } });
  assert.equal(correctionIn('Ups, ich meinte 19 Uhr', last, now), 'claude');
  assert.equal(correctionIn('Zahnarzt absagen', last, now), null);
  // Nach 30 Minuten bezieht sich nichts mehr auf die letzte Änderung
  assert.equal(correctionIn('Rückgängig', { ...last, at: now.getTime() - 31 * 60000 }, now), null);
  assert.equal(correctionIn('Rückgängig', null, now), null);

  // An Claude gehen nur Satz, Titel und Zeiten; der zuletzt geänderte Eintrag ist immer dabei
  const { list: sent, body } = claudeRequest('Ups, ich meinte 19 Uhr', list, now, last);
  assert.ok(sent.some((c) => c.id === 'yoga'));
  assert.equal(body.satz, 'Ups, ich meinte 19 Uhr');
  assert.ok(body.eintraege.every((e) => !/\b(yoga|zahn|lauf|g1)\b/.test(e)));
  assert.match(body.letzte ?? '', /„Yoga“ verschoben von 2026-12-29 17:00 auf 2026-12-29 18:00, vor 5 Minuten/);
  assert.equal(claudeRequest('Yoga auf 19', list, now, null).body.letzte, undefined);

  // Korrektur am selben Eintrag braucht kein Befehlswort, an einem anderen schon
  const yoga = sent.findIndex((c) => c.id === 'yoga');
  const zahn = sent.findIndex((c) => c.id === 'zahn');
  assert.equal(checkGuess({ kind: 'move', entry: yoga, title: '', onDate: '', atTime: '19:00' }, sent, now, 'Ups, ich meinte 19 Uhr', last).kind, 'move');
  assert.equal(checkGuess({ kind: 'move', entry: zahn, title: '', onDate: '', atTime: '19:00' }, sent, now, 'Ups, ich meinte 19 Uhr', last).kind, 'unclear');
  // Ohne letzte Änderung gilt die alte Regel
  assert.equal(checkGuess({ kind: 'move', entry: yoga, title: '', onDate: '', atTime: '19:00' }, sent, now, 'Ups, ich meinte 19 Uhr').kind, 'unclear');
  // Zurücknehmen nur, wenn es etwas zurückzunehmen gibt
  assert.deepEqual(checkGuess({ kind: 'undo', entry: -1, title: '', onDate: '', atTime: '' }, sent, now, 'das passt so nicht', last), { kind: 'undo', title: 'Yoga' });
  assert.equal(checkGuess({ kind: 'undo', entry: -1, title: '', onDate: '', atTime: '' }, sent, now, 'das passt so nicht', null).kind, 'unclear');
});

test('Uhrzeiten in allen Schreibweisen der Erkennung (Test Maria Arkadieff, 2026-12-30: „13.30 Uhr“ wurde „30:00“)', () => {
  const at = (said: string) => {
    const r = interpretLocally(said, [], now);
    return r.kind === 'create' ? [r.atTime, r.untilTime, r.onDate, r.title] : r.kind;
  };
  assert.deepEqual(at('Morgen um 13.30 Uhr mit Larissa Kokonussreis kochen.'), ['13:30', null, '2026-12-30', 'Mit Larissa Kokonussreis kochen']);
  assert.deepEqual(at('Morgen um 13:30 Friseur'), ['13:30', null, '2026-12-30', 'Friseur']);
  assert.deepEqual(at('Morgen um 13.30 Friseur'), ['13:30', null, '2026-12-30', 'Friseur']);
  assert.deepEqual(at('Morgen 13 Uhr 30 Friseur'), ['13:30', null, '2026-12-30', 'Friseur']);
  assert.deepEqual(at('Morgen um halb zwei Friseur'), ['13:30', null, '2026-12-30', 'Friseur']);
  assert.deepEqual(at('Morgen um Viertel vor drei Friseur'), ['14:45', null, '2026-12-30', 'Friseur']);
  assert.deepEqual(at('Morgen um Viertel nach zehn Friseur'), ['10:15', null, '2026-12-30', 'Friseur']);
  assert.deepEqual(at('Morgen um dreiviertel acht abends Kino'), ['19:45', null, '2026-12-30', 'Kino']);
  assert.deepEqual(at('Morgen von 9 bis 11 Uhr Workshop'), ['09:00', '11:00', '2026-12-30', 'Workshop']);
  assert.deepEqual(at('Morgen von 13.30 bis 15 Uhr Workshop'), ['13:30', '15:00', '2026-12-30', 'Workshop']);
  assert.deepEqual(at('Am 3.1. um 9.15 Uhr Zahnreinigung'), ['09:15', null, '2027-01-03', 'Zahnreinigung']);
  assert.deepEqual(at('Am 3.1. um 9:15 Zahnreinigung'), ['09:15', null, '2027-01-03', 'Zahnreinigung']);
  // Französische Schreibweise der Erkennung
  assert.deepEqual(at('Morgen um 13h30 Friseur'), ['13:30', null, '2026-12-30', 'Friseur']);
  assert.deepEqual(at('Morgen um 13 h 30 Friseur'), ['13:30', null, '2026-12-30', 'Friseur']);
  // Unmögliche Uhrzeiten kommen nie ins Feld
  assert.equal(timeIn('um 30 uhr'), null);
  assert.equal(timeIn('um 25:00'), null);
  assert.equal(timeIn('um 13:75'), null);
  assert.deepEqual(at('Morgen um 30 Uhr Friseur'), [null, null, '2026-12-30', 'Friseur']);
});

test('Ende wandert mit der geänderten Uhrzeit oder bleibt leer (Maria Arkadieff, 2026-12-30: „von 13:30 bis 23:59“)', () => {
  assert.equal(untilAfter({ atTime: '09:00', untilTime: '11:00' }, '13:30'), '15:30');
  assert.equal(untilAfter({ atTime: '13:00', untilTime: undefined }, '13:30'), undefined);
  // Ende aus einer unmöglichen Uhrzeit fällt weg
  assert.equal(untilAfter({ atTime: '30:00', untilTime: '23:59' }, '13:30'), undefined);
  // Nie über Mitternacht
  assert.equal(untilAfter({ atTime: '20:00', untilTime: '23:00' }, '22:30'), undefined);
});
