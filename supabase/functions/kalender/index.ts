// Kalender für Routine (Daria, 2026-11-10). Erstmal nur für Daria sichtbar (App: useRoutineEnabled).
//
// 1. Export als Kalender-Abo, ohne Anmeldung (Kalender-Apps schicken keine):
//      GET /functions/v1/kalender?abo=<token>   → text/calendar mit den Erinnerungen der Person
//    Den Token liefert die SQL-Funktion routine_feed_token (Migration 20261110000300_kalender).
//    Exportiert werden einmalige Erinnerungen und feste Wochentage; „x-mal pro Woche“ hat keine Zeit im Kalender.
//
// 2. Import aus eigenen Kalendern, mit Anmeldung der Person im Header Authorization:
//      POST { action: 'events', days?: number }  → { events: [{ id, title, start, end, allDay, calendar, calBooking? }] }
//    calBooking: Buchungsnummer bei Terminen aus Cal.com (2026-11-25), die App bietet damit „Absagen“ über Cal.com an.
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
import ICAL from 'npm:ical.js@2.2.1';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};
const reply = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const WEEKDAY = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
const FETCH_TIMEOUT_MS = 10_000;
const MAX_ICS_BYTES = 5_000_000;
const MAX_OCCURRENCES = 500;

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
function toEvent(r: Reminder, stamp: string): string[] | null {
  const title = cap(r.want);
  const notes = [r.description ?? '', r.on_date ? (r.required === false ? 'Optional' : 'Pflicht') : ''].filter(Boolean).join('\n');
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
    `UID:${r.id}@routine.kiezcoins.de`,
    `DTSTAMP:${stamp}`,
    ...when,
    `SUMMARY:${esc(summary)}`,
    ...(notes ? [`DESCRIPTION:${esc(notes)}`] : []),
    'END:VEVENT',
  ];
}

async function feed(token: string): Promise<Response> {
  if (!/^[0-9a-f-]{36}$/i.test(token)) return new Response('Not found', { status: 404 });
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data: owner } = await admin.from('routine_feeds').select('user_id, paused').eq('token', token).maybeSingle();
  if (!owner) return new Response('Not found', { status: 404 });
  // Export aus (Daria, 2026-11-13): leerer Kalender, damit das Abo gültig bleibt und die Termine verschwinden
  const { data } = owner.paused ? { data: [] } : await admin
    .from('reminders')
    .select('id, want, description, per_week, weekdays, at_time, on_date, until_time, required, created_at')
    .eq('user_id', owner.user_id)
    .is('archived_at', null);
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const events = ((data ?? []) as Reminder[]).map((r) => toEvent(r, stamp)).filter((e): e is string[] => !!e);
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

/**
 * `calBooking`: Buchungsnummer, wenn der Termin aus Cal.com kommt (Daria, 2026-11-25); damit bietet die App „Absagen“ an.
 * `location`: Ort aus LOCATION (Maria, 2026-12-28: „Es muss natürlich die Location zeigen“), auf der Karte und in der
 * Mitteilung eine Stunde vorher.
 */
type Out = { id: string; title: string; start: string; end?: string; allDay: boolean; calendar: string; calBooking?: string; location?: string };

/** Ort in einer Zeile: Adressen aus Google und iCloud kommen oft mit Zeilenumbrüchen */
const placeOf = (v: unknown): string | undefined => {
  const s = typeof v === 'string' ? v.replace(/\s*\n\s*/g, ', ').replace(/\s+/g, ' ').trim() : '';
  return s ? s.slice(0, 300) : undefined;
};

// Cal.com-Buchung erkennen: UID „<nummer>@Cal.com“ oder Link cal.com/booking/<nummer> in der Beschreibung.
// Dieselbe Regel steht in der App (src/data/calBooking.ts); ändert sich eine, die andere mitändern.
const CAL_UID = /^([A-Za-z0-9_-]{6,64})@cal\.com$/i;
const CAL_LINK = /https:\/\/(?:app\.)?cal\.com\/booking\/([A-Za-z0-9_-]{6,64})/i;
function calBookingId(uid?: string | null, description?: string | null): string | undefined {
  const fromUid = uid ? CAL_UID.exec(uid.trim()) : null;
  if (fromUid) return fromUid[1];
  const fromText = description ? CAL_LINK.exec(description) : null;
  return fromText ? fromText[1] : undefined;
}

const asOut = (t: { isDate: boolean; toJSDate: () => Date; toString: () => string }) =>
  t.isDate ? t.toString().slice(0, 10) : t.toJSDate().toISOString();

/** Termine eines Kalenders zwischen `from` und `to`, Serien aufgelöst, Ausnahmen berücksichtigt */
function eventsOf(text: string, calendar: string, from: Date, to: Date): Out[] {
  const root = new ICAL.Component(ICAL.parse(text));
  for (const tz of root.getAllSubcomponents('vtimezone')) ICAL.TimezoneService.register(tz);
  const vevents = root.getAllSubcomponents('vevent');
  const masters = new Map<string, InstanceType<typeof ICAL.Event>>();
  const exceptions: InstanceType<typeof ICAL.Event>[] = [];
  for (const v of vevents) {
    const e = new ICAL.Event(v);
    if (v.hasProperty('recurrence-id')) exceptions.push(e);
    else masters.set(e.uid, e);
  }
  for (const e of exceptions) masters.get(e.uid)?.relateException(e);

  const out: Out[] = [];
  for (const e of masters.values()) {
    if (String(e.component.getFirstPropertyValue('status') ?? '').toUpperCase() === 'CANCELLED') continue;
    const push = (start: InstanceType<typeof ICAL.Time>, end: InstanceType<typeof ICAL.Time> | null, title: string, place: unknown) => {
      const s = start.toJSDate();
      const en = end ? end.toJSDate() : s;
      if (en < from || s > to) return;
      const calBooking = calBookingId(e.uid, e.description);
      const location = placeOf(place);
      out.push({
        id: `${e.uid}:${asOut(start)}`,
        title: title || '(ohne Titel)',
        start: asOut(start),
        end: end ? asOut(end) : undefined,
        allDay: start.isDate,
        calendar,
        ...(calBooking ? { calBooking } : {}),
        ...(location ? { location } : {}),
      });
    };
    if (!e.isRecurring()) {
      push(e.startDate, e.endDate, e.summary, e.location);
      continue;
    }
    const it = e.iterator();
    for (let i = 0, next = it.next(); next && i < MAX_OCCURRENCES; i++, next = it.next()) {
      if (next.toJSDate() > to) break;
      const d = e.getOccurrenceDetails(next);
      push(d.startDate, d.endDate, d.item.summary, d.item.location);
    }
  }
  return out;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const params = new URL(req.url).searchParams;
  if (req.method === 'GET') return feed(params.get('abo') ?? '');
  if (req.method !== 'POST') return reply({ error: 'method' }, 405);

  let input: Record<string, unknown>;
  try {
    input = await req.json();
  } catch {
    return reply({ error: 'input' }, 400);
  }
  if (input.action === 'sync') return sync();

  const asUser = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    auth: { persistSession: false },
  });
  const { data: auth } = await asUser.auth.getUser();
  if (!auth.user || auth.user.is_anonymous) return reply({ error: 'auth' }, 401);

  if (input.action !== 'events') return reply({ error: 'action' }, 400);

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
        return { id: c.id, events: eventsOf(text, c.name, from, to) };
      } catch {
        return { id: c.id, error: 'lesen', events: [] as Out[] };
      }
    }),
  );
  const events = results.flatMap((r) => r.events).sort((a, b) => a.start.localeCompare(b.start));
  const errors = Object.fromEntries(results.filter((r) => r.error).map((r) => [r.id, r.error]));
  return reply({ events, errors });
});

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
  if (!ids.length) return reply({ calendars: 0 });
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
      events = eventsOf(text, c.name, from, to);
    } catch {
      return;
    }
    const rows = events.map((e) => ({
      calendar_id: c.id,
      event_key: e.id.slice(0, 600),
      user_id: c.user_id,
      title: e.title.slice(0, 300),
      location: e.location ?? null,
      starts_at: e.allDay ? null : e.start,
      day: e.allDay ? e.start.slice(0, 10) : null,
      updated_at: new Date().toISOString(),
    }));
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
  return reply({ calendars: (calendars ?? []).length, events: saved });
}
