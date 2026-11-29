import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import { daySummary } from '../src/data/daySummary';

const tr = (s: string, vars?: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(vars?.[k] ?? ''));

describe('Pille über dem Tagesstapel (2026-11-28)', () => {
  it('Vorhaben und drei Termine', () =>
    assert.equal(
      daySummary({ day: 'Heute', today: true, tasks: ['Tatum anrufen', 'Klavier spielen', '5 min Yoga'], dates: 3 }, tr),
      'Du hast Dir vorgenommen: Tatum anrufen, Klavier spielen und 5 min Yoga. Du hast heute außerdem ganze 3 Termine. WTF.',
    ));
  it('nur Termine', () => assert.equal(daySummary({ day: 'Heute', today: true, tasks: [], dates: 1 }, tr), 'Du hast heute einen Termin.'));
  it('ein Vorhaben, keine Termine', () =>
    assert.equal(daySummary({ day: 'Heute', today: true, tasks: ['Yoga'], dates: 0 }, tr), 'Du hast Dir vorgenommen: Yoga.'));
  it('heute nichts offen: leer', () => assert.equal(daySummary({ day: 'Heute', today: true, tasks: [], dates: 0 }, tr), ''));
  it('morgen und später', () => {
    assert.equal(daySummary({ day: 'Morgen', today: false, tasks: [], dates: 2 }, tr), 'Morgen hast Du zwei Termine.');
    assert.equal(daySummary({ day: 'Mo, 30.11.', today: false, tasks: [], dates: 4 }, tr), 'Am Mo, 30.11. hast Du ganze 4 Termine. WTF.');
    assert.equal(daySummary({ day: 'Mo, 30.11.', today: false, tasks: [], dates: 0 }, tr), 'Am Mo, 30.11. steht noch nichts an.');
  });
  it('vergangener Tag: geschafft und ausgefallen', () => {
    assert.equal(
      daySummary({ day: 'Mi, 25.11.', today: false, tasks: [], dates: 0, past: { done: ['Klavier', 'Yoga'], missed: ['Tatum anrufen'] } }, tr),
      'Am Mi, 25.11. hast Du geschafft: Klavier und Yoga. Ausgefallen: Tatum anrufen.',
    );
    assert.equal(daySummary({ day: 'Mi, 25.11.', today: false, tasks: [], dates: 0, past: { done: [], missed: [] } }, tr), 'Am Mi, 25.11. stand nichts an.');
  });
});

describe('Kater nach Tageszeit und Menge (2026-11-30)', () => {
  const six = ['Spazieren', 'Klavier 1h', 'Practice Hebrew with Duolingo', 'Pen & paper', '5 min Joga jeden Tag', 'Tatum anrufen'];
  const two = ['Klavier', 'Tatum anrufen'];
  const today = (time: string, tasks: string[], dates: number) => daySummary({ day: 'Heute', today: true, time, tasks, dates }, tr);
  it('nachts: schon morgen, zuerst schlafen', () => {
    assert.equal(today('00:26', six, 2), 'Du hast Dir morgen (ooh, ist ja schon 00:26) ganz schön was vorgenommen, dazu zwei Termine. Go Tiger! Zuerst aber schlafen.');
    assert.equal(today('00:26', six, 0), 'Du hast Dir morgen (ooh, ist ja schon 00:26) ganz schön was vorgenommen. Go Tiger! Zuerst aber schlafen.');
    assert.equal(today('01:05', two, 1), 'Morgen (ooh, ist ja schon 01:05) stehen Klavier und Tatum anrufen an, dazu ein Termin. Zuerst aber schlafen.');
    assert.equal(today('04:59', ['Yoga'], 0), 'Morgen (ooh, ist ja schon 04:59) steht Yoga an. Zuerst aber schlafen.');
    assert.equal(today('02:00', [], 2), 'Morgen (ooh, ist ja schon 02:00) hast Du zwei Termine. Zuerst aber schlafen.');
    assert.equal(today('02:00', [], 0), '');
  });
  it('morgens', () => {
    assert.equal(today('05:00', six, 2), 'Guten Morgen! 6 Vorhaben und zwei Termine. Go Tiger!');
    assert.equal(today('08:00', six, 0), 'Guten Morgen! 6 Vorhaben. Go Tiger!');
    assert.equal(today('10:59', two, 1), 'Heute auf dem Zettel: Klavier und Tatum anrufen. Dazu einen Termin.');
  });
  it('tagsüber', () => {
    assert.equal(today('11:00', six, 2), 'Noch 6 Vorhaben offen, dazu zwei Termine. Du schaffst das.');
    assert.equal(today('14:00', two, 1), 'Noch offen: Klavier und Tatum anrufen. Dazu einen Termin.');
    assert.equal(today('14:00', two, 3), 'Noch offen: Klavier und Tatum anrufen. Dazu ganze 3 Termine. WTF.');
    assert.equal(today('14:00', [], 1), 'Du hast heute einen Termin.');
  });
  it('abends', () => {
    assert.equal(today('18:00', six, 0), 'Noch 6 Vorhaben offen. Was heute nicht mehr klappt, darf auf morgen.');
    assert.equal(today('22:00', two, 0), 'Für heute noch offen: Klavier und Tatum anrufen. Dann ist Feierabend.');
    assert.equal(today('23:59', two, 1), 'Für heute noch offen: Klavier und Tatum anrufen. Dazu einen Termin. Dann ist Feierabend.');
  });
  it('drei Vorhaben noch beim Namen, ab vier die Zahl', () => {
    assert.equal(today('14:00', ['A', 'B', 'C'], 0), 'Noch offen: A, B und C.');
    assert.equal(today('14:00', ['A', 'B', 'C', 'D'], 0), 'Noch 4 Vorhaben offen. Du schaffst das.');
  });
  it('andere Tage mit vielen Vorhaben', () => {
    assert.equal(daySummary({ day: 'Morgen', today: false, tasks: six, dates: 2 }, tr), 'Für morgen hast Du Dir 6 Vorhaben vorgenommen. Dazu zwei Termine.');
    assert.equal(daySummary({ day: 'Mo, 30.11.', today: false, tasks: six, dates: 0 }, tr), 'Für Mo, 30.11. hast Du Dir 6 Vorhaben vorgenommen.');
    assert.equal(
      daySummary({ day: 'Mi, 25.11.', today: false, tasks: [], dates: 0, past: { done: six, missed: ['A', 'B', 'C', 'D'] } }, tr),
      'Am Mi, 25.11. hast Du 6 Vorhaben geschafft. Stark. 4 sind ausgefallen.',
    );
  });
});
