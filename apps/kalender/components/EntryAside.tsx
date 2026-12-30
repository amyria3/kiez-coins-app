import { StyleSheet, View } from 'react-native';
import { ScrollView } from '@kiezcoins/ui/components/Scroll';
import { CALENDAR_ENTRY_WIDTH, CalendarAside, calendarAside } from '@kiezcoins/ui/components/CalendarFrame';

import type { CalendarEvent } from '@kiezcoins/daten/data/calendar';
import type { Travel } from '@kiezcoins/daten/data/travel';
import { ReminderForm } from '@kiezcoins/routine/ReminderForm';
import { suggestForForm } from '../lib/formSuggest';
import { Text } from '@kiezcoins/ui/components/T';
import { color, font, space, text, themed } from '@kiezcoins/ui/theme/tokens';
import { EventDetail, eventWhen } from './EventDetail';
import { GroupEntryActions, GroupEntryDetail, groupEntryWhen } from './GroupEntryDetail';
import type { GroupEntry } from '@kiezcoins/daten/data/groupCalendar';
import { capitalize, localDate } from '@kiezcoins/daten/data/reminderDates';
import { ACTIONS } from '@kiezcoins/ui/lib/actions';

/** Was rechts offen ist: eigener Eintrag (`id`) oder Eintrag eines gemeinsamen Kalenders (`group`) */
/** Feld so breit wie zuvor (Lesebreite Menü ohne 2 × 24), die Ränder nach dem Raster dazu */
export const ENTRY_ASIDE_WIDTH = CALENDAR_ENTRY_WIDTH;

/** Titel beim Bearbeiten nach dem, was der Eintrag ist (Koordinator, 2026-12-30: Aufgaben hießen „Termin bearbeiten“) */
export const EDIT_TITLE = { termin: 'Termin bearbeiten', aufgabe: 'Aufgabe bearbeiten', habit: 'Habit bearbeiten' } as const;

export type OpenEntry = {
  id: string;
  group: boolean;
  event?: CalendarEvent;
  travel?: Travel;
  /** Gemeinsamer Eintrag zum Ansehen (Blatt E) statt gleich das Formular; `day`: an diesem Tag geöffnet */
  view?: boolean;
  day?: string;
};

/**
 * Desktop (Blatt G unten, „Tag mit geöffnetem Termin“): Ein Eintrag öffnet sich in einer Spalte rechts neben dem
 * Kalender, oben „Schließen“, darunter dasselbe Formular wie am Handy (`@kiezcoins/routine`). Der Kalender bleibt
 * daneben stehen; Speichern schließt die Spalte und lädt neu.
 */
export function EntryAside({
  entry,
  groupEntry,
  me,
  onClose,
  onSaved,
  onEdit,
  onChanged,
  myEmail,
  barHeight,
}: {
  entry: OpenEntry;
  groupEntry?: GroupEntry;
  me?: string;
  onClose: () => void;
  onSaved: () => void;
  onEdit?: () => void;
  onChanged?: () => void;
  myEmail?: string;
  /** Höhe der Kopfleiste links daneben: „Schließen“ steht auf ihrer Mittellinie */
  barHeight?: number;
}) {
  const bar = barHeight ? { height: barHeight } : null;
  // Eintrag eines gemeinsamen Kalenders (Blatt E, Desktop): „Schließen“ links, „Bearbeiten“ rechts, unten die Antwort
  if (entry.view && groupEntry) {
    const day = entry.day ?? localDate();
    return (
      <CalendarAside width={ENTRY_ASIDE_WIDTH}>
        <ScrollView contentContainerStyle={calendarAside.content}>
          <View style={[styles.head, bar]}>
            <Text style={styles.close} accessibilityRole="button" onPress={onClose}>
              Schließen
            </Text>
            <Text style={styles.close} accessibilityRole="button" onPress={onEdit}>
              {ACTIONS.edit.label}
            </Text>
          </View>
          <View>
            <Text noTranslate style={styles.title} accessibilityRole="header">
              {capitalize(groupEntry.want)}
            </Text>
            <Text noTranslate style={styles.when}>
              {groupEntryWhen(groupEntry, day)}
            </Text>
          </View>
          <GroupEntryDetail e={groupEntry} me={me} compact />
          <View style={styles.answer}>
            <GroupEntryActions e={groupEntry} me={me} day={day} onChanged={onChanged ?? onSaved} split />
          </View>
        </ScrollView>
      </CalendarAside>
    );
  }
  // Termin aus einem verbundenen Kalender (Blatt G unten): nur ansehen, geändert wird er dort, wo er herkommt
  if (entry.event)
    return (
      <CalendarAside width={ENTRY_ASIDE_WIDTH}>
        <ScrollView contentContainerStyle={calendarAside.content}>
          <View style={[styles.head, bar]}>
            <Text style={styles.close} accessibilityRole="button" onPress={onClose}>
              Schließen
            </Text>
          </View>
          <View>
            <Text noTranslate style={styles.title} accessibilityRole="header">
              {entry.event.title}
            </Text>
            <Text noTranslate style={styles.when}>
              {eventWhen(entry.event)}
            </Text>
          </View>
          <EventDetail e={entry.event} travel={entry.travel} myEmail={myEmail} compact />
        </ScrollView>
      </CalendarAside>
    );
  return (
    <CalendarAside width={ENTRY_ASIDE_WIDTH}>
      <ReminderForm
        withTravel
        suggestTime={suggestForForm}
        key={`${entry.group ? 'g' : 'r'}:${entry.id}`}
        editId={entry.group ? undefined : entry.id}
        groupEditId={entry.group ? entry.id : undefined}
        autoFocus={false}
        onSaved={onSaved}
        shell={({ fields, save, entryKind }) => (
          <ScrollView contentContainerStyle={calendarAside.content} keyboardShouldPersistTaps="handled">
            <View style={[styles.head, bar]}>
              <Text style={styles.close} accessibilityRole="button" onPress={onClose}>
                Schließen
              </Text>
            </View>
            <Text style={styles.title} accessibilityRole="header">
              {entry.group ? 'Eintrag bearbeiten' : (entryKind ? EDIT_TITLE[entryKind] : '')}
            </Text>
            {fields}
            <View style={styles.save}>{save}</View>
          </ScrollView>
        )}
      />
    </CalendarAside>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    close: { ...text.small, fontFamily: font.medium, color: color.text.primary, paddingVertical: space[12] },
    title: { ...text.headline, color: color.text.primary },
    save: { flexDirection: 'row', justifyContent: 'flex-end' },
    // Erste Zeile auf der Mittellinie der Kopfleiste links daneben (Raster, Maria 2026-12-29)
    head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    answer: { flexDirection: 'row', gap: space[8] },
    when: { ...text.small, color: color.text.secondary, marginTop: space[4] },
  }),
);
