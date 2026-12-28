// Termine aus einer iCal-Datei lesen, für die Edge Function `kalender` (index.ts). Eigene Datei, damit es sich ohne
// Server testen lässt: termine_test.ts (deno test supabase/functions/kalender/termine_test.ts).
import ICAL from 'npm:ical.js@2.2.1';

import {
  alarmMinutes,
  compact,
  conferenceLink,
  htmlToText,
  LIMITS,
  listOf,
  personOf,
  recurrenceOf,
  statusOf,
  textOf,
  uniquePeople,
  visibilityOf,
  webUrl,
  type EventDetails,
} from '../../../packages/daten/data/calendarDetails.ts';

const MAX_OCCURRENCES = 500;

/**
 * `calBooking`: Buchungsnummer, wenn der Termin aus Cal.com kommt (Daria, 2026-11-25); damit bietet die App „Absagen“ an.
 * `location`: Ort aus LOCATION (Maria, 2026-12-28: „Es muss natürlich die Location zeigen“), auf der Karte und in der
 * Mitteilung eine Stunde vorher.
 */
export type Out = { id: string; title: string; start: string; end?: string; allDay: boolean; calendar: string; calBooking?: string; location?: string; embedded?: Embedded[] } & EventDetails;

/**
 * Datei, die der Kalender selbst mitschickt (ATTACH;ENCODING=BASE64;VALUE=BINARY, vor allem Outlook). Nur für den Server:
 * index.ts legt sie im Speicher `kalender-anhaenge` ab, macht daraus einen Eintrag in `attachments` und nimmt `embedded`
 * wieder heraus, bevor etwas die Funktion verlässt.
 */
export type Embedded = { name?: string; type?: string; size: number; base64: string };

/** Größe der Datei hinter Base64, ohne sie zu entpacken */
const base64Size = (b: string) => Math.floor((b.length * 3) / 4) - (b.endsWith('==') ? 2 : b.endsWith('=') ? 1 : 0);
/** Art der Datei, wie der Kalender sie angibt („application/pdf“), sonst nichts */
const mimeOf = (v: unknown): string | undefined => {
  const m = typeof v === 'string' ? v.trim().toLowerCase() : '';
  return /^[a-z0-9.+-]+\/[a-z0-9.+-]+$/.test(m) && m.length <= 100 ? m : undefined;
};

type Component = InstanceType<typeof ICAL.Component>;
type Property = InstanceType<typeof ICAL.Property>;

/** Angaben, die eigene Felder bekommen oder nur der Technik dienen (UID, Zeitstempel, Serienregeln); der Rest geht nach `extra` */
const MAPPED = new Set([
  'uid', 'dtstamp', 'dtstart', 'dtend', 'duration', 'summary', 'location', 'description', 'x-alt-desc', 'url', 'status',
  'organizer', 'attendee', 'categories', 'rrule', 'rdate', 'exdate', 'exrule', 'recurrence-id', 'transp', 'class', 'priority',
  'color', 'geo', 'created', 'last-modified', 'sequence', 'comment', 'contact', 'resources', 'attach', 'image', 'conference',
  'x-google-conference', 'x-microsoft-skypeteamsmeetingurl', 'x-microsoft-onlinemeetingconflink',
  'x-microsoft-onlinemeetingexternallink', 'x-microsoft-cdo-busystatus',
]);
const CONFERENCE_FIELDS = [
  'conference', 'x-google-conference', 'x-microsoft-skypeteamsmeetingurl', 'x-microsoft-onlinemeetingexternallink',
  'x-microsoft-onlinemeetingconflink',
];

const props = (c: Component, name: string): Property[] => c.getAllProperties(name);
const first = (c: Component, name: string): unknown => c.getFirstPropertyValue(name);
const param = (p: Property, name: string): unknown => p.getParameter(name);
const isoOf = (v: unknown): string | undefined => {
  try {
    return v && typeof (v as { toJSDate?: unknown }).toJSDate === 'function' ? (v as InstanceType<typeof ICAL.Time>).toJSDate().toISOString() : undefined;
  } catch {
    return undefined;
  }
};
const str = (v: unknown) => (v === null || v === undefined ? '' : typeof v === 'string' ? v : String(v));

/**
 * Alle Angaben eines Termins neben Titel, Zeit und Ort. `c`: der Termin selbst (bei geänderten Einzelterminen einer Serie
 * die Ausnahme), `master`: der Serientermin mit der Regel. Fehlt eine Angabe in der Ausnahme, gilt die des Serientermins.
 */
function detailsOf(c: Component, master: Component, start: InstanceType<typeof ICAL.Time>): EventDetails & { embedded?: Embedded[] } {
  const get = (name: string) => (c.hasProperty(name) ? c : master);
  const description = htmlToText(first(get('description'), 'description')) ?? htmlToText(first(get('x-alt-desc'), 'x-alt-desc'));
  const location = str(first(get('location'), 'location'));
  const organizerProp = get('organizer').getFirstProperty('organizer');
  const organizer = organizerProp
    ? personOf(organizerProp.getFirstValue(), { cn: param(organizerProp, 'cn'), email: param(organizerProp, 'email') })
    : undefined;
  const attendees = uniquePeople(
    props(get('attendee'), 'attendee').map((p) =>
      personOf(p.getFirstValue(), {
        cn: param(p, 'cn'),
        email: param(p, 'email'),
        partstat: param(p, 'partstat'),
        role: param(p, 'role'),
        cutype: param(p, 'cutype'),
      }),
    ),
  );
  const geoValue = first(get('geo'), 'geo');
  const geo = Array.isArray(geoValue) && geoValue.length === 2 && geoValue.every((n) => Number.isFinite(Number(n)))
    ? { lat: Number(geoValue[0]), lon: Number(geoValue[1]) }
    : undefined;
  const files = [...props(get('attach'), 'attach'), ...props(get('image'), 'image')];
  const nameOf = (p: Property) => textOf(param(p, 'filename') ?? param(p, 'x-filename') ?? param(p, 'label'), 200);
  const binary = (p: Property) => p.type === 'binary' || str(param(p, 'value')).toUpperCase() === 'BINARY';
  const attachments = files
    .filter((p) => !binary(p))
    .map((p) => {
      const url = webUrl(str(p.getFirstValue()));
      const name = nameOf(p);
      const type = mimeOf(param(p, 'fmttype'));
      return url ? { url, ...(name ? { name } : {}), ...(type ? { type } : {}) } : undefined;
    })
    .filter((a): a is { url: string; name?: string; type?: string } => !!a)
    .slice(0, LIMITS.list);
  // Mitgeschickte Dateien (Maria, 2026-12-28: „Es sollen keine Informationen verloren gehen“): bis LIMITS.file zum
  // Ablegen, größere nur mit Name und Größe
  const embedded: Embedded[] = [];
  const skippedFiles: { name?: string; type?: string; size: number }[] = [];
  for (const p of files.filter(binary).slice(0, LIMITS.list)) {
    const base64 = str(p.getFirstValue()).replace(/\s+/g, '');
    if (!base64 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) continue;
    const size = base64Size(base64);
    const name = nameOf(p);
    const type = mimeOf(param(p, 'fmttype'));
    const meta = { ...(name ? { name } : {}), ...(type ? { type } : {}), size };
    if (size > LIMITS.file) skippedFiles.push(meta);
    else embedded.push({ ...meta, base64 });
  }
  const alarms = (c.getAllSubcomponents('valarm').length ? c : master)
    .getAllSubcomponents('valarm')
    .map((a) => {
      const trigger = a.getFirstPropertyValue('trigger');
      const at = isoOf(trigger);
      if (at) return Math.round((start.toJSDate().getTime() - new Date(at).getTime()) / 60_000);
      return alarmMinutes(str(trigger));
    })
    .filter((m): m is number => typeof m === 'number')
    .slice(0, LIMITS.list);
  const rule = master.getFirstPropertyValue('rrule');
  const priority = Number(first(get('priority'), 'priority'));
  const transp = str(first(get('transp'), 'transp')).toUpperCase();
  const busy = str(first(get('x-microsoft-cdo-busystatus'), 'x-microsoft-cdo-busystatus')).toUpperCase();
  // Alles Übrige, damit nichts verloren geht: Name → Wert, mehrere Werte mit Zeilenumbruch, zusammen höchstens LIMITS.extra
  const extra: Record<string, string> = {};
  let extraSize = 0;
  for (const p of c.getAllProperties()) {
    if (MAPPED.has(p.name)) continue;
    const value = p.getValues().map(str).join(', ').trim();
    if (!value) continue;
    const key = p.name.toUpperCase();
    const next = extra[key] ? `${extra[key]}\n${value}` : value;
    if (extraSize + next.length > LIMITS.extra) break;
    extraSize += next.length - (extra[key]?.length ?? 0);
    extra[key] = next;
  }
  const tzid = str(c.getFirstProperty('dtstart')?.getParameter('tzid')) || (start.zone?.tzid && start.zone.tzid !== 'floating' ? start.zone.tzid : '');
  return compact({
    description,
    url: webUrl(str(first(get('url'), 'url'))),
    status: statusOf(first(c, 'status')),
    conference: conferenceLink(
      CONFERENCE_FIELDS.map((f) => first(get(f), f)).map(str),
      [location, str(first(get('description'), 'description')), str(first(get('x-alt-desc'), 'x-alt-desc'))],
    ),
    organizer,
    attendees,
    categories: listOf(props(get('categories'), 'categories').map((p) => p.getValues().map(str))),
    recurrence: rule ? recurrenceOf(str(rule)) : undefined,
    free: transp === 'TRANSPARENT' || busy === 'FREE' ? true : undefined,
    visibility: visibilityOf(first(get('class'), 'class')),
    priority: Number.isInteger(priority) && priority >= 1 && priority <= 9 ? priority : undefined,
    alarms,
    attachments,
    skippedFiles,
    color: textOf(first(get('color'), 'color'), 50),
    geo,
    timeZone: tzid ? tzid.slice(0, 100) : undefined,
    created: isoOf(first(get('created'), 'created')),
    modified: isoOf(first(c, 'last-modified')),
    comment: textOf(props(get('comment'), 'comment').map((p) => str(p.getFirstValue())).join('\n'), LIMITS.description),
    contact: textOf(props(get('contact'), 'contact').map((p) => str(p.getFirstValue())).join('\n')),
    resources: listOf(props(get('resources'), 'resources').map((p) => p.getValues().map(str))),
    extra,
    embedded,
  }) as EventDetails & { embedded?: Embedded[] };
}

/** Ort in einer Zeile: Adressen aus Google und iCloud kommen oft mit Zeilenumbrüchen */
const placeOf = (v: unknown): string | undefined => {
  const s = typeof v === 'string' ? v.replace(/\s*\n\s*/g, ', ').replace(/\s+/g, ' ').trim() : '';
  return s ? s.slice(0, 300) : undefined;
};

// Cal.com-Buchung erkennen: UID „<nummer>@Cal.com“ oder Link cal.com/booking/<nummer> in der Beschreibung.
// Dieselbe Regel steht in der App (packages/daten/data/calBooking.ts); ändert sich eine, die andere mitändern.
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

/**
 * Termine eines Kalenders zwischen `from` und `to`, Serien aufgelöst, Ausnahmen berücksichtigt. Abgesagte (ganze Serie
 * oder einzelner Termin) nur mit `withCancelled`.
 */
export function eventsOf(text: string, calendar: string, from: Date, to: Date, withCancelled = false): Out[] {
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
    const push = (start: InstanceType<typeof ICAL.Time>, end: InstanceType<typeof ICAL.Time> | null, item: InstanceType<typeof ICAL.Event>) => {
      const s = start.toJSDate();
      const en = end ? end.toJSDate() : s;
      if (en < from || s > to) return;
      const details = detailsOf(item.component, e.component, start);
      // Abgesagt: die ganze Serie oder nur dieser Termin (Ausnahme mit STATUS:CANCELLED)
      if (details.status === 'cancelled' && !withCancelled) return;
      const calBooking = calBookingId(e.uid, item.description ?? e.description);
      const location = placeOf(item.location);
      out.push({
        id: `${e.uid}:${asOut(start)}`,
        title: item.summary || '(ohne Titel)',
        start: asOut(start),
        end: end ? asOut(end) : undefined,
        allDay: start.isDate,
        calendar,
        ...(calBooking ? { calBooking } : {}),
        ...(location ? { location } : {}),
        ...details,
      });
    };
    if (!e.isRecurring()) {
      push(e.startDate, e.endDate, e);
      continue;
    }
    const it = e.iterator();
    for (let i = 0, next = it.next(); next && i < MAX_OCCURRENCES; i++, next = it.next()) {
      if (next.toJSDate() > to) break;
      const d = e.getOccurrenceDetails(next);
      push(d.startDate, d.endDate, d.item);
    }
  }
  return out;
}

