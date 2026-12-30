import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button } from '@kiezcoins/ui/components/Button';
import { useHabitDetail } from './HabitPanel';
import { ScrollView } from '@kiezcoins/ui/components/Scroll';
import { CALENDAR_ENTRY_WIDTH, CalendarAside, calendarAside } from '@kiezcoins/ui/components/CalendarFrame';

import type { CalendarEvent } from '@kiezcoins/daten/data/calendar';
import type { Travel } from '@kiezcoins/daten/data/travel';
import { ReminderForm } from '@kiezcoins/routine/ReminderForm';
import { suggestForForm } from '../lib/formSuggest';
import { Text } from '@kiezcoins/ui/components/T';
import { Icon } from '@kiezcoins/ui/components/icons/Icon';
import { Pressable } from 'react-native';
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
  /** Habit zum Ansehen (Blatt H) aus Habits und Stats; „Bearbeiten“ öffnet dann das Formular */
  habit?: boolean;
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
  headHeight,
  fill,
  contentStyle,
}: {
  entry: OpenEntry;
  groupEntry?: GroupEntry;
  me?: string;
  onClose: () => void;
  onSaved: () => void;
  onEdit?: () => void;
  onChanged?: () => void;
  myEmail?: string;
  /** Höhe der ersten Zeile der Kopfleiste links daneben: „Schließen“ steht auf ihrer Mittellinie */
  barHeight?: number;
  /** So hoch ist der Kopf über dem Titel, damit der Titel auf der Linie des Titels links steht (Maria, 2026-12-30: „Layout ?“) */
  headHeight?: number;
  /** In der Zelle fürs Bearbeiten (`GrowCell`): ohne eigene Spalte, füllt die Zelle; Ränder aus `contentStyle` */
  fill?: boolean;
  contentStyle?: object;
}) {
  const bar = barHeight ? { height: barHeight } : null;
  const lead = headHeight ? { height: headHeight } : null;
  const Column = fill ? FillColumn : CalendarAside;
  const content = [calendarAside.content, contentStyle];
  if (entry.habit) return <HabitAside id={entry.id} Column={Column} content={content} bar={bar} lead={lead} onClose={onClose} onEdit={onEdit} onChanged={onChanged} />;
  // Eintrag eines gemeinsamen Kalenders (Blatt E, Desktop): „Schließen“ links, „Bearbeiten“ rechts, unten die Antwort
  if (entry.view && groupEntry) {
    const day = entry.day ?? localDate();
    return (
      <Column width={ENTRY_ASIDE_WIDTH}>
        <ScrollView contentContainerStyle={content}>
          <Head bar={bar} lead={lead}>
            <CloseLink onPress={onClose} />
            <Text style={styles.close} accessibilityRole="button" onPress={onEdit}>
              {ACTIONS.edit.label}
            </Text>
          </Head>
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
      </Column>
    );
  }
  // Termin aus einem verbundenen Kalender (Blatt G unten): nur ansehen, geändert wird er dort, wo er herkommt
  if (entry.event)
    return (
      <Column width={ENTRY_ASIDE_WIDTH}>
        <ScrollView contentContainerStyle={content}>
          <Head bar={bar} lead={lead}>
            <CloseLink onPress={onClose} />
          </Head>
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
      </Column>
    );
  return (
    <Column width={ENTRY_ASIDE_WIDTH}>
      <ReminderForm
        withTravel
        suggestTime={suggestForForm}
        key={`${entry.group ? 'g' : 'r'}:${entry.id}`}
        editId={entry.group ? undefined : entry.id}
        groupEditId={entry.group ? entry.id : undefined}
        autoFocus={false}
        onSaved={onSaved}
        shell={({ fields, save, entryKind }) => (
          <ScrollView contentContainerStyle={content} keyboardShouldPersistTaps="handled">
            <Head bar={bar} lead={lead}>
              <CloseLink onPress={onClose} />
            </Head>
            <Text style={styles.title} accessibilityRole="header">
              {entry.group ? 'Eintrag bearbeiten' : (entryKind ? EDIT_TITLE[entryKind] : '')}
            </Text>
            {fields}
            <View style={styles.save}>{save}</View>
          </ScrollView>
        )}
      />
    </Column>
  );
}

/** Kopf der Zelle: erste Zeile auf der Mittellinie der Kopfzeile links, darunter Luft bis zur Titelzeile links */
/**
 * „Schließen“ der Zelle: das x wie an der Seitenleiste und das Wort daneben (Maria Arkadieff, 2026-12-30, Pin auf
 * „Close“: „Beides, x und Close“)
 */
function CloseLink({ onPress }: { onPress?: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={space[8]} style={styles.closeLink}>
      <Icon name="close" size={CLOSE_ICON} color={color.text.primary} />
      <Text style={styles.close}>Schließen</Text>
    </Pressable>
  );
}

/** So groß wie die Schrift von „Schließen“, damit beide eine Zeile bilden */
const CLOSE_ICON = 16;

function Head({ bar, lead, children }: { bar: object | null; lead: object | null; children: ReactNode }) {
  return (
    <View style={lead}>
      <View style={[styles.head, bar]}>{children}</View>
    </View>
  );
}

function FillColumn({ children }: { width: number; children: ReactNode }) {
  return <View style={styles.fill}>{children}</View>;
}

/** Habit in der Zelle: wie die Seite `/habit`, oben „Schließen“ und „Bearbeiten“, unten „Heute geschafft“ */
function HabitAside({ id, Column, content, bar, lead, onClose, onEdit, onChanged }: { id: string; Column: (p: { width: number; children: ReactNode }) => ReactNode; content: (object | undefined)[]; bar: object | null; lead: object | null; onClose: () => void; onEdit?: () => void; onChanged?: () => void }) {
  const habit = useHabitDetail(id);
  const r = habit.r;
  return (
    <Column width={ENTRY_ASIDE_WIDTH}>
      <ScrollView contentContainerStyle={content}>
        <Head bar={bar} lead={lead}>
          <CloseLink onPress={onClose} />
          {r ? (
            <Text style={styles.close} accessibilityRole="button" onPress={onEdit}>
              {ACTIONS.edit.label}
            </Text>
          ) : null}
        </Head>
        {r ? (
          <View>
            <Text noTranslate style={styles.title} accessibilityRole="header">
              {capitalize(r.want)}
            </Text>
            {habit.subtitle ? (
              <Text noTranslate style={styles.when}>
                {habit.subtitle}
              </Text>
            ) : null}
          </View>
        ) : null}
        {habit.body}
        {r ? (
          <View style={styles.save}>
            <Button label={r.doneToday ? ACTIONS.undo.label : ACTIONS.done.label} onPress={() => habit.tick(onChanged)} disabled={habit.busy} />
          </View>
        ) : null}
      </ScrollView>
    </Column>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    closeLink: { flexDirection: 'row', alignItems: 'center', gap: space[4] },
    close: { ...text.small, fontFamily: font.medium, color: color.text.primary, paddingVertical: space[12] },
    title: { ...text.headline, color: color.text.primary },
    save: { flexDirection: 'row', justifyContent: 'flex-end' },
    fill: { flex: 1 },
    // Erste Zeile auf der Mittellinie der Kopfleiste links daneben (Raster, Maria 2026-12-29)
    head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    answer: { flexDirection: 'row', gap: space[8] },
    when: { ...text.small, color: color.text.secondary, marginTop: space[4] },
  }),
);
