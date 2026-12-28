/**
 * Alles, was ein importierter Termin mitbringt (Maria Arkadieff, 2026-12-28: „Wir importieren alle Informationen. Es sollen
 * keine Informationen verloren gehen“, und zu Teilnehmenden: „Wenn es geht, sie mit Link zu importieren, dann ja. Wenn es
 * geht, sie nur mit Namen zu importieren, dann zumindest das“).
 *
 * Eine Quelle für beide Wege und beide Apps: Die Edge Function `kalender` (iCal-Adressen) und die App (Kalender des Geräts,
 * src/data/calendar.ts) bilden ihre Termine auf dieselben Felder ab. Die Function lädt diese Datei direkt
 * (`../../../packages/daten/data/calendarDetails.ts`), deshalb importiert sie nichts und läuft in Deno wie in der App.
 * Getestet in tests/calendarDetails.test.ts.
 */

/** Antwort einer Person auf die Einladung (iCal PARTSTAT) */
export type EventPersonStatus = 'accepted' | 'declined' | 'tentative' | 'pending' | 'delegated';
/** Rolle (iCal ROLE): leitet, muss, darf, nur zur Information */
export type EventPersonRole = 'chair' | 'required' | 'optional' | 'info';
/** Art (iCal CUTYPE): Person, Gruppe/Verteiler, Raum, Gerät */
export type EventPersonKind = 'person' | 'group' | 'room' | 'resource';

/** Organisator:in oder Teilnehmende. Name und Mail, so viel der Kalender hergibt; mindestens eins von beiden. */
export type EventPerson = {
  name?: string;
  email?: string;
  /** Andere Adresse als Mail (z. B. ein Profil-Link), nur https */
  link?: string;
  status?: EventPersonStatus;
  role?: EventPersonRole;
  kind?: EventPersonKind;
  /** Die Person, der der Kalender gehört (nur Gerätekalender wissen das) */
  me?: boolean;
};

/** Wiederholung (iCal RRULE) */
export type EventRecurrence = {
  freq: 'secondly' | 'minutely' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'yearly';
  interval?: number;
  /** Wochentage, auch mit Stelle im Monat: „MO“, „1MO“ (erster Montag), „-1FR“ (letzter Freitag) */
  byDay?: string[];
  byMonthDay?: number[];
  byMonth?: number[];
  count?: number;
  /** Letzter Tag „JJJJ-MM-TT“ oder ISO-Zeit */
  until?: string;
  /** Die Regel, wie sie im Kalender steht */
  rule?: string;
};

/**
 * Anhang. Meist ein Link (Google Drive, iCloud). Hat der Kalender die Datei selbst mitgeschickt (Outlook,
 * ATTACH;VALUE=BINARY), legt `kalender` sie im privaten Speicher `kalender-anhaenge` ab: `stored`, und `url` läuft nach
 * 7 Tagen ab (die App holt die Termine bei jedem Öffnen neu).
 */
export type EventAttachment = { url: string; name?: string; type?: string; size?: number; stored?: true };

/** Mitgeschickte Datei über `LIMITS.file`: nur Name, Art und Größe, damit man weiß, dass es sie gibt */
export type EventFileSkipped = { name?: string; type?: string; size: number };

/**
 * Alles neben Titel, Beginn, Ende, Ort und Kalender. Jedes Feld ist freiwillig: alte App-Versionen kennen sie nicht und
 * übergehen sie.
 */
export type EventDetails = {
  /** Beschreibung als Text (HTML aus Google und Outlook in Text umgewandelt) */
  description?: string;
  /** Adresse des Termins (iCal URL) */
  url?: string;
  /** confirmed: fest, tentative: vorläufig, cancelled: abgesagt */
  status?: 'confirmed' | 'tentative' | 'cancelled';
  /** Link zum Videoanruf: Meet, Zoom, Teams, Webex … */
  conference?: string;
  organizer?: EventPerson;
  attendees?: EventPerson[];
  categories?: string[];
  recurrence?: EventRecurrence;
  /** Zeit bleibt frei (iCal TRANSP:TRANSPARENT, Gerät „frei“) */
  free?: boolean;
  /** Sichtbarkeit im Kalender (iCal CLASS) */
  visibility?: 'public' | 'private' | 'confidential';
  /** 1 = höchste, 9 = niedrigste (iCal PRIORITY) */
  priority?: number;
  /** Erinnerungen des Kalenders in Minuten vor Beginn (negativ: nach Beginn) */
  alarms?: number[];
  attachments?: EventAttachment[];
  /** Mitgeschickte Dateien, die nicht übernommen wurden: größer als `LIMITS.file` oder Ablegen hat nicht geklappt */
  skippedFiles?: EventFileSkipped[];
  /** Farbe des Termins (RFC 7986 COLOR, z. B. „turquoise“ oder „#40e0d0“) */
  color?: string;
  geo?: { lat: number; lon: number };
  /** Zeitzone des Beginns, z. B. „Europe/Berlin“ */
  timeZone?: string;
  /** Angelegt und zuletzt geändert, ISO-Zeit */
  created?: string;
  modified?: string;
  comment?: string;
  contact?: string;
  resources?: string[];
  /** Alle übrigen Angaben des Kalenders, Name → Wert (z. B. X-APPLE-TRAVEL-ADVISORY-BEHAVIOR) */
  extra?: Record<string, string>;
};

/** Obergrenzen, damit ein einzelner Termin die Antwort nicht sprengt */
export const LIMITS = {
  description: 20_000,
  short: 500,
  url: 2_000,
  people: 300,
  list: 50,
  extra: 4_000,
  /** Mitgeschickte Datei, Bytes (wie der Speicher kalender-anhaenge, Migration 20261228000400) */
  file: 10 * 1024 * 1024,
} as const;

const clip = (s: string, max: number) => (s.length > max ? s.slice(0, max) : s);

/** Text getrimmt und gekürzt, leer wird `undefined` */
export function textOf(v: unknown, max: number = LIMITS.short): string | undefined {
  if (typeof v !== 'string') return undefined;
  const s = v.replace(/\r\n?/g, '\n').trim();
  return s ? clip(s, max) : undefined;
}

/** Nur http- und https-Adressen (keine javascript:, data: usw.), getrimmt */
export function webUrl(v: unknown): string | undefined {
  if (typeof v !== 'string') return undefined;
  const s = v.trim().replace(/^<|>$/g, '');
  if (!/^https?:\/\/[^\s<>"]+$/i.test(s) || s.length > LIMITS.url) return undefined;
  return s;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" };
const decodeEntities = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+|#39);/gi, (all, code: string) => {
    const c = code.toLowerCase();
    if (c in ENTITIES) return ENTITIES[c];
    if (c.startsWith('#x')) return String.fromCodePoint(parseInt(c.slice(2), 16));
    if (c.startsWith('#')) return String.fromCodePoint(Number(c.slice(1)));
    return all;
  });

/**
 * Beschreibung als Text. Google schreibt HTML in DESCRIPTION, Outlook eine HTML-Fassung in X-ALT-DESC. Zeilenumbrüche
 * bleiben, Links bleiben als Adresse im Text (die App macht sie antippbar): „Text (https://…)“, oder nur die Adresse,
 * wenn der Linktext sie schon ist.
 */
export function htmlToText(v: unknown, max: number = LIMITS.description): string | undefined {
  if (typeof v !== 'string') return undefined;
  let s = v.replace(/\r\n?/g, '\n');
  if (/<\/?[a-z][^>]*>/i.test(s)) {
    s = s
      .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, '')
      .replace(/<head[^>]*>[\s\S]*?<\/head>/gi, '')
      .replace(/\n/g, ' ')
      .replace(/<a\b[^>]*href\s*=\s*(["'])(.*?)\1[^>]*>([\s\S]*?)<\/a>/gi, (_all, _q, href: string, inner: string) => {
        const label = decodeEntities(inner.replace(/<[^>]+>/g, '')).trim();
        const url = decodeEntities(href).trim();
        if (!/^(https?:|mailto:|tel:)/i.test(url)) return label;
        const shown = url.replace(/^mailto:/i, '').replace(/^tel:/i, '');
        return !label || label === url || label === shown ? shown : `${label} (${shown})`;
      })
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<li\b[^>]*>/gi, '\n• ')
      .replace(/<\/(p|div|tr|h[1-6]|ul|ol|table)>/gi, '\n')
      .replace(/<[^>]+>/g, '');
    s = decodeEntities(s)
      .replace(/[ \t\u00a0]+/g, ' ')
      .replace(/ *\n */g, '\n');
  }
  // Google setzt eine Trennlinie „-::~:~::~:~ … ::-“ vor die Angaben zum Videoanruf; die Angaben bleiben, die Linie nicht
  s = s.replace(/^-::~[:~]*::-$/gm, '').replace(/\n{3,}/g, '\n\n').trim();
  return s ? clip(s, max) : undefined;
}

const STATUS: Record<string, EventPersonStatus> = {
  ACCEPTED: 'accepted',
  DECLINED: 'declined',
  TENTATIVE: 'tentative',
  'NEEDS-ACTION': 'pending',
  DELEGATED: 'delegated',
};
const ROLE: Record<string, EventPersonRole> = {
  CHAIR: 'chair',
  'REQ-PARTICIPANT': 'required',
  'OPT-PARTICIPANT': 'optional',
  'NON-PARTICIPANT': 'info',
};
const KIND: Record<string, EventPersonKind> = { INDIVIDUAL: 'person', GROUP: 'group', ROOM: 'room', RESOURCE: 'resource' };

const upper = (v: unknown) => (typeof v === 'string' ? v.trim().toUpperCase() : '');
const unquote = (s: string) => s.trim().replace(/^"(.*)"$/, '$1').trim();
const EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;

/**
 * Person aus ORGANIZER oder ATTENDEE: `value` ist die Adresse („mailto:anna@example.org“), `params` die Angaben dazu
 * (CN, PARTSTAT, ROLE, CUTYPE, EMAIL). Google schreibt bei Gästen ohne Namen die Mail in CN; dann bleibt nur die Mail.
 * Ohne Name und ohne Mail `undefined`.
 */
export function personOf(value: unknown, params: Record<string, unknown> = {}): EventPerson | undefined {
  const raw = typeof value === 'string' ? value.trim() : '';
  const fromValue = raw.replace(/^mailto:/i, '');
  const paramMail = typeof params.email === 'string' ? params.email.trim() : '';
  const email = EMAIL.test(paramMail) ? paramMail : EMAIL.test(fromValue) ? fromValue : undefined;
  const link = !email || /^https?:/i.test(raw) ? webUrl(raw) : undefined;
  const cn = typeof params.cn === 'string' ? unquote(params.cn) : '';
  const name = cn && cn.toLowerCase() !== (email ?? '').toLowerCase() ? clip(cn, 200) : undefined;
  const person: EventPerson = {
    ...(name ? { name } : {}),
    ...(email ? { email: clip(email, 320) } : {}),
    ...(link ? { link } : {}),
  };
  const status = STATUS[upper(params.partstat)];
  const role = ROLE[upper(params.role)];
  const kind = KIND[upper(params.cutype)];
  if (status) person.status = status;
  if (role) person.role = role;
  if (kind) person.kind = kind;
  // Bloße Adressen ohne Mail und Namen (z. B. „urn:uuid:…“) behalten wir als Namen, damit niemand verschwindet
  if (!person.name && !person.email && !person.link) {
    const rest = fromValue.replace(/^urn:uuid:/i, '');
    if (!rest || /^[0-9a-f-]{20,}$/i.test(rest)) return undefined;
    person.name = clip(rest, 200);
  }
  return person;
}

/** Woran man dieselbe Person erkennt */
export const personKey = (p: EventPerson) => (p.email ?? p.link ?? p.name ?? '').toLowerCase();

/** Dieselbe Person nur einmal (gleiche Mail, sonst gleicher Name), höchstens LIMITS.people */
export function uniquePeople(list: (EventPerson | undefined)[]): EventPerson[] {
  const seen = new Set<string>();
  const key = personKey;
  const out: EventPerson[] = [];
  for (const p of list) {
    if (!p) continue;
    const k = key(p);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(p);
    if (out.length >= LIMITS.people) break;
  }
  return out;
}

/**
 * Bekannte Dienste für Videoanrufe. Reihenfolge: eigene Felder des Kalenders zuerst (CONFERENCE, X-GOOGLE-CONFERENCE,
 * X-MICROSOFT-SKYPETEAMSMEETINGURL …), dann der erste solche Link in Ort und Beschreibung.
 */
const CONFERENCE = new RegExp(
  [
    'meet\\.google\\.com/[a-z0-9-]+',
    '(?:[a-z0-9-]+\\.)?zoom\\.(?:us|com)/(?:j|my|w|s)/[^\\s<>"\')]+',
    'teams\\.microsoft\\.com/l/meetup-join/[^\\s<>"\')]+',
    'teams\\.live\\.com/meet/[^\\s<>"\')]+',
    '[a-z0-9-]+\\.webex\\.com/[^\\s<>"\')]+',
    'meet\\.jit\\.si/[^\\s<>"\')]+',
    'whereby\\.com/[^\\s<>"\')]+',
    '(?:global\\.)?gotomeeting\\.com/join/[^\\s<>"\')]+',
    'meet\\.goto\\.com/[^\\s<>"\')]+',
    'app\\.chime\\.aws/meetings/[^\\s<>"\')]+',
    'join\\.skype\\.com/[^\\s<>"\')]+',
    'facetime\\.apple\\.com/join[^\\s<>"\')]+',
  ].map((p) => `https://${p}`).join('|'),
  'i',
);

export function conferenceLink(fields: unknown[], texts: unknown[]): string | undefined {
  for (const f of fields) {
    const url = webUrl(f);
    if (url) return url;
  }
  for (const t of texts) {
    const hit = typeof t === 'string' ? CONFERENCE.exec(t) : null;
    if (hit) return webUrl(hit[0].replace(/[.,;:!?]+$/, ''));
  }
  return undefined;
}

const FREQ = ['SECONDLY', 'MINUTELY', 'HOURLY', 'DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'];

/** „FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE;UNTIL=20270331T000000Z“ (auch mit „RRULE:“ davor) */
export function recurrenceOf(rule: unknown): EventRecurrence | undefined {
  if (typeof rule !== 'string') return undefined;
  const text = rule.trim().replace(/^RRULE:/i, '');
  const parts = new Map(
    text
      .split(';')
      .map((p) => p.split('='))
      .filter((kv) => kv.length === 2)
      .map(([k, v]) => [k.trim().toUpperCase(), v.trim()] as const),
  );
  const freq = (parts.get('FREQ') ?? '').toUpperCase();
  if (!FREQ.includes(freq)) return undefined;
  const nums = (v?: string) => (v ? v.split(',').map(Number).filter((n) => Number.isInteger(n) && n !== 0) : []);
  const interval = Number(parts.get('INTERVAL'));
  const count = Number(parts.get('COUNT'));
  const byDay = (parts.get('BYDAY') ?? '').toUpperCase().split(',').filter((d) => /^[+-]?\d{0,2}(MO|TU|WE|TH|FR|SA|SU)$/.test(d));
  const byMonthDay = nums(parts.get('BYMONTHDAY'));
  const byMonth = nums(parts.get('BYMONTH')).filter((n) => n >= 1 && n <= 12);
  const untilRaw = parts.get('UNTIL') ?? '';
  const u = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z?))?$/.exec(untilRaw);
  const until = u ? (u[4] ? `${u[1]}-${u[2]}-${u[3]}T${u[4]}:${u[5]}:${u[6]}${u[7] ? 'Z' : ''}` : `${u[1]}-${u[2]}-${u[3]}`) : undefined;
  return {
    freq: freq.toLowerCase() as EventRecurrence['freq'],
    ...(Number.isInteger(interval) && interval > 1 ? { interval } : {}),
    ...(byDay.length ? { byDay: byDay.map((d) => d.replace(/^\+/, '')) } : {}),
    ...(byMonthDay.length ? { byMonthDay } : {}),
    ...(byMonth.length ? { byMonth } : {}),
    ...(Number.isInteger(count) && count > 0 ? { count } : {}),
    ...(until ? { until } : {}),
    rule: clip(text, LIMITS.short),
  };
}

/**
 * Erinnerung des Kalenders (VALARM TRIGGER, z. B. „-PT10M“, „-P1D“, „PT0S“) als Minuten vor Beginn. Feste Zeitpunkte
 * („VALUE=DATE-TIME“) rechnet die Function selbst um.
 */
export function alarmMinutes(trigger: unknown): number | undefined {
  if (typeof trigger !== 'string') return undefined;
  const m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/i.exec(trigger.trim());
  if (!m || trigger.trim().toUpperCase() === 'P' || /T$/i.test(trigger.trim())) return undefined;
  const [, sign, w, d, h, min, s] = m;
  const total = Number(w ?? 0) * 7 * 1440 + Number(d ?? 0) * 1440 + Number(h ?? 0) * 60 + Number(min ?? 0) + Math.round(Number(s ?? 0) / 60);
  return sign === '-' ? total : -total;
}

const VISIBILITY: Record<string, EventDetails['visibility']> = { PUBLIC: 'public', PRIVATE: 'private', CONFIDENTIAL: 'confidential' };
export const visibilityOf = (v: unknown) => VISIBILITY[upper(v)];

const EVENT_STATUS: Record<string, EventDetails['status']> = { CONFIRMED: 'confirmed', TENTATIVE: 'tentative', CANCELLED: 'cancelled', CANCELED: 'cancelled' };
export const statusOf = (v: unknown) => EVENT_STATUS[upper(v)];

/** Kategorien: Liste oder kommagetrennt, ohne doppelte */
export function listOf(values: unknown[]): string[] | undefined {
  const out: string[] = [];
  for (const v of values.flatMap((x) => (Array.isArray(x) ? x : typeof x === 'string' ? x.split(',') : []))) {
    const s = typeof v === 'string' ? v.trim() : '';
    if (s && !out.includes(s)) out.push(clip(s, 200));
    if (out.length >= LIMITS.list) break;
  }
  return out.length ? out : undefined;
}

/** Leere Felder weg, damit die Antwort klein bleibt */
export function compact<T extends Record<string, unknown>>(o: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && !v.length) && !(typeof v === 'object' && !Array.isArray(v) && !Object.keys(v as object).length)),
  ) as Partial<T>;
}
