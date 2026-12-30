// Sperrzeiten von KiezCoins Digital Detox (apps/detox/lib/plans.ts)
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { describe, describeDays, describeSelection, isRunning, limitStartNotBefore, lineIndex, moments, newPlan, nextStarts, periodEnd, planFromLink, problem, shieldTexts, warningHead, WARNING_LINES, reblockAt, releaseEnd, schedules, stillRunningAt, type Plan } from '../apps/detox/lib/plans';

const day = { start: '08:00', end: '18:00' };
const t = (key: string, params?: Record<string, string | number>) => key.replace(/\{(\w+)\}/g, (_, k) => String(params?.[k] ?? ''));
const plan = (p: Partial<Plan>): Plan => ({ ...newPlan('p'), name: 'Test', appCount: 3, ...p });
// 2026-12-30 ist ein Mittwoch
const at = (iso: string) => new Date(iso);

test('Tage kurz', () => {
  assert.equal(describeDays([1, 2, 3, 4, 5], t), 'Mo–Fr');
  assert.equal(describeDays([6, 0], t), 'Sa, So');
  assert.equal(describeDays([1, 3, 5], t), 'Mo, Mi, Fr');
  assert.equal(describeDays([0, 1, 2, 3, 4, 5, 6], t), 'täglich');
});

test('Unterzeile mit den Wörtern aus „Dein Tag“', () => {
  assert.equal(describe(plan({}), t), 'Mo–Fr, Tagesbeginn bis Feierabend · 3 Apps');
  assert.equal(describe(plan({ mode: 'fromEvening', appCount: 1 }), t), 'Mo–Fr, Feierabend bis Tagesbeginn · 1 App');
  assert.equal(describe(plan({ mode: 'always', appCount: 1 }), t), 'immer · 1 App');
  // Ausgeschaltet: bis 0:00 noch gesperrt, im Notfall freigegeben schon frei
  const off = { mode: 'always' as const, appCount: 1, on: false, offFrom: '2026-12-31T00:00:00' };
  assert.equal(describe(plan(off), t, at('2026-12-30T13:00:00')), 'aus ab 0:00 · 1 App');
  assert.equal(describe(plan({ ...off, releasedUntil: '2026-12-31T00:00:00' }), t, at('2026-12-30T13:00:00')), 'aus · 1 App');
  assert.equal(describe(plan(off), t, at('2026-12-31T08:00:00')), 'aus · 1 App');
  assert.equal(describe(plan({ mode: 'limit', days: [0, 1, 2, 3, 4, 5, 6], limitMinutes: 30 }), t), 'höchstens 30 Minuten am Tag · 3 Apps');
  assert.equal(describe(plan({ mode: 'times', days: [6], from: '00:00', to: '00:00' }), t), 'Sa, ganzer Tag · 3 Apps');
  assert.equal(describe(plan({ mode: 'times', from: '22:00', to: '07:00' }), t), 'Mo–Fr, 22:00 bis 7:00 · 3 Apps');
});

test('läuft bis Feierabend nur am Werktag zwischen 8 und 18 Uhr', () => {
  assert.equal(isRunning(plan({}), at('2026-12-30T10:00:00'), day), true);
  assert.equal(isRunning(plan({}), at('2026-12-30T18:00:00'), day), false);
  assert.equal(isRunning(plan({}), at('2027-01-02T10:00:00'), day), false); // Samstag
});

test('ab Feierabend läuft über Mitternacht in den Folgetag', () => {
  const p = plan({ mode: 'fromEvening' });
  assert.equal(isRunning(p, at('2026-12-30T23:00:00'), day), true);
  assert.equal(isRunning(p, at('2026-12-31T07:59:00'), day), true);
  // Freitagabend begonnen, Samstag früh noch gesperrt; Samstagabend nicht
  assert.equal(isRunning(p, at('2027-01-02T07:00:00'), day), true);
  assert.equal(isRunning(p, at('2027-01-02T20:00:00'), day), false);
  // Sonntagabend kein Werktag, Montag früh also frei
  assert.equal(isRunning(p, at('2027-01-04T07:00:00'), day), false);
});

test('immer: ausgeschaltet gilt bis zum nächsten 0:00', () => {
  const p = plan({ mode: 'always', on: false, offFrom: '2026-12-31T00:00:00' });
  assert.equal(isRunning(p, at('2026-12-30T23:30:00'), day), true);
  assert.equal(isRunning(p, at('2026-12-31T00:01:00'), day), false);
});

test('Zeitpläne für Apple', () => {
  assert.deepEqual(schedules(plan({ days: [0, 1, 2, 3, 4, 5, 6] }), day), [{ name: 'p_taeglich', start: { hour: 8, minute: 0 }, end: { hour: 18, minute: 0 } }]);
  const fri = schedules(plan({ mode: 'fromEvening', days: [5] }), day);
  assert.deepEqual(fri, [{ name: 'p_6', start: { hour: 18, minute: 0, weekday: 6 }, end: { hour: 8, minute: 0, weekday: 7 } }]);
  const sat = schedules(plan({ mode: 'times', days: [6], from: '00:00', to: '00:00' }), day);
  assert.deepEqual(sat, [{ name: 'p_7', start: { hour: 0, minute: 0, weekday: 7 }, end: { hour: 23, minute: 59, weekday: 7 } }]);
  assert.equal(schedules(plan({ mode: 'always' }), day).length, 0);
});

test('Prüfung vor dem Speichern', () => {
  assert.match(problem(plan({ name: ' ' }), day, t)!, /Namen/);
  assert.match(problem(plan({ appCount: 0 }), day, t)!, /App/);
  assert.match(problem(plan({ mode: 'times', from: '10:00', to: '10:10' }), day, t)!, /15 Minuten/);
  assert.equal(problem(plan({}), day, t), null);
  const many = Array.from({ length: 4 }, (_, i) => plan({ id: `x${i}`, days: [1, 2, 3, 4, 5] }));
  assert.match(problem(plan({ id: 'neu' }), day, t, many)!, /höchstens 18/);
});

test('Notfall gibt bis zum Ende der laufenden Sperre frei', () => {
  const p = plan({ mode: 'fromEvening' });
  assert.equal(periodEnd(p, at('2026-12-30T23:00:00'), day).toISOString(), at('2026-12-31T08:00:00').toISOString());
  assert.equal(periodEnd(p, at('2026-12-31T07:00:00'), day).toISOString(), at('2026-12-31T08:00:00').toISOString());
  assert.equal(periodEnd(plan({}), at('2026-12-30T10:00:00'), day).toISOString(), at('2026-12-30T18:00:00').toISOString());
  assert.equal(periodEnd(plan({ mode: 'always' }), at('2026-12-30T10:00:00'), day).toISOString(), at('2026-12-31T00:00:00').toISOString());
  const freed = plan({ releasedUntil: at('2026-12-30T18:00:00').toISOString() });
  assert.equal(isRunning(freed, at('2026-12-30T10:00:00'), day), false);
  assert.equal(isRunning(freed, at('2026-12-31T10:00:00'), day), true);
});

test('Ende einer Sperrzeit lässt Apps anderer laufender Sperrzeiten gesperrt', () => {
  const now = at('2026-12-30T12:00:00');
  const daily = (p: Partial<Plan>) => plan({ days: [0, 1, 2, 3, 4, 5, 6], ...p });
  const until = daily({ id: 'bis' });
  const from = daily({ id: 'ab', mode: 'fromEvening' });
  const always = plan({ id: 'immer', mode: 'always' });
  const limit = daily({ id: 'dauer', mode: 'limit' });
  const end = moments(schedules(until, day)[0], 'end', now);
  // Ein täglicher Plan endet an jedem der nächsten 7 Tage, um 18:00
  assert.equal(end.length, 7);
  assert.ok(end.every((d) => d.getHours() === 18 && d.getMinutes() === 0 && d >= at('2026-12-30T00:00:00')));
  // „ab Feierabend“ beginnt, wenn „bis Feierabend“ endet; „immer“ läuft; Nutzungsdauer weiß nur das Gerät
  assert.deepEqual(stillRunningAt(end, until, [until, from, always, limit], day).map((p) => p.id), ['ab', 'immer']);
  // Ausgeschaltet oder nur an manchen Tagen: nicht wieder sperren, sonst bliebe es an den anderen Tagen gesperrt
  assert.deepEqual(stillRunningAt(end, until, [{ ...from, on: false }, { ...from, days: [1, 2, 3, 4, 5] }], day), []);
  // Je Wochentag: nur dieser Tag zählt (Freitag 18:00)
  const weekday = schedules(plan({ id: 'w' }), day).find((s) => s.name === 'w_6')!;
  const fri = moments(weekday, 'end', now);
  assert.deepEqual(fri.map((d) => [d.getDay(), d.getHours()]), [[5, 18]]);
  assert.deepEqual(stillRunningAt(fri, until, [{ ...from, days: [1, 2, 3, 4, 5] }], day).map((p) => p.id), ['ab']);
  // Eine Freigabe im Notfall ändert nichts daran, ob sie läuft (die Schranke setzt lib/shield.ios.ts)
  assert.deepEqual(stillRunningAt(end, until, [{ ...from, releasedUntil: at('2026-12-31T08:00:00').toISOString() }], day).map((p) => p.id), ['ab']);
});

test('Notfall-Freigabe: Sperren erst nach ihrem Ende, auch beim Neuanmelden', () => {
  const now = at('2026-12-30T10:00:00');
  const p = plan({ id: 'tag', days: [0, 1, 2, 3, 4, 5, 6] });
  // Freigegeben bis 18:00: so lange sperrt weder der Beginn des Zeitplans noch das Ende einer anderen Sperrzeit
  const freed = { ...p, releasedUntil: periodEnd(p, now, day).toISOString() };
  assert.equal(releaseEnd(freed, now)?.toISOString(), at('2026-12-30T18:00:00').toISOString());
  assert.equal(isRunning(freed, now, day), false);
  // Vorbei: keine Schranke mehr, die nächste Sperrzeit gilt
  assert.equal(releaseEnd(freed, at('2026-12-30T18:00:00')), undefined);
  assert.equal(releaseEnd(p, now), undefined);
  // Eine andere Sperrzeit endet um 12:00, während „tag“ freigegeben ist: Sie sperrt „tag“ erst ab 18:00 wieder
  const short = plan({ id: 'kurz', mode: 'times', from: '11:00', to: '12:00', days: [0, 1, 2, 3, 4, 5, 6] });
  const end = moments(schedules(short, day)[0], 'end', now);
  assert.deepEqual(
    reblockAt(end, short, [short, freed], day, now).map((r) => [r.id, r.notBefore?.toISOString()]),
    [['tag', at('2026-12-30T18:00:00').toISOString()]],
  );
  assert.deepEqual(reblockAt(end, short, [short, p], day, now), [{ id: 'tag', notBefore: undefined }]);
});

test('Überlappende Sperrzeiten über Mitternacht und mit „immer“', () => {
  const now = at('2026-12-30T12:00:00');
  const all = [0, 1, 2, 3, 4, 5, 6] as const;
  // 22:00–7:00 und 23:00–1:00: Endet die kurze um 1:00, läuft die lange noch
  const night = plan({ id: 'nacht', mode: 'times', from: '22:00', to: '07:00', days: [...all] });
  const late = plan({ id: 'spaet', mode: 'times', from: '23:00', to: '01:00', days: [...all] });
  const always = plan({ id: 'immer', mode: 'always' });
  const lateEnd = moments(schedules(late, day)[0], 'end', now);
  assert.ok(lateEnd.every((d) => d.getHours() === 1));
  assert.deepEqual(reblockAt(lateEnd, late, [night, late, always], day, now).map((r) => r.id), ['nacht', 'immer']);
  // Umgekehrt nicht: Um 7:00 ist „spät“ längst vorbei
  const nightEnd = moments(schedules(night, day)[0], 'end', now);
  assert.deepEqual(reblockAt(nightEnd, night, [night, late], day, now), []);
  // „immer“, im Notfall bis 0:00 freigegeben: erst ab 0:00 wieder
  const freedAlways = { ...always, releasedUntil: at('2026-12-31T00:00:00').toISOString() };
  assert.deepEqual(
    reblockAt(lateEnd, late, [freedAlways], day, now).map((r) => r.notBefore?.toISOString()),
    [at('2026-12-31T00:00:00').toISOString()],
  );
});

test('Nutzungsdauer gibt erst zum nächsten Tagesbeginn frei', () => {
  assert.equal(limitStartNotBefore(at('2026-12-30T15:00:00')).toISOString(), at('2026-12-30T23:59:00').toISOString());
  assert.equal(limitStartNotBefore(at('2026-12-30T23:59:30')).toISOString(), at('2026-12-30T23:59:00').toISOString());
});

test('Sperrzeit aus einem Link des Kalenders', () => {
  const evening = plan({ id: 'a', mode: 'fromEvening' });
  // Ab Feierabend: die vorhandene zum Ändern
  assert.deepEqual(planFromLink({ art: 'fromEvening' }, 'n', [evening]), { plan: evening, editing: true });
  // Bis Feierabend: noch keine, also neu
  const until = planFromLink({ art: 'untilEvening' }, 'n', [evening]);
  assert.equal(until.editing, false);
  assert.equal(until.plan.mode, 'untilEvening');
  // Termin: Name, Zeiten, Tage
  const termin = planFromLink({ art: 'times', name: ' Abends ohne Handy ', von: '22:00', bis: '7:00', tage: '1,3,3,9,x' }, 'n', []);
  assert.equal(termin.plan.name, 'Abends ohne Handy');
  assert.equal(termin.plan.from, '22:00');
  assert.equal(termin.plan.to, '07:00');
  assert.deepEqual(termin.plan.days, [1, 3]);
  // Unlesbares fällt weg
  const odd = planFromLink({ art: 'kaputt', von: '25:00' }, 'n', []);
  assert.equal(odd.plan.mode, 'untilEvening');
  assert.equal(odd.plan.from, '22:00');
});

test('Vorwarnung: Anzahl, Ende, richtige Einzahl', () => {
  const c = (apps: number, categories = 0, sites = 0) => ({ apps, categories, sites });
  assert.equal(describeSelection(c(1), t), '1 App');
  assert.equal(describeSelection(c(3, 1), t), '3 Apps und 1 Kategorie');
  assert.equal(describeSelection(c(2, 2, 1), t), '2 Apps, 2 Kategorien und 1 Webseite');
  assert.equal(warningHead(plan({ mode: 'times', from: '21:00', to: '22:00' }), day, c(3), t), 'In 5 Minuten beginnt Deine Sperrzeit für 3 Apps, bis 22:00.');
  assert.equal(warningHead(plan({}), day, c(1), t), 'In 5 Minuten beginnt Deine Sperrzeit für 1 App, bis 18:00.');
  assert.equal(warningHead(plan({ mode: 'fromEvening' }), day, c(0), t), 'In 5 Minuten beginnt Deine Sperrzeit, bis 8:00.');
  assert.equal(WARNING_LINES.length, 3);
});

test('Vorwarnung: nie zweimal hintereinander derselbe Satz', () => {
  for (const days of [[0, 1, 2, 3, 4, 5, 6], [1, 2, 3, 4, 5], [1, 3, 5], [6, 0], [1, 2, 3, 4], [2]] as const) {
    const p = plan({ mode: 'times', from: '21:00', to: '22:00', days: [...days] });
    const starts = schedules(p, day).flatMap((s) => nextStarts(s, at('2026-12-30T12:00:00'), 20)).sort((a, b) => a.getTime() - b.getTime());
    const lines = starts.map((s) => lineIndex(p, s));
    if (days.length > 1) for (let i = 1; i < lines.length; i++) assert.notEqual(lines[i], lines[i - 1], `${days} ${starts[i].toDateString()}`);
    // Alle drei Sätze kommen vor
    if (days.length > 1) assert.equal(new Set(lines).size, 3);
  }
  // Täglich: die nächsten Beginne liegen je einen Tag auseinander, heute ab jetzt
  const daily = schedules(plan({ mode: 'times', from: '21:00', to: '22:00', days: [0, 1, 2, 3, 4, 5, 6] }), day)[0];
  const n = nextStarts(daily, at('2026-12-30T21:30:00'), 3);
  assert.deepEqual(n.map((d) => d.toDateString()), ['Thu Dec 31 2026', 'Fri Jan 01 2027', 'Sat Jan 02 2027']);
});

test('Sperrfläche: App, Ende, Name und ein Satz', () => {
  const p = plan({ name: 'Abends ohne Handy sein', mode: 'times', from: '22:00', to: '07:00' });
  assert.deepEqual(shieldTexts(p, day, t, 1), { title: '{applicationOrDomainDisplayName} ist bis 7:00 gesperrt', subtitle: 'Abends ohne Handy sein\nDenk daran: Babysteps.' });
  assert.equal(shieldTexts(plan({ mode: 'always' }), day, t, 0).title, '{applicationOrDomainDisplayName} ist gesperrt');
  assert.deepEqual(shieldTexts(plan({ mode: 'limit' }), day, t, 2), { title: 'Deine Zeit für {applicationOrDomainDisplayName} ist für heute um', subtitle: 'Test\nAb 0:00 geht es wieder.\nDenk daran: Was wir eigentlich wollen, ist Nähe. Nur das.' });
});
