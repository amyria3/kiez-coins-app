import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import { alarmMinutes, conferenceLink, htmlToText, personOf, recurrenceOf, uniquePeople, webUrl } from '../packages/daten/data/calendarDetails';

// Alles übernehmen, was ein Termin mitbringt (Maria Arkadieff, 2026-12-28). Gegenstück für die Edge Function:
// supabase/functions/kalender/termine_test.ts
describe('Beschreibung aus HTML', () => {
  it('macht aus Google-HTML Text mit Zeilen und Links', () => {
    assert.equal(
      htmlToText('Hallo<br>Agenda: <a href="https://x.org/a">hier</a><br><a href="https://meet.google.com/abc">https://meet.google.com/abc</a>'),
      'Hallo\nAgenda: hier (https://x.org/a)\nhttps://meet.google.com/abc',
    );
  });
  it('lässt reinen Text, wie er ist, und entfernt nur Googles Trennlinie', () => {
    assert.equal(htmlToText('a < b\nc'), 'a < b\nc');
    assert.equal(htmlToText('Text\n-::~:~::~:~::-\nMeet'), 'Text\n\nMeet');
  });
  it('Listen, Absätze, Zeichen', () => {
    assert.equal(htmlToText('<p>Eins &amp; zwei</p><ul><li>a</li><li>b</li></ul>'), 'Eins & zwei\n\n• a\n• b');
    assert.equal(htmlToText('<a href="mailto:a@b.de">a@b.de</a>'), 'a@b.de');
    assert.equal(htmlToText('<a href="javascript:alert(1)">klick</a>'), 'klick');
    assert.equal(htmlToText('   '), undefined);
  });
});

describe('Personen', () => {
  it('Name und Mail, Antwort, Rolle, Art', () => {
    assert.deepEqual(personOf('mailto:anna@example.org', { cn: '"Anna B."', partstat: 'ACCEPTED', role: 'CHAIR', cutype: 'INDIVIDUAL' }), {
      name: 'Anna B.',
      email: 'anna@example.org',
      status: 'accepted',
      role: 'chair',
      kind: 'person',
    });
  });
  it('nur Mail, wenn CN die Mail ist (Google bei Gästen ohne Namen)', () => {
    assert.deepEqual(personOf('mailto:ben@example.org', { cn: 'ben@example.org', partstat: 'NEEDS-ACTION' }), { email: 'ben@example.org', status: 'pending' });
  });
  it('nur Name, wenn es keine Mail gibt; Link, wenn die Adresse eine Seite ist', () => {
    assert.deepEqual(personOf('urn:uuid:1234', { cn: 'Carla' }), { name: 'Carla' });
    assert.deepEqual(personOf('https://example.org/u/dora', { cn: 'Dora' }), { name: 'Dora', link: 'https://example.org/u/dora' });
    assert.equal(personOf('urn:uuid:5f0c6a1e-1111-2222-3333-444455556666', {}), undefined);
  });
  it('dieselbe Person nur einmal', () => {
    const a = personOf('mailto:a@x.de', { cn: 'A' });
    assert.equal(uniquePeople([a, personOf('mailto:A@x.de', {}), undefined]).length, 1);
  });
});

describe('Videoanruf', () => {
  it('eigenes Feld vor Text, sonst erster bekannter Link', () => {
    assert.equal(conferenceLink(['https://meet.google.com/abc-defg-hij'], ['https://zoom.us/j/1']), 'https://meet.google.com/abc-defg-hij');
    assert.equal(conferenceLink(['', 'kein link'], ['Ort: Büro', 'Hier: https://us02web.zoom.us/j/8123?pwd=xy.']), 'https://us02web.zoom.us/j/8123?pwd=xy');
    assert.equal(conferenceLink([], ['https://example.org/kein-anruf']), undefined);
  });
  it('nimmt nur http und https', () => {
    assert.equal(webUrl('javascript:alert(1)'), undefined);
    assert.equal(webUrl(' https://x.org/a '), 'https://x.org/a');
  });
});

describe('Wiederholung und Erinnerung', () => {
  it('liest die Regel', () => {
    assert.deepEqual(recurrenceOf('RRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE;UNTIL=20270331T220000Z'), {
      freq: 'weekly',
      interval: 2,
      byDay: ['MO', 'WE'],
      until: '2027-03-31T22:00:00Z',
      rule: 'FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE;UNTIL=20270331T220000Z',
    });
    assert.deepEqual(recurrenceOf('FREQ=MONTHLY;BYDAY=-1FR;COUNT=6'), { freq: 'monthly', byDay: ['-1FR'], count: 6, rule: 'FREQ=MONTHLY;BYDAY=-1FR;COUNT=6' });
    assert.equal(recurrenceOf('FREQ=SOMETIMES'), undefined);
  });
  it('Minuten vor Beginn', () => {
    assert.equal(alarmMinutes('-PT10M'), 10);
    assert.equal(alarmMinutes('-P1D'), 1440);
    assert.equal(alarmMinutes('-PT1H30M'), 90);
    assert.equal(alarmMinutes('PT0S'), -0);
    assert.equal(alarmMinutes('PT15M'), -15);
    assert.equal(alarmMinutes('quatsch'), undefined);
  });
});
