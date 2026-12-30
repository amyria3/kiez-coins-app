// Kalender für Routine (Daria, 2026-11-10). Erstmal nur für Daria sichtbar (App: useRoutineEnabled).
//
// 1. Export als Kalender-Abo, ohne Anmeldung (Kalender-Apps schicken keine):
//      GET /functions/v1/kalender?abo=<token>   → text/calendar mit den Erinnerungen der Person
//    Den Token liefert die SQL-Funktion routine_feed_token (Migration 20261110000300_kalender).
//    Exportiert werden einmalige Erinnerungen und feste Wochentage; „x-mal pro Woche“ hat keine Zeit im Kalender.
//    Dazu die gemeinsamen Einträge, die die Person im Kalender sieht (SQL `routine_feed_group_entries`, 2026-12-30),
//    mit „Aus <Gruppe>“ in der Beschreibung.
//
// 2. Import aus eigenen Kalendern, mit Anmeldung der Person im Header Authorization:
//      POST { action: 'events', days?: number, cancelled?: boolean }
//        → { events: [{ id, title, start, end, allDay, calendar, calBooking?, location?, …EventDetails }] }
//    calBooking: Buchungsnummer bei Terminen aus Cal.com (2026-11-25), die App bietet damit „Absagen“ über Cal.com an.
//    EventDetails (Maria Arkadieff, 2026-12-28: „Es sollen keine Informationen verloren gehen“): Beschreibung, Link,
//    Videoanruf, Organisator:in, Teilnehmende, Wiederholung, Kategorien, Anhänge, Erinnerungen und alle übrigen Angaben,
//    Felder in packages/daten/data/calendarDetails.ts. Abgesagte Termine nur mit `cancelled: true`: Ältere App-Versionen kennen
//    `status` nicht und würden sie als stattfindend zeigen. Mitgeschickte Dateien (Outlook) legt anhaenge.ts im privaten
//    Speicher `kalender-anhaenge` ab, in `attachments` steht dann ein Link, der nach 7 Tagen abläuft.
//    Liest die iCal-Adressen aus routine_calendars (nur die eigenen, RLS) und gibt die Termine der nächsten
//    `days` Tage zurück, nur von Kalendern mit Schalter an (Spalte shown, Migration 20261113000100) (Standard 14, höchstens 60). Der Abruf läuft hier, weil Google und iCloud dem Browser
//    den Abruf verbieten (CORS).
//
// 3. Abgleich für Mitteilungen: POST { action: 'sync' }, siehe sync() unten.
//
// Deploy ohne JWT-Prüfung, da das Abo ohne Anmeldung kommt; POST prüft die Anmeldung selbst:
//   npx supabase functions deploy kalender --no-verify-jwt
// SUPABASE_URL, SUPABASE_ANON_KEY und SUPABASE_SERVICE_ROLE_KEY stellt Supabase selbst bereit. Keine weiteren Secrets.
import { createClient } from 'npm:@supabase/supabase-js@2';

import { GRENZEN, anschluss, grenze, istIntern, regeln, zuViele } from '../_shared/grenze.ts';
import { cleanup, withStoredFiles } from './anhaenge.ts';
import { eventsOf, type Out } from './termine.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};
const reply = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const WEEKDAY = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
const FETCH_TIMEOUT_MS = 10_000;
// Mit mitgeschickten Dateien (bis 10 MB, als Base64 gut 13 MB) werden Kalender groß (2026-12-28, vorher 5 MB)
const MAX_ICS_BYTES = 25_000_000;

type Reminder = {
  id: string;
  want: string;
  description: string | null;
  per_week: number | null;
  weekdays: number[] | null;
  at_time: string | null;
  on_date: string | null;
  until_time: string | null;
  required: boolean | null;
  created_at: string;
};

/** Gemeinsamer Eintrag (Tabelle group_entries), soweit das Abo ihn braucht */
type GroupEntry = Omit<Reminder, 'per_week' | 'required'> & { group_id: string };

// ---------- Export ----------

/** Text für iCalendar: Backslash, Komma, Semikolon und Zeilenumbruch maskieren */
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
/** Zeilen über 70 Zeichen falten (RFC 5545) */
const fold = (line: string) => {
  const parts: string[] = [];
  for (let i = 0; i < line.length; i += 70) parts.push((i ? ' ' : '') + line.slice(i, i + 70));
  return parts.join('\r\n');
};
const ymd = (date: string) => date.replaceAll('-', '');
const hms = (time: string) => time.slice(0, 5).replace(':', '') + '00';
const cap = (s: string) => (s ? s[0].toLocaleUpperCase('de') + s.slice(1) : s);
const addDay = (date: string) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};
/** Uhrzeit plus Minuten, höchstens 23:59 */
const plusMinutes = (time: string, minutes: number) => {
  const [h, m] = time.split(':').map(Number);
  const total = Math.min(h * 60 + m + minutes, 23 * 60 + 59);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};
/** Erster Tag ab `from` (JJJJ-MM-TT), der einer der Wochentage ist (1 = Montag) */
const firstWeekday = (from: string, days: number[]) => {
  const d = new Date(`${from}T00:00:00Z`);
  for (let i = 0; i < 7; i++) {
    const iso = ((d.getUTCDay() + 6) % 7) + 1;
    if (days.includes(iso)) break;
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return d.toISOString().slice(0, 10);
};

/**
 * Zeiten ohne Zeitzone („floating“): Der Kalender zeigt sie in der Zeitzone, in der man gerade ist, so wie die App.
 * „um“: 30 Minuten ab der Uhrzeit. „von … bis“: genau so. „bis“: ganztägig, die Uhrzeit steht im Titel.
 */
function toEvent(r: Reminder, stamp: string, group?: string): string[] | null {
  const title = cap(r.want);
  const notes = group
    ? [`Aus ${group}`, r.description ?? ''].filter(Boolean).join('\n')
    : [r.description ?? '', r.on_date ? (r.required === false ? 'Optional' : 'Pflicht') : ''].filter(Boolean).join('\n');
  let when: string[];
  let summary = title;
  if (r.on_date) {
    if (r.at_time && r.until_time) {
      when = [`DTSTART:${ymd(r.on_date)}T${hms(r.at_time)}`, `DTEND:${ymd(r.on_date)}T${hms(r.until_time)}`];
    } else if (r.at_time) {
      when = [`DTSTART:${ymd(r.on_date)}T${hms(r.at_time)}`, `DTEND:${ymd(r.on_date)}T${hms(plusMinutes(r.at_time, 30))}`];
    } else {
      if (r.until_time) summary = `${title} (bis ${r.until_time.slice(0, 5)})`;
      when = [`DTSTART;VALUE=DATE:${ymd(r.on_date)}`, `DTEND;VALUE=DATE:${ymd(addDay(r.on_date))}`];
    }
  } else if (r.weekdays?.length) {
    const start = firstWeekday(r.created_at.slice(0, 10), r.weekdays);
    const rule = `RRULE:FREQ=WEEKLY;BYDAY=${r.weekdays.map((d) => WEEKDAY[d - 1]).join(',')}`;
    // Feste Tage mit „bis“ oder „von … bis“ wie einmalige (Daria, 2026-11-16)
    if (r.at_time && r.until_time) {
      when = [`DTSTART:${ymd(start)}T${hms(r.at_time)}`, `DTEND:${ymd(start)}T${hms(r.until_time)}`, rule];
    } else if (r.at_time) {
      when = [`DTSTART:${ymd(start)}T${hms(r.at_time)}`, `DTEND:${ymd(start)}T${hms(plusMinutes(r.at_time, 30))}`, rule];
    } else {
      if (r.until_time) summary = `${title} (bis ${r.until_time.slice(0, 5)})`;
      when = [`DTSTART;VALUE=DATE:${ymd(start)}`, `DTEND;VALUE=DATE:${ymd(addDay(start))}`, rule];
    }
  } else {
    return null;
  }
  return [
    'BEGIN:VEVENT',
    `UID:${r.id}@${group ? 'gruppe' : 'routine'}.kiezcoins.de`,
    `DTSTAMP:${stamp}`,
    ...when,
    `SUMMARY:${esc(summary)}`,
    ...(notes ? [`DESCRIPTION:${esc(notes)}`] : []),
    'END:VEVENT',
  ];
}

async function feed(req: Request, token: string): Promise<Response> {
  if (!/^[0-9a-f-]{36}$/i.test(token)) return new Response('Not found', { status: 404 });
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  // Aufrufgrenze ohne Anmeldung (2026-12-28, ../_shared/grenze.ts): je Anschluss, je Abo und für alle, vor dem
  // Nachschlagen. Kalender-Apps holen ein Abo etwa stündlich, Google und Apple oft von gemeinsamen Adressen aus.
  const halt = await grenze(admin, [
    ...regeln('kalender-abo', await anschluss(req)),
    { k: `kalender-abo:${token.toLowerCase()}`, n: GRENZEN['kalender-abo'].jeAbo, s: 3600 },
  ]);
  if (halt) return zuViele(cors, halt);
  const { data: owner } = await admin.from('routine_feeds').select('user_id, paused').eq('token', token).maybeSingle();
  if (!owner) return new Response('Not found', { status: 404 });
  // Export aus (Daria, 2026-11-13): leerer Kalender, damit das Abo gültig bleibt und die Termine verschwinden
  const { data } = owner.paused ? { data: [] } : await admin
    .from('reminders')
    .select('id, want, description, per_week, weekdays, at_time, on_date, until_time, required, created_at')
    .eq('user_id', owner.user_id)
    .is('archived_at', null);
  const { data: shared } = owner.paused ? { data: [] } : await admin.rpc('routine_feed_group_entries', { p_user: owner.user_id });
  const groupIds = [...new Set(((shared ?? []) as GroupEntry[]).map((e) => e.group_id))];
  const { data: groups } = groupIds.length ? await admin.from('groups').select('id, name').in('id', groupIds) : { data: [] };
  const groupName = new Map(((groups ?? []) as { id: string; name: string }[]).map((g) => [g.id, g.name]));
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const events = [
    ...((data ?? []) as Reminder[]).map((r) => toEvent(r, stamp)),
    // Fehlt die Funktion noch (Migration nicht eingespielt), bleibt es bei den eigenen Erinnerungen
    ...((shared ?? []) as GroupEntry[]).map((e) =>
      toEvent({ ...e, per_week: null, required: null }, stamp, groupName.get(e.group_id) ?? 'Gruppe'),
    ),
  ].filter((e): e is string[] => !!e);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//KiezCoins//Routine//DE',
    'CALSCALE:GREGORIAN',
    'X-WR-CALNAME:KiezCoins Routine',
    // Zeiten ohne Zeitzone liest Google im Abo als UTC: 14:00 erschien als 15:00 (Daria, 2026-11-28). Diese Angabe
    // legt fest, in welcher Zeitzone sie gemeint sind. Apple und Outlook zeigen sie weiter in Ortszeit.
    'X-WR-TIMEZONE:Europe/Berlin',
    'REFRESH-INTERVAL;VALUE=DURATION:PT1H',
    'X-PUBLISHED-TTL:PT1H',
    ...events.flat(),
    'END:VCALENDAR',
  ];
  return new Response(lines.map(fold).join('\r\n') + '\r\n', {
    headers: { ...cors, 'Content-Type': 'text/calendar; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

// ---------- Import ----------

/** Nur öffentliche https-Adressen, keine IPs und kein localhost (die Funktion ruft die Adresse selbst auf) */
function safeUrl(value: string): string | null {
  try {
    const url = new URL(value.trim().replace(/^webcal:\/\//i, 'https://'));
    if (url.protocol !== 'https:') return null;
    const host = url.hostname.toLowerCase();
    if (host === 'localhost' || !host.includes('.') || /^[\d.]+$/.test(host) || host.includes(':') || host.endsWith('.local') || host.endsWith('.internal') || url.port) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/**
 * Lädt eine iCal-Datei. Sicherheit (2026-11-14): Weiterleitungen folgt die Funktion selbst und prüft jedes Ziel mit
 * safeUrl, höchstens 3. Vorher folgte fetch blind, eine öffentliche Adresse konnte so auf interne Adressen umleiten.
 * Der Inhalt wird beim Lesen gezählt und über MAX_ICS_BYTES abgebrochen, statt erst alles in den Speicher zu laden.
 */
async function fetchIcs(start: string): Promise<string | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
  try {
    let url: string | null = start;
    let res: Response | null = null;
    for (let hop = 0; hop <= 3 && url; hop++) {
      res = await fetch(url, { signal: ctrl.signal, redirect: 'manual', headers: { Accept: 'text/calendar' } });
      if (res.status < 300 || res.status >= 400) break;
      const next = res.headers.get('location');
      await res.body?.cancel();
      url = next ? safeUrl(new URL(next, url).toString()) : null;
      res = null;
    }
    if (!res || !res.ok || !res.body) return null;
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > MAX_ICS_BYTES) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let at = 0;
    for (const c of chunks) {
      bytes.set(c, at);
      at += c.length;
    }
    const text = new TextDecoder().decode(bytes);
    return text.includes('BEGIN:VCALENDAR') ? text : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const params = new URL(req.url).searchParams;
  if (req.method === 'GET') return feed(req, params.get('abo') ?? '');
  if (req.method !== 'POST') return reply({ error: 'method' }, 405);

  let input: Record<string, unknown>;
  try {
    input = await req.json();
  } catch {
    return reply({ error: 'input' }, 400);
  }
  // Abgleich nur für den stündlichen Datenbank-Auftrag (2026-12-28): Kopfzeile x-kiez-intern, ../_shared/grenze.ts.
  // Ohne eingespielte Migration (kein Schlüssel) wie bisher, sync bremst sich selbst auf alle 20 Minuten.
  if (input.action === 'sync') {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
    if ((await istIntern(req, admin)) === false) return reply({ error: 'auth' }, 401);
    return sync();
  }

  const asUser = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    auth: { persistSession: false },
  });
  const { data: auth } = await asUser.auth.getUser();
  if (!auth.user || auth.user.is_anonymous) return reply({ error: 'auth' }, 401);

  if (input.action !== 'events') return reply({ error: 'action' }, 400);
  // Aufrufgrenze je Konto (2026-12-28, ../_shared/grenze.ts), bevor die Kalender geladen werden
  const limiter = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const halt = await grenze(limiter, regeln('kalender', auth.user.id));
  if (halt) return zuViele(cors, halt);

  const days = Math.min(Math.max(Number(input.days) || 14, 1), 60);
  const from = new Date();
  from.setUTCHours(0, 0, 0, 0);
  from.setUTCDate(from.getUTCDate() - 1);
  const to = new Date(Date.now() + days * 24 * 3600_000);

  // Nur Kalender, deren Schalter an ist (Daria, 2026-11-13)
  const { data: calendars } = await asUser.from('routine_calendars').select('id, name, url').eq('shown', true);
  const results = await Promise.all(
    ((calendars ?? []) as { id: string; name: string; url: string }[]).map(async (c) => {
      const url = safeUrl(c.url);
      const text = url ? await fetchIcs(url) : null;
      if (!text) return { id: c.id, error: 'laden', events: [] as Out[] };
      try {
        return { id: c.id, events: eventsOf(text, c.name, from, to, input.cancelled === true) };
      } catch {
        return { id: c.id, error: 'lesen', events: [] as Out[] };
      }
    }),
  );
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });
  const events = (await withStoredFiles(admin, auth.user.id, results.flatMap((r) => r.events))).sort((a, b) => a.start.localeCompare(b.start));
  const errors = Object.fromEntries(results.filter((r) => r.error).map((r) => [r.id, r.error]));
  return reply({ events, errors });
});

/**
 * Eine Zeile in routine_calendar_events (Migration 20261228000300_termin_details): alles, was der Termin mitbringt.
 * Abgesagte kommen gar nicht erst hierher (eventsOf ohne `withCancelled`), so zählen Tagesplan und Mitteilungen sie nicht.
 */
const rowOf = (c: { id: string; user_id: string }) => (e: Out) => {
  const {
    id, title, start, end, allDay, calendar: _calendar, calBooking: _calBooking, location, embedded: _embedded,
    description, url, status, conference, organizer, attendees, categories, recurrence, ...details
  } = e;
  return {
    calendar_id: c.id,
    event_key: id.slice(0, 600),
    user_id: c.user_id,
    title: title.slice(0, 300),
    location: location ?? null,
    starts_at: allDay ? null : start,
    day: allDay ? start.slice(0, 10) : null,
    ends_at: !allDay && end ? end : null,
    end_day: allDay && end ? end.slice(0, 10) : null,
    description: description ?? null,
    url: url ?? null,
    status: status === 'tentative' ? 'tentative' : status === 'confirmed' ? 'confirmed' : null,
    conference_url: conference ?? null,
    organizer: organizer ?? null,
    attendees: attendees ?? [],
    categories: categories ?? [],
    recurrence: recurrence?.rule ?? null,
    details: recurrence ? { ...details, recurrence } : details,
    updated_at: new Date().toISOString(),
  };
};

/** Höchstens so oft gleicht `sync` ab, wer immer die Funktion aufruft */
const SYNC_EVERY_MS = 20 * 60_000;
/** Termine, die der Server für Mitteilungen kennt: ab jetzt 36 Stunden (Tagesplan morgen früh eingeschlossen) */
const SYNC_AHEAD_MS = 36 * 3600_000;

/**
 * 3. Abgleich für Mitteilungen (Maria, 2026-12-21, Migration 20261221000100_push_erinnerungen):
 *      POST { action: 'sync' }, stündlich vom Datenbank-Auftrag `kalender-abgleich`, ohne Anmeldung
 *    Holt die eingebundenen Kalender aller Personen, die Mitteilungen zu Erinnerungen und Terminen bekommen
 *    (reminder_push_people) und deren Kalender Schalter `shown` und `notify` an hat, und legt die Termine der nächsten
 *    36 Stunden in routine_calendar_events ab. Die Datenbank verschickt daraus Tagesplan und Mitteilungen.
 *    Schreibt nichts zurück an den Aufrufer außer Zahlen. Ein Aufruf öfter als alle 20 Minuten tut nichts.
 */
async function sync(): Promise<Response> {
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });
  const { data: last } = await admin.from('routine_calendar_syncs').select('at').order('at', { ascending: false }).limit(1);
  const lastAt = (last as { at: string }[] | null)?.[0]?.at;
  if (lastAt && Date.now() - new Date(lastAt).getTime() < SYNC_EVERY_MS) return reply({ skipped: true });
  await admin.from('routine_calendar_syncs').insert({ at: new Date().toISOString() });
  await admin.from('routine_calendar_syncs').delete().lt('at', new Date(Date.now() - 7 * 24 * 3600_000).toISOString());

  const { data: people } = await admin.rpc('reminder_push_people');
  const ids = ((people ?? []) as { user_id: string }[]).map((p) => p.user_id);
  if (!ids.length) return reply({ calendars: 0, files: await cleanup(admin).catch(() => 0) });
  const { data: calendars } = await admin
    .from('routine_calendars')
    .select('id, user_id, name, url')
    .in('user_id', ids)
    .eq('shown', true)
    .eq('notify', true);
  const from = new Date(Date.now() - 3600_000);
  const to = new Date(Date.now() + SYNC_AHEAD_MS);
  let saved = 0;
  const one = async (c: { id: string; user_id: string; name: string; url: string }) => {
    const url = safeUrl(c.url);
    const text = url ? await fetchIcs(url) : null;
    // Nicht erreichbar: Die bisherigen Termine bleiben, bis sie veralten
    if (!text) return;
    let events: Out[];
    try {
      events = await withStoredFiles(admin, c.user_id, eventsOf(text, c.name, from, to));
    } catch {
      return;
    }
    const rows = events.map(rowOf(c));
    // Erst alles dieses Kalenders weg, dann den neuen Stand: abgesagte und verschobene Termine verschwinden so mit
    await admin.from('routine_calendar_events').delete().eq('calendar_id', c.id);
    if (rows.length) {
      const { error } = await admin.from('routine_calendar_events').upsert(rows);
      if (!error) saved += rows.length;
    }
  };
  // Je 5 Kalender gleichzeitig, damit viele langsame Kalender die Laufzeit der Funktion nicht sprengen
  const list = (calendars ?? []) as { id: string; user_id: string; name: string; url: string }[];
  for (let i = 0; i < list.length; i += 5) await Promise.all(list.slice(i, i + 5).map(one));
  // Kalender, die abgeschaltet oder nicht mehr erreichbar sind: nach einem Tag weg
  await admin.from('routine_calendar_events').delete().lt('updated_at', new Date(Date.now() - 24 * 3600_000).toISOString());
  // Mitgeschickte Dateien: älter als 30 Tage oder ohne Kalender der Person weg (Migration 20261228000400)
  const files = await cleanup(admin).catch(() => 0);
  return reply({ calendars: (calendars ?? []).length, events: saved, files });
}
