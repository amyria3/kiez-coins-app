import { localRest, uuid, type LocalDb, type Row } from './localRest';
import { DEMO_USER, IS_KALENDER, PRESENTATION, demoSession } from './presentation';

/**
 * Vorführung von KiezCoins Calendar mit kleiner Datenbank im Arbeitsspeicher (Maria Arkadieff, 29.12.2026: Seite
 * kiezcoins.de/de/kalender-app „wie in anderen Prototypen aktuelle App mit einer begrenzten lokalen DB“). Die Webseite
 * bettet <Adresse des Kalenders>/vorfuehrung?ziel=<pfad> ins Telefon ein. Anders als die Vorführung des Beispielcafés
 * (presentation.ts, Antworten aus einer Aufnahme) muss man hier eintragen, abhaken und verschieben können. Darum
 * beantwortet `kalenderFetch` die Anfragen der App wie PostgREST, aber aus Tabellen im Arbeitsspeicher:
 * - Beispieldaten rund um den heutigen Tag (`seed`), in der Sprache der Seite;
 * - nichts geht an Supabase, nichts landet im Speicher des Browsers (presentation.ts ersetzt localStorage); Neuladen
 *   setzt alles zurück;
 * - begrenzt: höchstens `MAX_ROWS` Zeilen je Tabelle und `MAX_BODY` Zeichen je Anfrage, sonst eine Fehlermeldung.
 * Die Anfragen an Tabellen beantwortet localRest.ts. Eingebettete Tabellen (`group_members(…)`) gibt es dort nicht;
 * die Tabellen dahinter sind in der Vorführung leer.
 */
export const KALENDER_PRESENTATION = PRESENTATION && IS_KALENDER;

export const MAX_ROWS = 300;
const MAX_BODY = 20000;

const tables = new Map<string, Row[]>();

const json = (value: unknown, status = 200) => new Response(status === 204 ? null : JSON.stringify(value), { status, headers: { 'content-type': 'application/json' } });

// ---------------------------------------------------------------------------
// Beispieldaten (relativ zu heute, damit der Tag nie leer ist)
// ---------------------------------------------------------------------------

const pad = (n: number) => String(n).padStart(2, '0');
const dayOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const at = (add: number, h = 0, m = 0) => {
  const n = new Date();
  return new Date(n.getFullYear(), n.getMonth(), n.getDate() + add, h, m);
};
/** 1 = Montag … 7 = Sonntag */
const weekdayOf = (d: Date) => ((d.getDay() + 6) % 7) + 1;

function english(): boolean {
  try {
    const wanted = new URLSearchParams(window.location.search).get('sprache');
    return (wanted ?? navigator.language ?? 'de').slice(0, 2) !== 'de';
  } catch {
    return false;
  }
}
// Beim Laden festhalten: Der Einstieg leitet weiter und nimmt `?sprache=` aus der Adresse, die Termine des verbundenen
// Kalenders lädt die App erst danach
const ENGLISH = KALENDER_PRESENTATION && english();

export function seed(en = ENGLISH) {
  const w = (de: string, e: string) => (en ? e : de);
  const created = at(-21).toISOString();
  const r = (id: string, want: string, extra: Row): Row => ({
    id,
    user_id: DEMO_USER,
    want,
    description: null,
    per_week: null,
    weekdays: null,
    at_time: null,
    on_date: null,
    until_time: null,
    required: null,
    place: null,
    phone: null,
    link: null,
    stack_id: null,
    remind_before: null,
    archived_at: null,
    ended_as: null,
    created_at: created,
    ...extra,
  });
  const today = dayOf(at(0));
  const tomorrow = dayOf(at(1));
  const stacks: Row[] = [
    { id: 'stapel-haus', user_id: DEMO_USER, name: w('Haushalt', 'Home'), created_at: at(-30).toISOString() },
    { id: 'stapel-arbeit', user_id: DEMO_USER, name: w('Arbeit', 'Work'), created_at: at(-29).toISOString() },
  ];
  const reminders: Row[] = [
    r('yoga', 'Yoga', { weekdays: [1, 4], at_time: '08:00' }),
    r('klavier', w('Klavier üben', 'Piano practice'), { weekdays: [1, 2, 3, 4, 5, 6, 7], at_time: '18:00' }),
    r('joggen', w('Joggen', 'Running'), {
      per_week: 3,
      at_time: '07:30',
      place: w('Karl-Heine-Kanal, ab Stelzenhaus', 'Canal path, from the old bridge'),
      description: w('5 km locker, danach 10 Minuten dehnen.', '5 km easy, then 10 minutes of stretching.'),
    }),
    r('lesen', w('Lesen vor dem Schlafen', 'Reading before bed'), { weekdays: [1, 2, 3, 4, 5, 6, 7], at_time: '21:30' }),
    r('pflanzen', w('Pflanzen gießen', 'Water the plants'), { weekdays: [3, 7] }),
    r('blut', w('Blutabnahme', 'Blood test'), { on_date: today, at_time: '09:30', until_time: '10:15', place: w('Praxis am Lindenauer Markt', 'Practice on the market square') }),
    r('zahnarzt', w('Zahnarzt', 'Dentist'), { on_date: today, at_time: '12:30', place: 'Karl-Heine-Straße 40' }),
    r('steuer', w('Steuer abgeben', 'Send off the tax return'), { on_date: today, until_time: '18:00', required: true, stack_id: 'stapel-arbeit' }),
    // Entwurf Auswählen (2026-12-30): Aufgaben eines gelöschten Stapels, die im Tag geblieben sind
    r('kartons', w('Umzugskartons besorgen', 'Get moving boxes'), { on_date: today }),
    r('nachsende', w('Nachsendeauftrag stellen', 'Set up mail forwarding'), { on_date: today }),
    r('zaehler', w('Zählerstand ablesen', 'Read the meter'), { on_date: today }),
    r('sperr', w('Sperrmüll anmelden', 'Book bulky waste pickup'), { on_date: today }),
    r('elternabend', w('Elternabend', 'Parents’ evening'), { on_date: today, at_time: '19:30' }),
    r('kunde', w('Kundengespräch', 'Client call'), { on_date: tomorrow, at_time: '10:00' }),
    r('larisa', w('Larisa anrufen', 'Call Larisa'), { on_date: tomorrow }),
    r('milch', w('Milch kaufen', 'Buy milk'), { stack_id: 'stapel-haus' }),
    r('fenster', w('Fenster putzen', 'Clean the windows'), { stack_id: 'stapel-haus' }),
    r('telefon', w('Telefonnummer bestätigen', 'Confirm phone number'), { stack_id: 'stapel-arbeit' }),
  ];
  // Haken der letzten drei Wochen: Yoga meist, Klavier oft, Joggen zweimal die Woche, Lesen fast immer
  const done: Row[] = [];
  const skipped: Row[] = [];
  for (let i = 1; i <= 21; i++) {
    const wd = weekdayOf(at(-i));
    const tick = (id: string, h: number, m = 5) => done.push({ id: `${id}-${i}`, user_id: DEMO_USER, reminder_id: id, done_at: at(-i, h, m).toISOString() });
    if ((wd === 1 || wd === 4) && i % 5) tick('yoga', 8);
    if (i % 4 && i !== 3) tick('klavier', 18, 20);
    if (wd === 2 || wd === 6) tick('joggen', 7, 40);
    if (i % 6) tick('lesen', 21, 45);
    if ((wd === 3 || wd === 7) && i !== 4) tick('pflanzen', 10);
  }
  skipped.push({ id: 'pause-1', user_id: DEMO_USER, reminder_id: 'klavier', day: dayOf(at(-3)) });
  // Heute schon geschafft, damit der Tag beides zeigt
  done.push({ id: 'blut-heute', user_id: DEMO_USER, reminder_id: 'blut', done_at: at(0, 10, 10).toISOString() });

  tables.clear();
  tables.set('reminders', reminders);
  tables.set('reminder_stacks', stacks);
  tables.set('reminder_done', done);
  tables.set('reminder_skipped', skipped);
  tables.set('profile_settings', [
    {
      user_id: DEMO_USER,
      onboarded: true,
      push: false,
      suggest_times: true,
      terms_accepted_at: created,
      privacy_accepted_at: created,
      age_confirmed_at: created,
    },
  ]);
  tables.set('profiles', [{ id: DEMO_USER, name: 'Alex', handle: 'alex', kiez: 'Lindenau' }]);
  tables.set('routine_calendars', [
    { id: 'google', user_id: DEMO_USER, name: 'Google', url: 'https://calendar.google.com/calendar/ical/beispiel/basic.ics', shown: true, notify: false, created_at: created },
  ]);
  tables.set('travel_home', [{ user_id: DEMO_USER, latitude: 51.335, longitude: 12.333 }]);
}

/** Termine des verbundenen Beispielkalenders (Function `kalender`, action „events“) */
function linkedEvents() {
  const en = ENGLISH;
  const ev = (id: string, title: string, add: number, h: number, m: number, minutes: number, location?: string) => ({
    id,
    title,
    start: at(add, h, m).toISOString(),
    end: new Date(at(add, h, m).getTime() + minutes * 60000).toISOString(),
    allDay: false,
    calendar: 'Google',
    calendarId: 'google',
    location,
  });
  return [
    ev('g1', en ? 'Choir rehearsal' : 'Chorprobe', 0, 16, 0, 90, en ? 'St Philip’s Church' : 'Philippuskirche'),
    ev('g2', en ? 'Book club' : 'Lesekreis', 1, 19, 0, 60),
    ev('g3', en ? 'Team meeting' : 'Teamrunde', 2, 9, 30, 45),
    ev('g4', en ? 'Lunch with Sam' : 'Mittag mit Sam', -1, 12, 30, 60),
  ];
}

/** Aufrufe von Datenbankfunktionen: nur, was der Kalender braucht, sonst „nichts“ */
function rpc(name: string): Response {
  switch (name) {
    case 'calendar_busy':
      return json([]);
    case 'routine_feed_token':
      return json('vorfuehrung');
    case 'routine_feed_paused':
      return json(false);
    default:
      return json(null);
  }
}

const db: LocalDb = {
  tables,
  maxRows: MAX_ROWS,
  maxBody: MAX_BODY,
  limitMessage: `Vorführung: höchstens ${MAX_ROWS} Einträge. Neu laden setzt alles zurück.`,
  // Wie in der Datenbank: Schlüssel, Besitzer, Zeitpunkt, bei Haken die Uhrzeit des Abhakens
  defaults: (table) => {
    const now = new Date().toISOString();
    const base: Row = { user_id: DEMO_USER, created_at: now };
    if (table !== 'profile_settings' && table !== 'travel_home') base.id = uuid();
    if (table === 'reminder_done') base.done_at = now;
    if (table === 'reminders') Object.assign(base, { archived_at: null, ended_as: null, description: null, per_week: null, weekdays: null, at_time: null, on_date: null, until_time: null, required: null, stack_id: null });
    return base;
  },
  keyOf: (table) => (table === 'profile_settings' || table === 'travel_home' ? ['user_id'] : ['id']),
};

let seeded = false;

/** `fetch` für den Supabase-Client in der Vorführung des Kalenders: alles aus den Tabellen oben, nichts an Supabase */
export async function kalenderFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  if (!seeded) {
    seed();
    seeded = true;
  }
  const request = new Request(input, init);
  const url = new URL(request.url);
  const path = url.pathname;

  if (path.startsWith('/auth/v1/')) {
    if (path === '/auth/v1/user') return json(demoSession().user);
    if (path === '/auth/v1/token') return json(demoSession());
    return json({});
  }
  if (path.startsWith('/functions/v1/kalender')) {
    let action: string | undefined;
    try {
      action = (JSON.parse((await request.text()) || '{}') as { action?: string }).action;
    } catch {}
    return json(action === 'events' ? { events: linkedEvents() } : {});
  }
  if (path.startsWith('/functions/')) return json({});
  if (path.startsWith('/storage/')) return json({ Key: 'vorfuehrung', Id: 'vorfuehrung' });
  if (path.startsWith('/rest/v1/rpc/')) return rpc(path.slice('/rest/v1/rpc/'.length));
  if (path.startsWith('/rest/v1/')) return localRest(db, request, decodeURIComponent(path.slice('/rest/v1/'.length)));
  return json(null, 404);
}

