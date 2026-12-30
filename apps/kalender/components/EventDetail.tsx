import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { eventTime, upcomingCalendarEvents, type CalendarEvent } from '@kiezcoins/daten/data/calendar';
import { BEFORE_HOURS } from '@kiezcoins/daten/data/travelStart';
import { personKey, type EventPerson } from '@kiezcoins/daten/data/calendarDetails';
import { leaveAt, type Travel } from '@kiezcoins/daten/data/travel';
import { isoWeekday, localDate } from '@kiezcoins/daten/data/reminders';
import { weekdayShort } from '@kiezcoins/daten/data/weekdays';
import { getLanguage, localeTag, t } from '@kiezcoins/sprache/texts';
import { LinkedText } from '@kiezcoins/ui/components/Content';
import { useSaveMarks } from '@kiezcoins/ui/components/SaveMark';
import { Text } from '@kiezcoins/ui/components/T';
import { TravelFields, useTravel } from '@kiezcoins/routine/TravelFields';
import { NoteField } from '@kiezcoins/routine/NoteField';
import { openInMaps, openLink, shortLinkText } from '@kiezcoins/ui/lib/places';
import { color, space, text, themed } from '@kiezcoins/ui/theme/tokens';
import { Faces } from './CalendarSources';
import { TravelFromHere } from './TravelFromHere';
import { Sign } from './DayList';
import { detail, Section } from './DetailSection';

/** So viele Eingeladene stehen da, bevor „und 9 weitere“ kommt (Blatt G) */
const PEOPLE_SHOWN = 3;
/** Erinnerung vor Terminen mit Anreise: Fahrzeit und 20 Minuten (Blatt G) */
const BUFFER = 20;

/**
 * Termin aus einem verbundenen Kalender, geöffnet (Blatt G): alles, was der Kalender mitbringt (Kalender, Ort,
 * Beschreibung, Link, Eingeladene mit Antwort), darunter, was nur Dich angeht (Anreise und Erinnerung). Am Handy als
 * eigene Seite, am Desktop rechts neben dem Kalender. Abschnitte ohne Inhalt fehlen.
 */
export function EventDetail({ e, myEmail, compact }: { e: CalendarEvent; travel?: Travel; myEmail?: string; compact?: boolean }) {
  const [all, setAll] = useState(false);
  const organizer = e.organizer;
  // Organisator:in oben, dann die übrigen Eingeladenen
  const people: EventPerson[] = [...(organizer ? [organizer] : []), ...(e.attendees ?? []).filter((p) => !organizer || personKey(p) !== personKey(organizer))];
  const isOrganizer = (p: EventPerson) => !!organizer && personKey(p) === personKey(organizer);
  const shown = all ? people : people.slice(0, PEOPLE_SHOWN);
  const nameOf = (p: EventPerson) => (p.me || (myEmail && p.email?.toLowerCase() === myEmail.toLowerCase()) ? t('Du') : (p.name ?? p.email ?? ''));
  const start = e.allDay ? null : eventTime(e.start);
  return (
    <View>
      {/* Am Desktop steht der Kalender schon in der Zeile daneben (Blatt G unten) */}
      {compact ? null : (
        <Section label="Kalender">
          <View style={styles.calendar}>
            <Sign sign="linked" quiet={false} />
            <Text noTranslate style={detail.value}>
              {e.calendar}
            </Text>
          </View>
        </Section>
      )}
      {e.location ? (
        <Section label="Ort">
          <Text noTranslate style={detail.value}>
            {e.location}
          </Text>
          {/* Öffnet die Karten-App des Geräts, im Browser Google Maps (wie im Habit, Blatt H) */}
          <Text style={detail.link} accessibilityRole="link" onPress={() => openInMaps(e.location!)}>
            In Karten öffnen
          </Text>
        </Section>
      ) : null}
      {e.description ? (
        <Section label="Beschreibung">
          <LinkedText own value={e.description} style={detail.value} />
        </Section>
      ) : null}
      {e.url ? (
        <Section label="Link">
          <Text noTranslate numberOfLines={1} style={detail.link} accessibilityRole="link" onPress={() => openLink(e.url!)}>
            {shortLinkText(e.url)}
          </Text>
        </Section>
      ) : null}
      {people.length ? (
        <Section label={t('Eingeladen · {count} Personen', { count: people.length })}>
          {compact ? (
            // Desktop (Blatt G unten): Profilkreise und Namen in einer Zeile
            <View style={styles.calendar}>
              <Faces people={people.slice(0, PEOPLE_SHOWN).map((p) => ({ userId: personKey(p), handle: nameOf(p) }))} small />
              <Text noTranslate style={[detail.value, styles.grow]}>
                {people.length > PEOPLE_SHOWN
                  ? t('{names} und {count} weitere', { names: people.slice(0, PEOPLE_SHOWN).map(nameOf).join(', '), count: people.length - PEOPLE_SHOWN })
                  : people.map(nameOf).join(', ')}
              </Text>
            </View>
          ) : (
            <>
              {shown.map((p) => (
                <View key={personKey(p)} style={styles.person}>
                  <Faces people={[{ userId: personKey(p), handle: nameOf(p) }]} />
                  <Text noTranslate numberOfLines={1} style={[styles.name, styles.grow]}>
                    {nameOf(p)}
                  </Text>
                  {answerOf(p, isOrganizer(p)) ? <Text style={styles.answer}>{answerOf(p, isOrganizer(p))}</Text> : null}
                </View>
              ))}
              {people.length > shown.length ? (
                <Pressable onPress={() => setAll(true)} accessibilityRole="button" style={({ pressed }) => [styles.more, pressed && detail.pressed]}>
                  <Text style={detail.soft}>{t('und {count} weitere', { count: people.length - shown.length })}</Text>
                </Pressable>
              ) : null}
            </>
          )}
        </Section>
      ) : null}
      <Text style={styles.own}>Nur für Dich</Text>
      {start ? <OwnTravel e={e} start={start} /> : null}
      <NoteField kind="calendar" id={e.id} />
    </View>
  );
}

/**
 * Unter „Nur für Dich“ (Blatt G): wie Du hinkommst und wann Du losmusst, auch an Terminen aus Google. Gespeichert in
 * `travel_times` mit Art `calendar`, sofort beim Wählen; nur Du siehst es.
 */
/**
 * Termin davor mit Ort, der höchstens 2 Stunden vor diesem endet (Deine Orte, Maria Arkadieff, 2026-12-30): Von dort
 * rechnet die Schätzung. Gesucht wird unter den Terminen der verbundenen Kalender.
 */
function useBefore(e: CalendarEvent): { title: string; place: string; endsAt: Date } | null {
  const [before, setBefore] = useState<{ title: string; place: string; endsAt: Date } | null>(null);
  useEffect(() => {
    if (e.allDay) return;
    let alive = true;
    const begins = new Date(e.start).getTime();
    upcomingCalendarEvents(2).then(
      (all) => {
        const hit = all
          .filter((x) => x.id !== e.id && !x.allDay && x.end && x.location?.trim())
          .map((x) => ({ title: x.title, place: x.location!.trim(), endsAt: new Date(x.end!) }))
          .filter((x) => x.endsAt.getTime() <= begins && begins - x.endsAt.getTime() <= BEFORE_HOURS * 3600 * 1000 && x.place !== e.location?.trim())
          .sort((a, b) => b.endsAt.getTime() - a.endsAt.getTime())[0];
        if (alive) setBefore(hit ?? null);
      },
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, [e.id, e.start, e.allDay, e.location]);
  return before;
}

function OwnTravel({ e, start }: { e: CalendarEvent; start: string }) {
  const before = useBefore(e);
  const startsAt = e.allDay ? undefined : new Date(e.start);
  const travel = useTravel({ id: e.id, place: e.location ?? '', live: true, kind: 'calendar', startsAt, before });
  const saves = useSaveMarks();
  const v = travel.value;
  return (
    <>
      <View style={styles.travel}>
        <TravelFields travel={travel} id={e.id} hasPlace={!!e.location} track={(key, work) => void saves.track(key, work)} mark={saves.mark} label="Wie kommst Du hin?" />
      </View>
      <TravelFromHere travel={travel} start={start} startsAt={new Date(e.start)} />
      {v ? (
        <Section label="Erinnerung">
          <Text noTranslate style={detail.value}>
            {/* Maria Arkadieff, 2026-12-30: „geschätzte Fahrzeit +“; eigene Minuten sind keine Schätzung */}
            {v.estimated
              ? t('Geschätzte Fahrzeit + 20 Minuten vorher · um {time}', { time: leaveAt(start, v.minutes + BUFFER) })
              : t('Fahrzeit + 20 Minuten vorher · um {time}', { time: leaveAt(start, v.minutes + BUFFER) })}
          </Text>
        </Section>
      ) : null}
    </>
  );
}

/** Unter dem Titel (Blatt G): „Mo. 28.12. · 16:00 bis 17:30“, ganztägig „Mo. 28.12. · ganztägig“ */
export function eventWhen(e: CalendarEvent): string {
  const d = e.allDay ? new Date(`${e.start.slice(0, 10)}T12:00:00`) : new Date(e.start);
  const short = weekdayShort(isoWeekday(d));
  const day = `${getLanguage() === 'de' ? `${short}.` : short} ${new Intl.DateTimeFormat(localeTag(), { day: '2-digit', month: '2-digit' }).format(d)}`;
  if (e.allDay) return `${day} · ${t('ganztägig')}`;
  const sameDay = e.end && localDate(new Date(e.end)) === localDate(d);
  return e.end && sameDay ? `${day} · ${t('{from} bis {until}', { from: eventTime(e.start), until: eventTime(e.end) })}` : `${day} · ${eventTime(e.start)}`;
}

/** Antwort der Eingeladenen wie im Entwurf: organisiert, ja, vielleicht, nein; ohne Antwort nichts */
function answerOf({ status }: EventPerson, organizer: boolean): string | null {
  if (organizer) return t('organisiert');
  if (status === 'accepted') return t('ja');
  if (status === 'tentative') return t('vielleicht');
  if (status === 'declined') return t('nein');
  return null;
}

const styles = themed(() =>
  StyleSheet.create({
    calendar: { flexDirection: 'row', alignItems: 'center', gap: space[8] },
    person: { flexDirection: 'row', alignItems: 'center', gap: space[12], paddingVertical: space[4] },
    // Namen wie Zeilentitel (Blatt G), eine Stufe über den Werten
    name: { ...text.bodyLarge, color: color.text.primary },
    answer: { ...text.small, color: color.text.secondary },
    more: { paddingLeft: 24 + space[12], paddingVertical: space[4] },
    grow: { flex: 1, minWidth: 0 },
    travel: { gap: space[16], paddingBottom: space[16] },
    own: { ...text.small, color: color.text.secondary, paddingTop: space[24], paddingBottom: space[8] },
  }),
);
