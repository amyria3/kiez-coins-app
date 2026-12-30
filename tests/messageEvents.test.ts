import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { checkFound, findEvents, senderOf } from '../packages/daten/data/messageEvents';

// Dienstag, 29.12.2026, 22:00
const NOW = new Date(2026, 11, 29, 22, 0);
const one = (msg: string) => {
  const { events } = findEvents(msg, NOW);
  assert.equal(events.length, 1, JSON.stringify(events));
  return events[0];
};

describe('Termine aus Nachrichten (Maria, 2026-12-29)', () => {
  it('Tag mit Wochentag, Uhrzeit, Titel aus der Zeile', () => {
    const e = one('Sa 2.1. 19 Uhr Chorprobe');
    assert.deepEqual([e.title, e.onDate, e.atTime], ['Chorprobe', '2027-01-02', '19:00']);
  });
  it('Datum mit Jahr, Uhrzeit mit Punkt, Ort mit Label, ganze Nachricht als Beschreibung', () => {
    const msg = 'Hallo zusammen!\nElternabend am 14.01.2027 um 19.30 Uhr\nOrt: Aula, Schillerstraße 12\nBitte Bescheid geben';
    const e = one(msg);
    assert.deepEqual([e.title, e.onDate, e.atTime, e.place], ['Elternabend', '2027-01-14', '19:30', 'Aula, Schillerstraße 12']);
    assert.equal(e.text, msg);
  });
  it('morgen, halb 8, Adresse ohne Label', () => {
    const e = one('Treffen morgen um halb 8 bei Ali, Sonnenallee 45');
    assert.deepEqual([e.onDate, e.atTime, e.title], ['2026-12-30', '19:30', 'Treffen']);
    assert.equal(e.place, 'Ali, Sonnenallee 45');
  });
  it('Gruß weg, nur der Satz mit dem Tag, Ort aus „in der …“', () => {
    const e = one('Hallo! Elternabend am 14.01.2027 um 19.30 Uhr in der Aula, Schillerstraße 12. Bitte Bescheid geben, ob ihr kommt 🙏');
    assert.deepEqual([e.title, e.place, e.atTime], ['Elternabend', 'Aula, Schillerstraße 12', '19:30']);
  });
  it('Ort nach „im“ endet am Komma, wenn keine Adresse folgt', () => {
    const e = one('Konzert am 9.1. im Haus der Jugend, Eintritt frei');
    assert.deepEqual([e.title, e.place], ['Konzert', 'Haus der Jugend']);
  });
  it('Punkt eines Datums beendet keinen Satz', () => {
    assert.equal(one('Am 9.1. Konzert der Musikschule').title, 'Konzert der Musikschule');
  });
  it('„Guten Morgen“ ist kein Tag', () => {
    assert.equal(findEvents('Guten Morgen! Wie geht es Dir?', NOW).events.length, 0);
  });
  it('Zeitspanne „von … bis“', () => {
    const e = one('Flohmarkt Samstag von 10 bis 16 Uhr');
    assert.deepEqual([e.onDate, e.atTime, e.untilTime], ['2027-01-02', '10:00', '16:00']);
    assert.equal(e.title, 'Flohmarkt');
  });
  it('19–21 Uhr', () => {
    const e = one('Do 7.1. 19–21 Uhr Yoga');
    assert.deepEqual([e.onDate, e.atTime, e.untilTime, e.title], ['2027-01-07', '19:00', '21:00', 'Yoga']);
  });
  it('Englisch: Monatsname, pm, Link', () => {
    const e = one('Team call on January 5th at 3pm https://meet.google.com/abc-defg-hij');
    assert.deepEqual([e.onDate, e.atTime, e.link], ['2027-01-05', '15:00', 'https://meet.google.com/abc-defg-hij']);
    assert.equal(e.title, 'Team call');
  });
  it('„3. Januar“ ohne Jahr im Dezember: nächstes Jahr', () => {
    assert.equal(one('Geburtstag Oma 3. Januar').onDate, '2027-01-03');
  });
  it('vergangener Tag zählt nicht', () => {
    const f = findEvents('Weihnachtsfeier am 20.12. um 18 Uhr', NOW);
    assert.deepEqual([f.events.length, f.past], [0, 1]);
  });
  it('Hausnummern und Preise sind keine Uhrzeiten', () => {
    const e = one('Konzert am 9.1. um 20.15 im Haus 12, Eintritt 15 €');
    assert.equal(e.atTime, undefined);
    assert.equal(e.onDate, '2027-01-09');
  });
  it('„jeden Montag“ und „montags“ sind kein einzelner Termin', () => {
    assert.equal(findEvents('Wir treffen uns jeden Montag um 18 Uhr', NOW).events.length, 0);
    assert.equal(findEvents('Training montags 18 Uhr', NOW).events.length, 0);
  });
  it('WhatsApp-Kopfzeile: Bezug ist der Tag der Nachricht, ihr Datum kein Termin', () => {
    const e = one('[28.12.26, 09:12:44] Ali: Kommst Du morgen um 18 Uhr zum Kochen?');
    assert.deepEqual([e.onDate, e.atTime], ['2026-12-29', '18:00']);
    assert.doesNotMatch(e.text, /Ali:/);
  });
  it('Telegram-Kopfzeile in eigener Zeile', () => {
    const e = one('Sima, [29.12.2026 20:01]\nLesung Freitag 20 Uhr im Café Lindner');
    assert.deepEqual([e.onDate, e.atTime], ['2027-01-01', '20:00']);
  });
  it('mehrere Termine als Liste, Titel aus der Kopfzeile', () => {
    const { events } = findEvents('Probenplan Chor:\n- Sa 9.1. 19 Uhr\n- Sa 16.1. 19 Uhr\n- Sa 23.1. 18 Uhr\n- So 31.1. 11 Uhr Auftritt', NOW);
    assert.deepEqual(
      events.map((e) => [e.title, e.onDate, e.atTime]),
      [
        ['Probenplan Chor', '2027-01-09', '19:00'],
        ['Probenplan Chor', '2027-01-16', '19:00'],
        ['Probenplan Chor', '2027-01-23', '18:00'],
        ['Auftritt', '2027-01-31', '11:00'],
      ],
    );
    assert.equal(events[0].text, '- Sa 9.1. 19 Uhr');
  });
  it('Zeitraum „vom 4. bis 8.1.“ ist ein Termin', () => {
    const { events } = findEvents('Skifreizeit vom 4.1. bis 8.1.', NOW);
    assert.deepEqual(events.map((e) => e.onDate), ['2027-01-04']);
  });
  it('Uhrzeit in der Zeile darunter', () => {
    const e = one('Zahnarzt Dr. Weber, Mo 11.1.\n10:15');
    assert.deepEqual([e.onDate, e.atTime], ['2027-01-11', '10:15']);
    assert.match(e.title, /^Zahnarzt Dr\. Weber/);
  });
  it('„bis 18 Uhr“ ohne Anfang ist eine Frist', () => {
    const e = one('Formular am 15.1. bis 18 Uhr abgeben');
    assert.deepEqual([e.atTime, e.untilTime], [undefined, '18:00']);
  });
  it('ISO-Datum und 24-Stunden-Zeit', () => {
    const e = one('Deadline 2027-02-01 23:59 Projektbericht');
    assert.deepEqual([e.onDate, e.atTime], ['2027-02-01', '23:59']);
  });
});

describe('Vorschlag eines Modells prüfen', () => {
  it('lässt Ungültiges und Vergangenes weg', () => {
    const list = checkFound(
      [
        { title: 'Kino', onDate: '2027-01-08', atTime: '20:15' },
        { title: 'Alt', onDate: '2026-12-01' },
        { title: 'Kaputt', onDate: '2027-02-30' },
        { title: 'Zeit', onDate: '2027-01-08', atTime: '25:00' },
        { title: '', onDate: '2027-01-08' },
      ],
      'Kino Freitag',
      NOW,
    );
    assert.deepEqual(
      list.map((e) => [e.title, e.atTime]),
      [
        ['Kino', '20:15'],
        ['Zeit', undefined],
      ],
    );
  });
});

it('senderOf: Name aus der Kopfzeile, sonst nichts', () => {
  assert.equal(senderOf('[29.12.26, 21:02:13] Esra: Lass uns nach Silvester was machen!'), 'Esra');
  assert.equal(senderOf('29.12.26, 21:15 - Ali Demir: Kommst Du?'), 'Ali Demir');
  assert.equal(senderOf('Mira, [29.12.2026 21:15]\nTreffen wir uns mal?'), 'Mira');
  assert.equal(senderOf('Lass uns nach Silvester mal wieder was zusammen machen!'), undefined);
});

it('Einladung ohne Thema: Zweck und Absender werden der Titel', () => {
  const now = new Date(2026, 11, 29, 22, 0);
  const { events } = findEvents('Hey! Treffen wir uns Samstag um 15 Uhr im Café Kranzler zum Kaffee? LG Sam', now);
  assert.equal(events.length, 1);
  assert.equal(events[0].title, 'Kaffee mit Sam');
  assert.equal(events[0].place, 'Café Kranzler');
  assert.equal(events[0].atTime, '15:00');
  assert.equal(events[0].onDate, '2027-01-02');
  const plain = findEvents('Lass uns Freitag um 19 Uhr bei Ali was essen', now).events[0];
  assert.equal(plain.title, 'Treffen');
  assert.equal(plain.place, 'Ali');
});

it('Uhrzeit ohne Tag: Vorschlag am nächsten Tag, an dem die Uhrzeit noch kommt (Maria, 2026-12-30)', () => {
  const morning = new Date(2026, 11, 30, 9, 43);
  const found = findEvents('Ok dann vielleicht so um 10:00 (Kosmos)', morning);
  assert.equal(found.events.length, 0);
  assert.deepEqual(found.guess && [found.guess.title, found.guess.onDate, found.guess.atTime, found.guess.place], ['Treffen', '2026-12-30', '10:00', 'Kosmos']);
  // Schon vorbei: morgen; mit Kopfzeile kommt der Name in den Titel
  const later = findEvents('[30.12.26, 11:02] Esra: Ok dann vielleicht so um 10:00 (Kosmos)', new Date(2026, 11, 30, 11, 5)).guess;
  assert.deepEqual(later && [later.title, later.onDate], ['Treffen mit Esra', '2026-12-31']);
  // Zwei Uhrzeiten oder keine: kein Vorschlag
  assert.equal(findEvents('um 10 oder um 11 Uhr?', morning).guess, undefined);
  assert.equal(findEvents('Ruf mich an', morning).guess, undefined);
  // Mit Tag gibt es den Termin, keinen Vorschlag
  assert.equal(findEvents('Morgen um 10:00 (Kosmos)', morning).guess, undefined);
});

describe('Uhrzeiten in allen Schreibweisen (Maria Arkadieff, 2026-12-30: „30:00“ im Feld)', () => {
  const time = (msg: string) => {
    const e = one(msg);
    return [e.atTime, e.untilTime];
  };
  it('mit Punkt, Doppelpunkt, „um“ und Spanne', () => {
    assert.deepEqual(time('Am 3.1. um 13.30 Uhr Friseur'), ['13:30', undefined]);
    assert.deepEqual(time('Am 3.1. um 9:15 Zahnreinigung'), ['09:15', undefined]);
    assert.deepEqual(time('Am 3.1. um halb 2 Friseur'), ['13:30', undefined]);
    assert.deepEqual(time('Am 3.1. von 9 bis 11 Uhr Workshop'), ['09:00', '11:00']);
  });
  it('französisch und englisch', () => {
    assert.deepEqual(time('Sa 2.1. 13h30 Coiffeur'), ['13:30', undefined]);
    assert.deepEqual(time('Sa 2.1. 13 h 30 Coiffeur'), ['13:30', undefined]);
    assert.deepEqual(time('Sat 2.1. at 1:30 pm hairdresser'), ['13:30', undefined]);
  });
  it('unmögliche Uhrzeiten kommen nie ins Feld', () => {
    assert.equal(one('Am 3.1. um 30 Uhr Friseur').atTime, undefined);
    assert.equal(one('Am 3.1. um 25:00 Friseur').atTime, undefined);
  });
});
