import { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { eventTime, type CalendarEvent } from '@kiezcoins/daten/data/calendar';
import { fileSize } from '../../data/chat';
import type { EventPerson, EventRecurrence } from '@kiezcoins/daten/data/calendarDetails';
import { personKey } from '@kiezcoins/daten/data/calendarDetails';
import { formatDateLong } from '../../data/format';
import { dayName, weekdayLong } from '../../data/katerRoutine';
import { addDays, localDate } from '@kiezcoins/daten/data/reminders';
import { t } from '@kiezcoins/sprache/texts';
import { openLink } from '@kiezcoins/ui/lib/places';
import { color, space, text, themed } from '@kiezcoins/ui/theme/tokens';
import { ClampText } from '@kiezcoins/ui/components/ClampText';
import { LinkedText } from '@kiezcoins/ui/components/Content';
import { Icon } from '@kiezcoins/ui/components/icons/Icon';
import { Text } from '@kiezcoins/ui/components/T';
import { styles as cardStyles } from './styles';

/**
 * Zeile über einem Termin aus einem verbundenen Kalender, wie bei eigenen Terminen („Mo, 04.01. von 10:00 bis 11:30“,
 * Maria, 2026-12-28: alle Angaben übernehmen). Endet er an einem anderen Tag, steht das Ende in der ausgeklappten Karte.
 */
export function calendarWhen(e: CalendarEvent): string {
  if (e.status === 'cancelled') return t('Abgesagt');
  const day = dayName(e.allDay ? e.start.slice(0, 10) : localDate(new Date(e.start)));
  if (e.allDay) {
    const last = lastDay(e);
    return last ? t('{day} bis {until}', { day, until: dayName(last) }) : `${day} ${t('ganztägig')}`;
  }
  const from = eventTime(e.start);
  if (e.end && sameDay(e.start, e.end) && e.end !== e.start) return t('{day} von {from} bis {until}', { day, from, until: eventTime(e.end) });
  return t('{day} um {at}', { day, at: from });
}

/** Letzter Tag eines ganztägigen Termins über mehrere Tage („JJJJ-MM-TT“), sonst `null` */
function lastDay(e: CalendarEvent): string | null {
  if (!e.end) return null;
  const [y, m, d] = e.end.slice(0, 10).split('-').map(Number);
  const last = localDate(addDays(-1, new Date(y, m - 1, d)));
  return last > e.start.slice(0, 10) ? last : null;
}

const sameDay = (a: string, b: string) => localDate(new Date(a)) === localDate(new Date(b));

/** Hat der Termin etwas, das erst die ausgeklappte Karte zeigt? */
export function hasCalendarDetail(e: CalendarEvent): boolean {
  return !!(
    e.description ||
    e.status === 'tentative' ||
    e.recurrence ||
    e.organizer ||
    e.attendees?.length ||
    e.categories?.length ||
    e.attachments?.length ||
    e.skippedFiles?.length ||
    e.comment ||
    e.contact ||
    (!e.allDay && e.end && !sameDay(e.start, e.end))
  );
}

// Wörtlich in t(), damit die Übersetzung sie findet
const ordinal = (n: string): string | undefined =>
  ({ '1': t('erster'), '2': t('zweiter'), '3': t('dritter'), '4': t('vierter'), '5': t('fünfter'), '-1': t('letzter') })[n];
const DAY_NUMBER: Record<string, number> = { MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6, SU: 7 };

/** „Alle 2 Wochen am Montag, bis 31. März 2027“ */
export function recurrenceText(r: EventRecurrence): string | null {
  const n = r.interval ?? 1;
  const base =
    r.freq === 'daily'
      ? n > 1 ? t('Alle {n} Tage', { n }) : t('Jeden Tag')
      : r.freq === 'weekly'
        ? n > 1 ? t('Alle {n} Wochen', { n }) : t('Jede Woche')
        : r.freq === 'monthly'
          ? n > 1 ? t('Alle {n} Monate', { n }) : t('Jeden Monat')
          : r.freq === 'yearly'
            ? n > 1 ? t('Alle {n} Jahre', { n }) : t('Jedes Jahr')
            : null;
  if (!base) return null;
  const parts = [base];
  const days = (r.byDay ?? []).map((d) => /^(-?\d+)?([A-Z]{2})$/.exec(d)).filter((m): m is RegExpExecArray => !!m && !!DAY_NUMBER[m[2]]);
  const plain = days.filter((m) => !m[1]);
  const ranked = days.filter((m) => m[1]);
  if (plain.length) parts[0] = t('{rule} am {days}', { rule: base, days: plain.map((m) => weekdayLong(DAY_NUMBER[m[2]])).join(', ') });
  else if (ranked.length && ordinal(ranked[0][1]))
    parts[0] = t('{rule} am {rank} {day} im Monat', { rule: base, rank: ordinal(ranked[0][1]), day: weekdayLong(DAY_NUMBER[ranked[0][2]]) });
  else if (r.byMonthDay?.length && r.byMonthDay.every((d) => d > 0)) parts[0] = t('{rule} am {days}', { rule: base, days: r.byMonthDay.map((d) => `${d}.`).join(', ') });
  if (r.until) parts.push(t('bis {day}', { day: formatDateLong(r.until.length === 10 ? `${r.until}T12:00:00` : r.until) }));
  else if (r.count) parts.push(t('{n}-mal', { n: r.count }));
  return parts.join(', ');
}

const answer = (status?: EventPerson['status']): string | undefined =>
  status
    ? { accepted: t('zugesagt'), declined: t('abgesagt'), tentative: t('vielleicht'), pending: t('noch offen'), delegated: t('weitergegeben') }[status]
    : undefined;

/** So viele Teilnehmende zeigt die Karte, bevor „… weitere zeigen“ kommt */
const PEOPLE_SHOWN = 8;

/**
 * Ausgeklappter Termin aus einem verbundenen Kalender (Maria, 2026-12-28: „Wir importieren alle Informationen“): wie bei
 * eigenen Terminen die Beschreibung mit antippbaren Links, dazu, was der Kalender sonst weiß: vorläufig, Ende an einem
 * anderen Tag, Wiederholung, Organisator:in, Teilnehmende mit Antwort, Kategorien, Anhänge, Kontakt und Kommentar.
 * Teilnehmende mit Mail öffnen beim Tippen eine neue Mail. Frei/belegt, Sichtbarkeit, Priorität, Farbe, Erinnerungen des
 * Kalenders und unbekannte Angaben sind in den Daten, die Karte zeigt sie nicht.
 */
export function CalendarDetail({ e }: { e: CalendarEvent }) {
  const [allPeople, setAllPeople] = useState(false);
  const organizer = e.organizer;
  // Organisator:in steht oben, nicht noch einmal in der Liste
  const guests = (e.attendees ?? []).filter((p) => !organizer || personKey(p) !== personKey(organizer));
  const shown = allPeople ? guests : guests.slice(0, PEOPLE_SHOWN);
  const endsLater = !e.allDay && e.end && !sameDay(e.start, e.end);
  const repeat = e.recurrence ? recurrenceText(e.recurrence) : null;
  const facts = [
    e.status === 'tentative' ? t('Vorläufig') : null,
    endsLater && e.end ? t('Bis {when}', { when: `${dayName(localDate(new Date(e.end)))} ${t('um {time}', { time: eventTime(e.end) })}` }) : null,
    repeat,
  ].filter((f): f is string => !!f);
  return (
    <View style={cardStyles.detail}>
      {facts.length ? <Text style={cardStyles.sub}>{facts.join(' · ')}</Text> : null}
      {e.description ? <LinkedText own value={e.description} style={cardStyles.detailText} /> : null}
      {organizer || guests.length ? (
        <View style={styles.people}>
          {organizer ? (
            <Text style={cardStyles.detailText}>
              {`${t('Organisiert von')} `}
              <PersonName p={organizer} />
            </Text>
          ) : null}
          {guests.length ? (
            <>
              <Text style={cardStyles.meta}>{t('Teilnehmende')}</Text>
              {shown.map((p) => (
                <Text key={personKey(p)} style={cardStyles.detailText}>
                  <PersonName p={p} />
                  {answer(p.status) ? <Text style={styles.soft}>{` · ${answer(p.status)}`}</Text> : null}
                  {p.role === 'optional' ? <Text style={styles.soft}>{` · ${t('optional')}`}</Text> : null}
                </Text>
              ))}
              {guests.length > shown.length ? (
                <Pressable onPress={() => setAllPeople(true)} accessibilityRole="button" hitSlop={6} style={({ pressed }) => pressed && styles.pressed}>
                  <Text style={[cardStyles.detailText, styles.underline]}>{t('{n} weitere zeigen', { n: guests.length - shown.length })}</Text>
                </Pressable>
              ) : null}
            </>
          ) : null}
        </View>
      ) : null}
      {e.categories?.length ? <Text style={cardStyles.sub}>{t('Kategorien: {list}', { list: e.categories.join(', ') })}</Text> : null}
      {e.attachments?.length ? (
        <View style={styles.links}>
          {e.attachments.map((a) => (
            <Pressable key={a.url} onPress={() => openLink(a.url)} accessibilityRole="link" hitSlop={6} style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
              <Icon name="attach" size={14} color={color.routine.ink} />
              <ClampText noTranslate style={styles.linkText} lines={1}>
                {a.name ?? a.url.replace(/^https?:\/\/(www\.)?/, '')}
              </ClampText>
            </Pressable>
          ))}
        </View>
      ) : null}
      {/* Zu große mitgeschickte Dateien: wenigstens, dass es sie gibt (Maria, 2026-12-28: „nichts verloren gehen“) */}
      {e.skippedFiles?.map((f, i) => (
        <Text key={`${f.name}:${i}`} style={cardStyles.sub}>
          {t('{name} ({size}) liegt nur in Deinem Kalender', { name: f.name ?? t('Datei'), size: fileSize(f.size) })}
        </Text>
      ))}
      {e.contact ? <LinkedText own value={t('Kontakt: {contact}', { contact: e.contact })} style={cardStyles.detailText} /> : null}
      {e.comment ? <LinkedText own value={e.comment} style={cardStyles.detailText} /> : null}
    </View>
  );
}

/** Beschreibung als eine Zeile: Absätze zusammen, Adressen hinter Links weg („Agenda (https://…)“ → „Agenda“) */
export const previewText = (value: string): string =>
  value
    .replace(/\s*\((https?:\/\/[^\s)]+)\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Zugeklappter Termin mit Details (Maria, 2026-12-28: „nur im Defaultzustand … zeigen, also nicht alles von Anfang an
 * ausklappen“): Beschreibung in höchstens zwei Zeilen und die Teilnehmenden in einer Zeile, jeweils mit „…“, wenn
 * mehr da ist. Tippen klappt die Karte auf und zeigt alles.
 */
export function CalendarPreview({ e }: { e: CalendarEvent }) {
  const organizer = e.organizer;
  const people = [...(organizer ? [organizer] : []), ...(e.attendees ?? []).filter((p) => !organizer || personKey(p) !== personKey(organizer))];
  const names = people.map((p) => p.name ?? p.email ?? p.link).filter((n): n is string => !!n);
  const description = e.description ? previewText(e.description) : '';
  if (!description && !names.length) return null;
  return (
    <View style={styles.preview}>
      {description ? (
        <ClampText noTranslate style={cardStyles.detailText} lines={2}>
          {description}
        </ClampText>
      ) : null}
      {names.length ? (
        <ClampText noTranslate style={[cardStyles.detailText, styles.soft]} lines={1}>
          {t('Mit {names}', { names: names.join(', ') })}
        </ClampText>
      ) : null}
    </View>
  );
}

/** Name, sonst Mail; mit Mail antippbar (neue Mail), mit Link öffnet er die Seite. Räume und Geräte nur als Name. */
function PersonName({ p }: { p: EventPerson }) {
  const label = p.name ?? p.email ?? p.link ?? '';
  const thing = p.kind === 'room' || p.kind === 'resource';
  const open = thing ? undefined : p.email ? () => Linking.openURL(`mailto:${p.email}`).catch(() => {}) : p.link ? () => openLink(p.link!) : undefined;
  if (!open) return <Text noTranslate>{label}</Text>;
  return (
    <Text noTranslate style={styles.underline} onPress={open} accessibilityRole="link" accessibilityHint={p.email ? t('Schreibt eine Mail') : undefined}>
      {label}
    </Text>
  );
}

const styles = themed(() => StyleSheet.create({
  people: { gap: space[4] },
  preview: { gap: space[4], marginTop: space[12] },
  soft: { color: color.routine.inkSoft },
  underline: { textDecorationLine: 'underline' },
  pressed: { opacity: 0.6 },
  links: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space[16], rowGap: space[4] },
  link: { flexDirection: 'row', alignItems: 'center', gap: space[4], maxWidth: '100%', flexShrink: 1 },
  linkText: { ...text.labelSm, color: color.routine.ink, flexShrink: 1 },
}));
