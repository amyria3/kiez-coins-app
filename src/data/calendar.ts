import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Attendee as DeviceAttendee, Event as DeviceEvent } from 'expo-calendar/legacy';

import { SUPABASE_URL, supabase } from '../lib/supabase';
import { calBookingId } from './calBooking';
import {
  compact,
  conferenceLink,
  htmlToText,
  textOf,
  uniquePeople,
  webUrl,
  type EventDetails,
  type EventPerson,
  type EventPersonKind,
  type EventPersonRole,
  type EventPersonStatus,
  type EventRecurrence,
} from './calendarDetails';
import { addDays, localDate } from './reminders';

/**
 * Kalender für Routine (Daria, 2026-11-10), für alle mit Routine (useRoutineEnabled).
 * - Export: persönlicher Abo-Link, den Kalender-Apps abonnieren (Edge Function `kalender`, GET mit Token).
 * - Import über Link: geheime iCal-Adressen aus Google, iCloud oder Outlook (Tabelle routine_calendars). Die Edge
 *   Function holt sie, da Kalenderdienste den Abruf aus dem Browser verbieten.
 * - Import vom Gerät: Kalender auf dem Android-Handy (expo-calendar), Auswahl auf dem Gerät gespeichert.
 * Importierte Termine erscheinen in Routine als Termine (Daria, 2026-11-10). Migration 20261110000300_kalender.
 * Beide Wege bringen alles mit, was der Kalender hergibt (Maria, 2026-12-28: „Es sollen keine Informationen verloren
 * gehen“): Felder in src/data/calendarDetails.ts.
 */
export type CalendarEvent = {
  id: string;
  title: string;
  /** ISO-Zeit oder bei ganztägigen „JJJJ-MM-TT“ */
  start: string;
  end?: string;
  allDay: boolean;
  /** Name des Kalenders */
  calendar: string;
  /** Buchungsnummer bei Cal.com (Daria, 2026-11-25): Die Karte bietet dann „Absagen“ an, siehe calBooking.ts */
  calBooking?: string;
  /** Ort aus dem Kalender (Maria, 2026-12-28: „Es muss natürlich die Location zeigen“) */
  location?: string;
} & EventDetails;

/**
 * `shown`: eigener Schalter je Kalender, aus blendet seine Termine in Routine aus (Daria, 2026-11-13).
 * `notify`: Mitteilungen von KiezCoins zu seinen Terminen (Maria, 2026-12-21, Migration 20261221000100_push_erinnerungen).
 */
export type LinkedCalendar = { id: string; name: string; url: string; shown: boolean; notify: boolean };

// ---------- Export ----------

/** Abo-Link als https und als webcal (öffnet direkt die Kalender-App). `null` bei einem Fehler. */
export async function feedLinks(renew = false): Promise<{ https: string; webcal: string } | null> {
  const { data, error } = await supabase.rpc('routine_feed_token', { p_renew: renew });
  if (error || !data) return null;
  const https = `${SUPABASE_URL}/functions/v1/kalender?abo=${data as string}`;
  return { https, webcal: https.replace(/^https:\/\//, 'webcal://') };
}

/**
 * Export an oder aus (Daria, 2026-11-13). Aus: Der Abo-Link liefert einen leeren Kalender, die Termine verschwinden
 * beim nächsten Abruf aus dem abonnierten Kalender. Das Abo und der Link bleiben. Migration 20261113000100.
 */
export async function feedExported(): Promise<boolean> {
  const { data, error } = await supabase.rpc('routine_feed_paused');
  return error ? true : !data;
}
export async function setFeedExported(on: boolean): Promise<boolean> {
  const { error } = await supabase.rpc('routine_feed_set_paused', { p_paused: !on });
  return !error;
}

// ---------- Import über Link ----------

export async function loadLinkedCalendars(): Promise<LinkedCalendar[] | null> {
  const { data, error } = await supabase.from('routine_calendars').select('id, name, url, shown, notify').order('created_at');
  return error || !data ? null : (data as LinkedCalendar[]);
}

/** iCal-Adresse so, wie sie gespeichert wird: `webcal://` wird zu `https://` */
export const calendarUrl = (url: string) => url.trim().replace(/^webcal:\/\//i, 'https://');

/** Speichert eine iCal-Adresse mit Namen (höchstens 40 Zeichen) */
export async function addLinkedCalendar(name: string, url: string): Promise<boolean> {
  const clean = calendarUrl(url);
  if (!/^https:\/\/[^\s]+$/i.test(clean)) return false;
  const { error } = await supabase.from('routine_calendars').insert({ name: name.trim().slice(0, 40) || 'Kalender', url: clean });
  return !error;
}

/**
 * Name und iCal-Adresse eines verbundenen Kalenders ändern (Daria, 2026-11-14), z. B. wenn Google eine neue geheime
 * Adresse vergibt. Der Name erscheint in den Einstellungen und an den Terminen.
 */
export async function updateLinkedCalendar(id: string, name: string, url: string): Promise<boolean> {
  const cleanName = name.trim().slice(0, 40);
  const cleanUrl = calendarUrl(url);
  if (!cleanName || !/^https:\/\/[^\s]+$/i.test(cleanUrl)) return false;
  const { error } = await supabase.from('routine_calendars').update({ name: cleanName, url: cleanUrl }).eq('id', id);
  return !error;
}

/** Termine dieses Kalenders in Routine zeigen oder ausblenden; die Verbindung bleibt */
export async function setLinkedCalendarShown(id: string, shown: boolean): Promise<boolean> {
  const { error } = await supabase.from('routine_calendars').update({ shown }).eq('id', id);
  return !error;
}

/** Mitteilungen zu den Terminen dieses Kalenders: 1 Stunde vorher und im Tagesplan um 8:00 */
export async function setLinkedCalendarNotify(id: string, notify: boolean): Promise<boolean> {
  const { error } = await supabase.from('routine_calendars').update({ notify }).eq('id', id);
  return !error;
}

export async function removeLinkedCalendar(id: string): Promise<boolean> {
  const { error } = await supabase.from('routine_calendars').delete().eq('id', id);
  return !error;
}

/**
 * Gruppenschalter (Daria, 2026-11-14): Schaltet jemand alle Kalender eines Dienstes aus, merkt sich das Gerät, welche
 * an waren. Beim Einschalten gehen genau diese wieder an, ohne Merkliste alle.
 */
const GROUP_KEY = 'routine-calendar-group-';
export async function shownBeforeGroupOff(group: string): Promise<string[]> {
  try {
    return JSON.parse((await AsyncStorage.getItem(GROUP_KEY + group)) ?? '[]');
  } catch {
    return [];
  }
}
export async function rememberShownBeforeGroupOff(group: string, ids: string[]) {
  await AsyncStorage.setItem(GROUP_KEY + group, JSON.stringify(ids)).catch(() => {});
}

// Letzte Liste je Zeitraum: Greift die Aufrufgrenze (2026-12-28), bleiben die Termine stehen, statt zu verschwinden
const lastLinked = new Map<number, CalendarEvent[]>();
async function linkedEvents(days: number): Promise<CalendarEvent[]> {
  // `cancelled`: auch abgesagte Termine, die Karte zeigt sie durchgestrichen. Ältere Versionen fragen nicht danach.
  const { data, error } = await supabase.functions.invoke<{ events?: CalendarEvent[] }>('kalender', {
    body: { action: 'events', days, cancelled: true },
  });
  if (!error && data?.events) {
    lastLinked.set(days, data.events);
    return data.events;
  }
  return (error as { context?: Response } | null)?.context?.status === 429 ? (lastLinked.get(days) ?? []) : [];
}

// ---------- Import vom Gerät (Android- und iPhone-App) ----------

const DEVICE_KEY = 'routine-device-calendars';
/**
 * Kalender des Geräts lesen geht nur in der nativen App, nicht im Web. Seit 2026-11-28 auch auf dem iPhone (Daria):
 * Dort liest die App über EventKit alle Kalender der Kalender-App, auch ein eingetragenes Google-Konto.
 */
export const deviceCalendarsSupported = Platform.OS === 'android' || Platform.OS === 'ios';

// Seit SDK 58 werfen die alten Funktionen in `expo-calendar` zur Laufzeit; sie stehen unter `expo-calendar/legacy`
type ExpoCalendar = typeof import('expo-calendar/legacy');
function expoCalendar(): ExpoCalendar | null {
  if (!deviceCalendarsSupported) return null;
  try {
    // Erst hier laden: Im Web und in alten APKs ohne das native Modul gibt es expo-calendar nicht
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-calendar/legacy') as ExpoCalendar;
  } catch {
    return null;
  }
}

export type DeviceCalendar = { id: string; title: string; color?: string };

/** Kalender auf dem Gerät; fragt einmal nach dem Zugriff. `null`, wenn kein Zugriff oder nicht möglich. */
export async function deviceCalendars(ask: boolean): Promise<DeviceCalendar[] | null> {
  const Calendar = expoCalendar();
  if (!Calendar) return null;
  try {
    const perm = ask ? await Calendar.requestCalendarPermissionsAsync() : await Calendar.getCalendarPermissionsAsync();
    if (perm.status !== 'granted') return null;
    const list = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
    return list.map((c) => ({ id: c.id, title: c.title, color: c.color }));
  } catch {
    return null;
  }
}

export async function chosenDeviceCalendars(): Promise<string[]> {
  try {
    return JSON.parse((await AsyncStorage.getItem(DEVICE_KEY)) ?? '[]');
  } catch {
    return [];
  }
}
export async function chooseDeviceCalendars(ids: string[]) {
  await AsyncStorage.setItem(DEVICE_KEY, JSON.stringify(ids)).catch(() => {});
}

async function deviceEvents(days: number): Promise<CalendarEvent[]> {
  const Calendar = expoCalendar();
  if (!Calendar) return [];
  const ids = await chosenDeviceCalendars();
  if (!ids.length) return [];
  try {
    const perm = await Calendar.getCalendarPermissionsAsync();
    if (perm.status !== 'granted') return [];
    const all = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
    const names = new Map(all.map((c) => [c.id, c.title]));
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const events = await Calendar.getEventsAsync(
      ids.filter((id) => names.has(id)),
      start,
      addDays(days, start),
    );
    // Teilnehmende fragt das Gerät je Termin ab; je 8 gleichzeitig, ein Fehler lässt nur die Teilnehmenden weg
    const guests: DeviceAttendee[][] = [];
    for (let i = 0; i < events.length; i += 8) {
      const part = await Promise.all(
        events.slice(i, i + 8).map((e) =>
          Calendar.getAttendeesForEventAsync(e.id, e.recurrenceRule ? { instanceStartDate: e.startDate } : undefined).catch(() => []),
        ),
      );
      guests.push(...part);
    }
    return events.map((e, i) => {
      const s = new Date(e.startDate);
      const calBooking = calBookingId(null, e.notes);
      const allDay = !!e.allDay;
      // Ganztägig: Ende als Tag nach dem letzten Tag, wie im iCal-Weg (DTEND). Android liefert schon Mitternacht danach,
      // das iPhone 23:59:59 am letzten Tag.
      const end = e.endDate ? new Date(e.endDate) : undefined;
      const endDay = !end
        ? undefined
        : end.getHours() === 0 && end.getMinutes() === 0
          ? localDate(end)
          : end.getUTCHours() === 0 && end.getUTCMinutes() === 0
            ? end.toISOString().slice(0, 10)
            : localDate(addDays(1, end));
      return {
        id: `device:${e.id}:${s.toISOString()}`,
        title: e.title || '(ohne Titel)',
        start: allDay ? localDate(s) : s.toISOString(),
        end: end ? (allDay ? endDay : end.toISOString()) : undefined,
        allDay,
        calendar: names.get(e.calendarId) ?? '',
        ...(calBooking ? { calBooking } : {}),
        ...(e.location?.trim() ? { location: e.location.replace(/\s*\n\s*/g, ', ').trim() } : {}),
        ...deviceDetails(e, guests[i] ?? []),
      };
    });
  } catch {
    return [];
  }
}

const DEVICE_STATUS: Record<string, EventPersonStatus> = {
  accepted: 'accepted',
  declined: 'declined',
  tentative: 'tentative',
  pending: 'pending',
  invited: 'pending',
  delegated: 'delegated',
};
const DEVICE_ROLE: Record<string, EventPersonRole> = {
  chair: 'chair',
  organizer: 'chair',
  required: 'required',
  attendee: 'required',
  optional: 'optional',
  performer: 'required',
  speaker: 'required',
  nonParticipant: 'info',
};
const DEVICE_KIND: Record<string, EventPersonKind> = { person: 'person', group: 'group', room: 'room', resource: 'resource' };
const DEVICE_FREQ: Record<string, EventRecurrence['freq']> = { daily: 'daily', weekly: 'weekly', monthly: 'monthly', yearly: 'yearly' };
const WEEKDAY_CODE = ['', 'SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

/** Person aus dem Gerätekalender (iPhone: Name und oft „mailto:“-Adresse in `url`, Android: Name und `email`) */
function devicePerson(p: { name?: string; email?: string; url?: string; status?: string; role?: string; type?: string; isCurrentUser?: boolean }): EventPerson | undefined {
  const mail = p.email?.trim() || (p.url?.startsWith('mailto:') ? p.url.slice(7).trim() : '');
  const name = p.name?.trim();
  const link = mail ? undefined : webUrl(p.url);
  if (!name && !mail && !link) return undefined;
  return compact({
    name: name && name.toLowerCase() !== mail.toLowerCase() ? name.slice(0, 200) : undefined,
    email: mail || undefined,
    link,
    status: p.status ? DEVICE_STATUS[p.status] : undefined,
    role: p.role ? DEVICE_ROLE[p.role] : undefined,
    kind: p.type ? DEVICE_KIND[p.type] : undefined,
    me: p.isCurrentUser || undefined,
  }) as EventPerson;
}

/** Alles Übrige eines Termins aus dem Gerätekalender, in denselben Feldern wie beim iCal-Weg */
function deviceDetails(e: DeviceEvent, attendees: DeviceAttendee[]): EventDetails {
  const r = e.recurrenceRule;
  const recurrence: EventRecurrence | undefined =
    r && DEVICE_FREQ[r.frequency]
      ? (compact({
          freq: DEVICE_FREQ[r.frequency],
          interval: r.interval && r.interval > 1 ? r.interval : undefined,
          byDay: r.daysOfTheWeek?.map((d) => `${d.weekNumber ? d.weekNumber : ''}${WEEKDAY_CODE[d.dayOfTheWeek] ?? ''}`).filter((d) => /[A-Z]{2}$/.test(d)),
          byMonthDay: r.daysOfTheMonth,
          byMonth: r.monthsOfTheYear,
          count: r.occurrence,
          until: r.endDate ? new Date(r.endDate).toISOString() : undefined,
        }) as EventRecurrence)
      : undefined;
  const organizer = e.organizer
    ? devicePerson({ ...e.organizer, email: e.organizerEmail })
    : e.organizerEmail
      ? devicePerson({ email: e.organizerEmail })
      : undefined;
  const iso = (d?: string | Date) => (d ? new Date(d).toISOString() : undefined);
  const description = htmlToText(e.notes);
  const status = e.status === 'confirmed' ? 'confirmed' : e.status === 'tentative' ? 'tentative' : e.status === 'canceled' ? 'cancelled' : undefined;
  return compact({
    description,
    url: webUrl(e.url),
    status,
    conference: conferenceLink([], [e.location, e.notes, e.url]),
    organizer,
    attendees: uniquePeople(attendees.map(devicePerson)),
    recurrence,
    free: e.availability === 'free' ? true : undefined,
    visibility: e.accessLevel === 'public' ? 'public' : e.accessLevel === 'private' ? 'private' : e.accessLevel === 'confidential' ? 'confidential' : undefined,
    alarms: e.alarms?.map((a) => (typeof a.relativeOffset === 'number' ? -a.relativeOffset : undefined)).filter((m): m is number => typeof m === 'number'),
    timeZone: textOf(e.timeZone, 100),
    created: iso(e.creationDate),
    modified: iso(e.lastModifiedDate),
    extra: compact({
      'X-GUESTS-CAN-MODIFY': e.guestsCanModify === undefined ? undefined : String(e.guestsCanModify),
      'X-GUESTS-CAN-INVITE-OTHERS': e.guestsCanInviteOthers === undefined ? undefined : String(e.guestsCanInviteOthers),
      'X-GUESTS-CAN-SEE-GUESTS': e.guestsCanSeeGuests === undefined ? undefined : String(e.guestsCanSeeGuests),
      'X-AVAILABILITY': e.availability && e.availability !== 'busy' && e.availability !== 'free' ? String(e.availability) : undefined,
    }) as Record<string, string>,
  }) as EventDetails;
}

// ---------- Zusammen ----------

/**
 * Termine aus allen verbundenen Kalendern ab heute, nach Beginn sortiert. `cancelled`: abgesagte mit (nur die Liste in
 * Routine zeigt sie, durchgestrichen); Zählungen, Tagesplan und Kater bekommen sie nicht.
 */
export async function upcomingCalendarEvents(days = 7, { cancelled = false }: { cancelled?: boolean } = {}): Promise<CalendarEvent[]> {
  const [linked, device] = await Promise.all([linkedEvents(days).catch(() => []), deviceEvents(days)]);
  const today = localDate();
  return [...linked, ...device]
    .filter((e) => eventDate(e) >= today && (cancelled || e.status !== 'cancelled'))
    .sort((a, b) => eventStart(a).getTime() - eventStart(b).getTime());
}

/** Ortsdatum des Beginns, „JJJJ-MM-TT“ */
export const eventDate = (e: CalendarEvent) => (e.allDay ? e.start.slice(0, 10) : localDate(new Date(e.start)));
const eventStart = (e: CalendarEvent) => (e.allDay ? new Date(`${e.start.slice(0, 10)}T00:00:00`) : new Date(e.start));
/** „HH:MM“ in Ortszeit */
export const eventTime = (iso: string) => {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

// ---------- Ein Termin in den eigenen Kalender (Schaufenster, Daria, 2026-11-10) ----------

export type SingleEvent = { id: string; title: string; start: Date; end?: Date; location?: string; notes?: string };

const icsTime = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const icsText = (s: string) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/[,;]/g, (c) => `\\${c}`);

/** Kalenderdatei (.ics) mit einem oder mehreren Terminen; ohne Ende je eine Stunde */
export function eventIcs(e: SingleEvent | SingleEvent[]): string {
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//KiezCoins//Schaufenster//DE',
    ...(Array.isArray(e) ? e : [e]).flatMap(veventLines),
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}

function veventLines(e: SingleEvent): string[] {
  const end = e.end ?? new Date(e.start.getTime() + 60 * 60 * 1000);
  return [
    'BEGIN:VEVENT',
    `UID:${e.id}@kiezcoins.de`,
    `DTSTAMP:${icsTime(new Date())}`,
    `DTSTART:${icsTime(e.start)}`,
    `DTEND:${icsTime(end)}`,
    `SUMMARY:${icsText(e.title)}`,
    ...(e.location ? [`LOCATION:${icsText(e.location)}`] : []),
    ...(e.notes ? [`DESCRIPTION:${icsText(e.notes)}`] : []),
    'END:VEVENT',
  ];
}

/**
 * „In meine anderen Kalender“ (Daria, 2026-11-13): Im Browser lädt das eine Kalenderdatei herunter, die Kalender-Apps öffnen.
 * In der Android-App öffnet sich der Kalender des Handys mit dem fertigen Termin. `false`, wenn es nicht ging.
 */
export async function addToMyCalendar(e: SingleEvent): Promise<boolean> {
  return addAllToMyCalendar([e], e.title);
}

/**
 * „In meine anderen Kalender“ für alle kommenden Termine eines Schaufensters (Daria, 2026-11-13): Im Browser eine
 * Kalenderdatei mit allen Terminen, in der Android-App nacheinander der Kalender des Handys für jeden Termin.
 */
export async function addAllToMyCalendar(events: SingleEvent[], name: string): Promise<boolean> {
  if (!events.length) return false;
  if (Platform.OS === 'web') {
    try {
      const url = URL.createObjectURL(new Blob([eventIcs(events)], { type: 'text/calendar' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `${name.replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 40) || 'Termin'}.ics`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      return true;
    } catch {
      return false;
    }
  }
  const Calendar = expoCalendar();
  if (!Calendar) return false;
  try {
    for (const e of events) {
      await Calendar.createEventInCalendarAsync({
        title: e.title,
        startDate: e.start,
        endDate: e.end ?? new Date(e.start.getTime() + 60 * 60 * 1000),
        location: e.location,
        notes: e.notes,
      });
    }
    return true;
  } catch {
    return false;
  }
}
