import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

/**
 * Verlorener Haken (Maria Arkadieff, 2026-12-30: „ich war heute schon spazieren und habs auch in der App abgehackt“, in
 * der Datenbank kam nichts an). In KiezCoins Social öffnet „Erledigt“ die Seite `routine/[id]`, die beim Verlassen von
 * selbst abhakt. Lud die Aufgabe noch, als man zurückging, hakte nichts ab, ohne Meldung.
 */
const src = readFileSync('src/app/routine/[id].tsx', 'utf8');

describe('Erledigt-Seite: Verlassen hakt immer ab', () => {
  it('auch während die Aufgabe noch lädt: über die id aus der Adresse', () => {
    assert.match(src, /if \(!id \|\| sent\.current\) return;/);
    assert.match(src, /markReminderDone\(id\)/);
    assert.match(src, /armed && reminder !== null && !reminder\?\.startedChallengeId && !failed\)/);
    assert.match(src, /live\.current = leaveArmed && !stopped;/);
  });
  it('nicht gespeichert: eine Meldung, denn die Karte ist dann noch offen', () => {
    assert.match(src, /if \(doneId\) return void cheerIfDayDone\(\);\s*Alert\.alert\(t\('Hat nicht geklappt'\), t\('Der Haken ist nicht gespeichert, der Eintrag ist noch offen\.'\)\);/);
  });
});
