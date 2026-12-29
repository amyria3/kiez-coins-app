import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { answerGroupEntry, setGroupEntryDone, type GroupEntry } from '@kiezcoins/daten/data/groupCalendar';
import { answerOf, doneBy, doneOn, entryKind, peopleInOrder } from '@kiezcoins/daten/data/groupEntryDates';
import { isoWeekday } from '@kiezcoins/daten/data/reminders';
import { weekdayShort } from '@kiezcoins/daten/data/weekdays';
import { errorText } from '@kiezcoins/daten/lib/errors';
import { getLanguage, localeTag, t } from '@kiezcoins/sprache/texts';
import { NoteField } from '@kiezcoins/routine/NoteField';
import { Button } from '@kiezcoins/ui/components/Button';
import { LinkedText } from '@kiezcoins/ui/components/Content';
import { Text } from '@kiezcoins/ui/components/T';
import { openInMaps, openLink, shortLinkText } from '@kiezcoins/ui/lib/places';
import { color, space, text, themed } from '@kiezcoins/ui/theme/tokens';
import { Faces } from './CalendarSources';
import { detail, Section } from './DetailSection';

/** „Mo. 28.12.“ */
const dayText = (d: Date) => {
  const short = weekdayShort(isoWeekday(d));
  return `${getLanguage() === 'de' ? `${short}.` : short} ${new Intl.DateTimeFormat(localeTag(), { day: '2-digit', month: '2-digit' }).format(d)}`;
};
const dateOf = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};

/** Unter dem Titel (Blatt E): „Mo. 28.12. · 19:30 bis 21:00“, Frist „bis 18:00“, ohne Tag „Irgendwann“ */
export function groupEntryWhen(e: GroupEntry, day: string): string {
  if (!e.onDate && !e.weekdays?.length) return t('Irgendwann');
  const date = dayText(dateOf(e.onDate ?? day));
  if (e.atTime && e.untilTime) return `${date} · ${t('{from} bis {until}', { from: e.atTime, until: e.untilTime })}`;
  if (e.atTime) return `${date} · ${e.atTime}`;
  if (e.untilTime) return `${date} · ${t('bis {time}', { time: e.untilTime })}`;
  return date;
}

/** „Tom, gestern um 21:14“ wie im Entwurf: heute, gestern, sonst der Tag */
function enteredText(e: GroupEntry, me: string | undefined, now: Date): string {
  const who = e.createdBy === me ? t('Du') : e.createdByName || t('ein früheres Mitglied');
  const at = new Date(e.createdAt);
  if (Number.isNaN(at.getTime())) return who;
  const time = `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
  const days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - new Date(at.getFullYear(), at.getMonth(), at.getDate()).getTime()) / 86_400_000);
  const when = days === 0 ? t('heute um {time}', { time }) : days === 1 ? t('gestern um {time}', { time }) : t('{day} um {time}', { day: dayText(at), time });
  return `${who}, ${when}`;
}

/** „1 Stunde“ wie in „Erinnerung vorher?“ im Formular */
function remindText(minutes: number): string {
  if (minutes === 0) return t('Keine');
  if (minutes % 1440 === 0) return minutes === 1440 ? t('1 Tag') : t('{count} Tage', { count: minutes / 1440 });
  if (minutes % 60 === 0) return minutes === 60 ? t('1 Stunde') : t('{count} Stunden', { count: minutes / 60 });
  return t('{count} Minuten', { count: minutes });
}

/** Antwort einer Person wie bei Google-Terminen (Blatt E): „ja“, „noch offen“, „kann nicht“ */
const answerText = (a: GroupEntry['people'][number]['answer']) => (a === 'yes' ? t('ja') : a === 'no' ? t('kann nicht') : t('noch offen'));

/**
 * Eintrag eines gemeinsamen Kalenders, geöffnet (Blatt E): Kalender, Ort, Beschreibung, Link, „Wer ist dabei“ mit
 * Antwort, „Eingetragen von“, „Erinnerung vorher“, darunter die eigene Notiz. Wie der geöffnete Google-Termin (Blatt G)
 * aus denselben Abschnitten. Bearbeiten steht oben rechts, die Antwort unten (`GroupEntryActions`).
 */
export function GroupEntryDetail({ e, me, compact, now = new Date() }: { e: GroupEntry; me?: string; compact?: boolean; now?: Date }) {
  return (
    <View>
      <Section label="Kalender">
        <Text noTranslate style={detail.value}>
          {e.groupName}
        </Text>
      </Section>
      {e.place ? (
        <Section label="Ort">
          <Text noTranslate style={detail.value}>
            {e.place}
          </Text>
          <Text style={detail.link} accessibilityRole="link" onPress={() => openInMaps(e.place!)}>
            In Karten öffnen
          </Text>
        </Section>
      ) : null}
      {e.description ? (
        <Section label="Beschreibung">
          <LinkedText own value={e.description} style={detail.value} />
        </Section>
      ) : null}
      {e.link ? (
        <Section label="Link">
          <Text noTranslate numberOfLines={1} style={detail.link} accessibilityRole="link" onPress={() => openLink(e.link!)}>
            {shortLinkText(e.link)}
          </Text>
        </Section>
      ) : null}
      {e.phone ? (
        <Section label="Telefon">
          <Text noTranslate style={detail.link} accessibilityRole="link" onPress={() => openLink(`tel:${e.phone}`)}>
            {e.phone}
          </Text>
        </Section>
      ) : null}
      {e.people.length ? (
        <Section label="Wer ist dabei">
          {peopleInOrder(e.people, me).map((p) => {
            const name = p.userId === me ? t('Du') : p.name;
            return (
              <View key={p.userId} style={[styles.person, compact && styles.personCompact]}>
                <Faces people={[{ userId: p.userId, handle: name }]} small={compact} />
                <Text noTranslate numberOfLines={1} style={[compact ? detail.value : styles.name, styles.grow]}>
                  {name}
                </Text>
                <Text style={styles.answer}>{answerText(p.answer)}</Text>
              </View>
            );
          })}
        </Section>
      ) : null}
      <Section label="Eingetragen von">
        <Text noTranslate style={detail.value}>
          {enteredText(e, me, now)}
        </Text>
      </Section>
      {e.remindBefore !== undefined && (e.atTime || e.untilTime) ? (
        <Section label="Erinnerung vorher">
          <Text style={detail.value}>{remindText(e.remindBefore)}</Text>
        </Section>
      ) : null}
      <Text style={styles.own}>Nur für Dich</Text>
      <NoteField kind="group" id={e.id} />
    </View>
  );
}

/**
 * Unten (Blatt E): „Kann nicht“ und „Bin dabei“ bei Terminen und bei allem, wo jemand eingetragen ist; die gewählte
 * Antwort ist gefüllt, offen ist es „Bin dabei“. Eine Aufgabe für alle („Müll rausbringen“) hakt eine Person für alle
 * ab: dann „Erledigt“. Regel wie die Karte in KiezCoins (`groupCards.tsx`).
 */
/** `split`: nebeneinander in einer Zeile, je halb so breit (Desktop-Spalte) */
export function GroupEntryActions({ e, me, day, onChanged, split }: { e: GroupEntry; me?: string; day: string; onChanged: () => void; split?: boolean }) {
  const [busy, setBusy] = useState(false);
  const mine = answerOf(e, me);
  const answers = entryKind(e) === 'termin' || e.people.length > 0;
  const run = (job: () => Promise<void>) => {
    setBusy(true);
    job()
      .then(onChanged)
      .catch((error) => Alert.alert(t('Nicht gespeichert'), errorText(error)))
      .finally(() => setBusy(false));
  };
  if (!answers) {
    const done = doneOn(e, day);
    const by = doneBy(e, day);
    return (
      <Button
        label={done ? (by ? t('Erledigt von {name}', { name: by }) : 'Erledigt') : 'Erledigt'}
        variant={done ? 'secondary' : 'primary'}
        onPress={() => run(() => setGroupEntryDone(e.id, day, !done))}
        busy={busy}
      />
    );
  }
  // Wer nicht eingetragen ist, antwortet nicht; der Eintrag betrifft dann alle
  if (e.people.length && mine === undefined) return null;
  const answer = (a: 'yes' | 'no') => (mine === a ? undefined : run(() => answerGroupEntry(e.id, a)));
  return (
    <>
      <Button label="Kann nicht" variant={mine === 'no' ? 'primary' : 'secondary'} onPress={() => answer('no')} disabled={busy} style={split ? styles.half : undefined} />
      <Button label="Bin dabei" variant={mine === 'no' ? 'secondary' : 'primary'} onPress={() => answer('yes')} disabled={busy} style={split ? styles.half : undefined} />
    </>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    person: { flexDirection: 'row', alignItems: 'center', gap: space[12], paddingVertical: space[4] },
    personCompact: { gap: space[8], paddingVertical: 2 },
    name: { ...text.bodyLarge, color: color.text.primary },
    answer: { ...text.small, color: color.text.secondary },
    grow: { flex: 1, minWidth: 0 },
    half: { flex: 1, minWidth: 0 },
    own: { ...text.small, color: color.text.secondary, paddingTop: space[24], paddingBottom: space[8] },
  }),
);
