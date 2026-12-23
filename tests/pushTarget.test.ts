import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { pushAccount, pushCategory, pushTarget, quietInOpenApp } from '../src/data/pushTarget';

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
  });
  it('Kategorie je Art', () => {
    assert.equal(pushCategory('reminders', `/routine/${ID}`), 'erinnerung');
    assert.equal(pushCategory('messages', `/chat/${ID}`), 'nachricht');
  });
  it('die Edge Function ordnet genauso zu', () => {
    const fn = readFileSync('supabase/functions/push/index.ts', 'utf8');
    assert.match(fn, /'reminders' && \/\^\\\/routine\\\/\[0-9a-f-\]\{36\}\(\[\?#\]\|\$\)\/i\.test\(url\)\) return 'erinnerung'/);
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
