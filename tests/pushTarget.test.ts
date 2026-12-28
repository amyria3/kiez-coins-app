import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { pushAccount, pushCategory, pushPlace, pushTarget, quietInOpenApp } from '../src/data/pushTarget';

const ID = '0b6f6c2e-6a8e-4c39-9d0a-2f1e3b4c5d6e';

describe('Knöpfe in Mitteilungen', () => {
  it('erkennt eigene Erinnerungen und Chats, auch mit Konto im Link', () => {
    assert.deepEqual(pushTarget(`/routine/${ID}`), { kind: 'reminder', id: ID });
    assert.deepEqual(pushTarget(`/routine/${ID}?konto=${ID}`), { kind: 'reminder', id: ID });
    assert.deepEqual(pushTarget(`/chat/${ID}`), { kind: 'chat', otherId: ID });
    assert.equal(pushAccount(`/chat/${ID}?konto=${ID}`), ID);
    assert.equal(pushAccount(`/chat/${ID}`), null);
  });
  it('Tagesplan, Termine und alles andere ohne Knöpfe', () => {
    assert.equal(pushTarget('/routine'), null);
    assert.equal(pushTarget('/routine/abc'), null);
    assert.equal(pushTarget(`/challenge/${ID}`), null);
    assert.equal(pushCategory('reminders', '/routine'), null);
    assert.equal(pushCategory('messages', `/routine/${ID}`), null);
    assert.equal(pushCategory('reminders', '/routine?tag=2026-12-29&karte=e%3Aabc'), null);
  });
  it('mit Ort: Google Maps, bei Terminen dazu „Termin anzeigen“ (2026-12-28)', () => {
    const event = '/routine?tag=2026-12-29&karte=e%3Aabc%40google.com&ort=Caf%C3%A9%20Fleury%2C%20Berlin';
    assert.equal(pushPlace(event), 'Café Fleury, Berlin');
    assert.equal(pushPlace(`${event}&konto=${ID}`), 'Café Fleury, Berlin');
    assert.equal(pushPlace('/routine?tag=2026-12-29'), null);
    assert.equal(pushPlace('/routine?ort=%E0%A4%A'), null);
    assert.equal(pushTarget(event), null);
    assert.equal(pushCategory('reminders', event), 'termin-ort');
    assert.equal(pushCategory('reminders', `/routine/${ID}?ort=K%C3%BCche`), 'erinnerung-ort');
    assert.deepEqual(pushTarget(`/routine/${ID}?ort=K%C3%BCche`), { kind: 'reminder', id: ID });
    assert.equal(pushCategory('showcase', event), null);
  });
  it('Kategorie je Art', () => {
    assert.equal(pushCategory('reminders', `/routine/${ID}`), 'erinnerung');
    assert.equal(pushCategory('messages', `/chat/${ID}`), 'nachricht');
  });
  it('die Edge Function ordnet genauso zu', () => {
    const fn = readFileSync('supabase/functions/push/index.ts', 'utf8');
    assert.match(fn, /'reminders' && \/\^\\\/routine\\\/\[0-9a-f-\]\{36\}\(\[\?#\]\|\$\)\/i\.test\(url\)\) return place \? 'erinnerung-ort' : 'erinnerung'/);
    assert.match(fn, /'reminders' && place && \/\^\\\/routine\(\[\?#\]\|\$\)\/i\.test\(url\)\) return 'termin-ort'/);
    assert.match(fn, /const place = \/\[\?&\]ort=\[\^&#\]\/\.test\(url\);/);
    assert.match(fn, /'messages' && \/\^\\\/chat\\\/\[0-9a-f-\]\{36\}\(\[\?#\]\|\$\)\/i\.test\(url\)\) return 'nachricht'/);
  });
});

describe('Still im offenen Chat', () => {
  it('Nachrichten schweigen, solange irgendein Chat offen ist', () => {
    assert.equal(quietInOpenApp(`/chat/${ID}`, `/chat/${ID}`), true);
    assert.equal(quietInOpenApp(`/chat/${ID}?konto=${ID}`, '/chat'), true);
    assert.equal(quietInOpenApp(`/chat/${ID}`, '/chat/0b6f6c2e-0000-4c39-9d0a-2f1e3b4c5d6e'), true);
  });
  it('anderswo und für Termine kommt die Mitteilung', () => {
    assert.equal(quietInOpenApp(`/chat/${ID}`, '/feed'), false);
    assert.equal(quietInOpenApp(`/chat/${ID}`, '/chatter'), false);
    assert.equal(quietInOpenApp(`/routine/${ID}`, `/chat/${ID}`), false);
  });
});
