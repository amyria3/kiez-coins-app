import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import { calendarUrl, devicesFor, type PushDevice } from '../supabase/functions/push/geraete';

const ID = '0f8fad5b-d9cb-469f-a165-70867728950e';
type D = PushDevice & { n: string };
const web: D = { n: 'web', kind: 'web' };
const kiez: D = { n: 'kiez', kind: 'expo', app: 'kiezcoins' };
const alt: D = { n: 'alt', kind: 'expo' };
const kal: D = { n: 'kal', kind: 'expo', app: 'kalender' };
const names = (l: D[]) => l.map((d) => d.n);

describe('Mitteilungen je App (2026-12-28)', () => {
  it('ohne Kalender-App wie bisher: alles an KiezCoins und Web', () => {
    assert.deepEqual(names(devicesFor('reminders', [web, kiez, alt])), ['web', 'kiez', 'alt']);
    assert.deepEqual(names(devicesFor('messages', [web, kiez])), ['web', 'kiez']);
  });
  it('mit Kalender-App: Erinnerungen nur dorthin und an Web, nichts doppelt', () => {
    assert.deepEqual(names(devicesFor('reminders', [web, kiez, alt, kal])), ['web', 'kal']);
  });
  it('Nachrichten und der Rest nie an den Kalender', () => {
    for (const c of ['messages', 'comments', 'groups', 'news', 'challenges']) assert.deepEqual(names(devicesFor(c, [kiez, kal])), ['kiez']);
  });
  it('Link für den Kalender', () => {
    assert.equal(calendarUrl(`/routine/${ID}`), `/neu?id=${ID}`);
    assert.equal(calendarUrl(`/routine/${ID}?ort=Kiezladen&konto=${ID}`), `/neu?konto=${ID}&ort=Kiezladen&id=${ID}`);
    assert.equal(calendarUrl(`/routine?tag=2026-12-30&karte=g%3A${ID}`), `/neu?gruppe=${ID}`);
    assert.equal(calendarUrl('/routine?tag=2026-12-30&karte=e%3Aabc'), '/?tag=2026-12-30');
    assert.equal(calendarUrl('/routine'), '/');
  });
});
