// Prüft, dass beim Import nichts verloren geht (Maria Arkadieff, 2026-12-28). Aufruf aus dem Repo-Ordner:
//   deno test --node-modules-dir=none supabase/functions/kalender/termine_test.ts
// Die Beispiele haben die Form echter Exporte aus Google, iCloud und Outlook; Namen und Adressen sind ersetzt.
import { assert, assertEquals } from 'jsr:@std/assert@1';

import { eventsOf } from './termine.ts';

// Google und iCloud legen die Zeitzone als VTIMEZONE bei
const BERLIN = [
  'BEGIN:VTIMEZONE', 'TZID:Europe/Berlin',
  'BEGIN:DAYLIGHT', 'TZOFFSETFROM:+0100', 'TZOFFSETTO:+0200', 'TZNAME:CEST', 'DTSTART:19700329T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU', 'END:DAYLIGHT',
  'BEGIN:STANDARD', 'TZOFFSETFROM:+0200', 'TZOFFSETTO:+0100', 'TZNAME:CET', 'DTSTART:19701025T030000', 'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU', 'END:STANDARD',
  'END:VTIMEZONE',
].join('\r\n');
const ics = (...events: string[]) =>
  ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Google Inc//Google Calendar 70.9054//EN', BERLIN, ...events, 'END:VCALENDAR'].join('\r\n');

const GOOGLE = [
  'BEGIN:VEVENT',
  'DTSTART;TZID=Europe/Berlin:20270104T100000',
  'DTEND;TZID=Europe/Berlin:20270104T113000',
  'RRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=MO;UNTIL=20270331T220000Z',
  'DTSTAMP:20261228T120000Z',
  'ORGANIZER;CN=Anna Beispiel:mailto:anna@example.org',
  'UID:abc123@google.com',
  'ATTENDEE;CUTYPE=INDIVIDUAL;ROLE=REQ-PARTICIPANT;PARTSTAT=ACCEPTED;CN=Anna Beispiel;X-NUM-GUESTS=0:mailto:anna@example.org',
  'ATTENDEE;CUTYPE=INDIVIDUAL;ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;CN=ben@example.org;X-NUM-GUESTS=0:mailto:ben@example.org',
  'ATTENDEE;CUTYPE=INDIVIDUAL;ROLE=OPT-PARTICIPANT;PARTSTAT=DECLINED;CN=Carla Muster:mailto:carla@example.org',
  'ATTENDEE;CUTYPE=ROOM;ROLE=NON-PARTICIPANT;PARTSTAT=ACCEPTED;CN=Raum 3:mailto:c_room3@resource.calendar.google.com',
  'X-GOOGLE-CONFERENCE:https://meet.google.com/abc-defg-hij',
  'CREATED:20261201T090000Z',
  'DESCRIPTION:Bitte <b>pünktlich</b>.<br>Agenda: <a href="https://example.org/agenda">Agenda</a><br><br>-::~:~::~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~:~::~:~::-<br>Über Google Meet teilnehmen: <a href="https://meet.google.com/abc-defg-hij">https://meet.google.com/abc-defg-hij</a>',
  'LAST-MODIFIED:20261227T100000Z',
  'LOCATION:Café Fleury\\, Karl-Heine-Straße 1\\, Leipzig',
  'SEQUENCE:2',
  'STATUS:CONFIRMED',
  'SUMMARY:Planung',
  'TRANSP:OPAQUE',
  'CLASS:PRIVATE',
  'CATEGORIES:Arbeit,KiezCoins',
  'ATTACH;FILENAME=Plan.pdf;FMTTYPE=application/pdf:https://drive.google.com/file/d/xyz/view',
  'X-APPLE-TRAVEL-ADVISORY-BEHAVIOR:AUTOMATIC',
  'BEGIN:VALARM',
  'ACTION:DISPLAY',
  'TRIGGER:-PT10M',
  'END:VALARM',
  'END:VEVENT',
  // Einzeltermin der Serie abgesagt
  'BEGIN:VEVENT',
  'DTSTART;TZID=Europe/Berlin:20270118T100000',
  'DTEND;TZID=Europe/Berlin:20270118T113000',
  'RECURRENCE-ID;TZID=Europe/Berlin:20270118T100000',
  'UID:abc123@google.com',
  'STATUS:CANCELLED',
  'SUMMARY:Planung',
  'END:VEVENT',
  // Einzeltermin verschoben, mit eigener Beschreibung
  'BEGIN:VEVENT',
  'DTSTART;TZID=Europe/Berlin:20270202T140000',
  'DTEND;TZID=Europe/Berlin:20270202T150000',
  'RECURRENCE-ID;TZID=Europe/Berlin:20270201T100000',
  'UID:abc123@google.com',
  'DESCRIPTION:Diesmal Dienstag',
  'SUMMARY:Planung (verschoben)',
  'STATUS:TENTATIVE',
  'END:VEVENT',
].join('\r\n');

const OUTLOOK = [
  'BEGIN:VEVENT',
  'UID:040000008200E00074C5B7101A82E008',
  'DTSTART:20270105T080000Z',
  'DTEND:20270105T090000Z',
  'SUMMARY:Abstimmung',
  'DESCRIPTION:Bitte vorher lesen.\\n',
  'X-ALT-DESC;FMTTYPE=text/html:<html><body><p>Bitte vorher lesen.</p></body></html>',
  'X-MICROSOFT-SKYPETEAMSMEETINGURL:https://teams.microsoft.com/l/meetup-join/19%3ameeting_abc%40thread.v2/0',
  'X-MICROSOFT-CDO-BUSYSTATUS:FREE',
  'ORGANIZER:mailto:dora@example.com',
  'PRIORITY:1',
  'URL:https://example.com/termin/42',
  'END:VEVENT',
].join('\r\n');

const ALL_DAY = [
  'BEGIN:VEVENT',
  'UID:urlaub@icloud.com',
  'DTSTART;VALUE=DATE:20270108',
  'DTEND;VALUE=DATE:20270111',
  'SUMMARY:Urlaub',
  'GEO:51.3397;12.3731',
  'COMMENT:Vertretung: Ben',
  'CONTACT:Ben\\, 0341 123456',
  'END:VEVENT',
].join('\r\n');

const CANCELLED = ['BEGIN:VEVENT', 'UID:weg@x', 'DTSTART:20270106T100000Z', 'DTEND:20270106T110000Z', 'SUMMARY:Fällt aus', 'STATUS:CANCELLED', 'END:VEVENT'].join('\r\n');

const FROM = new Date('2027-01-01T00:00:00Z');
const TO = new Date('2027-02-28T00:00:00Z');

Deno.test('Google: Beschreibung, Personen, Videoanruf, Serie, Anhang, Erinnerung, Übriges', () => {
  const events = eventsOf(ics(GOOGLE), 'Arbeit', FROM, TO);
  const first = events[0];
  assertEquals(first.title, 'Planung');
  assertEquals(first.start, '2027-01-04T09:00:00.000Z');
  assertEquals(first.end, '2027-01-04T10:30:00.000Z');
  assertEquals(first.location, 'Café Fleury, Karl-Heine-Straße 1, Leipzig');
  assert(first.description?.startsWith('Bitte pünktlich.\nAgenda: Agenda (https://example.org/agenda)'), first.description);
  assert(first.description?.endsWith('(https://example.org/agenda)\n\nÜber Google Meet teilnehmen: https://meet.google.com/abc-defg-hij'), first.description);
  assertEquals(first.conference, 'https://meet.google.com/abc-defg-hij');
  assertEquals(first.organizer, { name: 'Anna Beispiel', email: 'anna@example.org' });
  assertEquals(first.attendees, [
    { name: 'Anna Beispiel', email: 'anna@example.org', status: 'accepted', role: 'required', kind: 'person' },
    // Google schreibt die Mail in CN, wenn es keinen Namen gibt: Es bleibt die Mail
    { email: 'ben@example.org', status: 'pending', role: 'required', kind: 'person' },
    { name: 'Carla Muster', email: 'carla@example.org', status: 'declined', role: 'optional', kind: 'person' },
    { name: 'Raum 3', email: 'c_room3@resource.calendar.google.com', status: 'accepted', role: 'info', kind: 'room' },
  ]);
  assertEquals(first.recurrence?.freq, 'weekly');
  assertEquals(first.recurrence?.interval, 2);
  assertEquals(first.recurrence?.byDay, ['MO']);
  assertEquals(first.recurrence?.until, '2027-03-31T22:00:00Z');
  assertEquals(first.categories, ['Arbeit', 'KiezCoins']);
  assertEquals(first.attachments, [{ url: 'https://drive.google.com/file/d/xyz/view', name: 'Plan.pdf', type: 'application/pdf' }]);
  assertEquals(first.alarms, [10]);
  assertEquals(first.visibility, 'private');
  assertEquals(first.status, 'confirmed');
  assertEquals(first.free, undefined);
  assertEquals(first.timeZone, 'Europe/Berlin');
  assertEquals(first.created, '2026-12-01T09:00:00.000Z');
  assertEquals(first.modified, '2026-12-27T10:00:00.000Z');
  assertEquals(first.extra, { 'X-APPLE-TRAVEL-ADVISORY-BEHAVIOR': 'AUTOMATIC' });
});

Deno.test('Serie: abgesagter Einzeltermin fehlt, außer die App fragt danach; verschobener mit eigenen Angaben', () => {
  const starts = eventsOf(ics(GOOGLE), 'Arbeit', FROM, TO).map((e) => e.start);
  assertEquals(starts, ['2027-01-04T09:00:00.000Z', '2027-02-02T13:00:00.000Z', '2027-02-15T09:00:00.000Z']);
  const all = eventsOf(ics(GOOGLE), 'Arbeit', FROM, TO, true);
  const cancelled = all.find((e) => e.start === '2027-01-18T09:00:00.000Z');
  assertEquals(cancelled?.status, 'cancelled');
  const moved = all.find((e) => e.start === '2027-02-02T13:00:00.000Z')!;
  assertEquals(moved.title, 'Planung (verschoben)');
  assertEquals(moved.description, 'Diesmal Dienstag');
  assertEquals(moved.status, 'tentative');
  // Was die Ausnahme nicht nennt, kommt aus der Serie
  assertEquals(moved.organizer?.name, 'Anna Beispiel');
  assertEquals(moved.attendees?.length, 4);
  assertEquals(moved.recurrence?.freq, 'weekly');
});

Deno.test('Outlook: Teams-Link, frei, Priorität, Link, Mail ohne Namen', () => {
  const [e] = eventsOf(ics(OUTLOOK), 'Büro', FROM, TO);
  assertEquals(e.description, 'Bitte vorher lesen.');
  assertEquals(e.conference, 'https://teams.microsoft.com/l/meetup-join/19%3ameeting_abc%40thread.v2/0');
  assertEquals(e.free, true);
  assertEquals(e.priority, 1);
  assertEquals(e.url, 'https://example.com/termin/42');
  assertEquals(e.organizer, { email: 'dora@example.com' });
  assertEquals(e.extra, undefined);
});

Deno.test('Ganztägig über mehrere Tage, Ort als Koordinaten, Kommentar und Kontakt', () => {
  const [e] = eventsOf(ics(ALL_DAY), 'Privat', FROM, TO);
  assertEquals(e.allDay, true);
  assertEquals(e.start, '2027-01-08');
  assertEquals(e.end, '2027-01-11');
  assertEquals(e.geo, { lat: 51.3397, lon: 12.3731 });
  assertEquals(e.comment, 'Vertretung: Ben');
  assertEquals(e.contact, 'Ben, 0341 123456');
});

Deno.test('Ganz abgesagter Termin nur auf Nachfrage', () => {
  assertEquals(eventsOf(ics(CANCELLED), 'X', FROM, TO).length, 0);
  assertEquals(eventsOf(ics(CANCELLED), 'X', FROM, TO, true)[0].status, 'cancelled');
});

Deno.test('Outlook: mitgeschickte Datei kommt mit, zu große nur mit Name und Größe', () => {
  const big = 'A'.repeat(Math.ceil((10 * 1024 * 1024 + 4) / 3) * 4);
  const text = ics(
    [
      'BEGIN:VEVENT', 'UID:datei@x', 'DTSTART:20270108T100000Z', 'DTEND:20270108T110000Z', 'SUMMARY:Mit Datei',
      'ATTACH;ENCODING=BASE64;VALUE=BINARY;FMTTYPE=application/pdf;X-FILENAME=Plan.pdf:SGFsbG8g',
      ' V2VsdA==',
      `ATTACH;ENCODING=BASE64;VALUE=BINARY;FMTTYPE=video/mp4;X-FILENAME=Film.mp4:${big}`,
      'ATTACH;FMTTYPE=text/plain:https://example.org/a.txt',
      'END:VEVENT',
    ].join('\r\n'),
  );
  const [e] = eventsOf(text, 'Arbeit', FROM, TO);
  assertEquals(e.attachments, [{ url: 'https://example.org/a.txt', type: 'text/plain' }]);
  assertEquals(e.embedded?.map(({ base64, ...m }) => ({ ...m, base64 })), [{ name: 'Plan.pdf', type: 'application/pdf', size: 10, base64: 'SGFsbG8gV2VsdA==' }]);
  assertEquals(e.skippedFiles?.[0].name, 'Film.mp4');
  assert((e.skippedFiles?.[0].size ?? 0) > 10 * 1024 * 1024);
});
