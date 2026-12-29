import { ScrollView, StyleSheet, View } from 'react-native';

import { ReminderForm } from '@kiezcoins/routine/ReminderForm';
import { Text } from '@kiezcoins/ui/components/T';
import { DESKTOP_MENU_WIDTH } from '@kiezcoins/ui/theme/layout';
import { color, font, space, text, themed } from '@kiezcoins/ui/theme/tokens';

/** Was rechts offen ist: eigener Eintrag (`id`) oder Eintrag eines gemeinsamen Kalenders (`group`) */
export type OpenEntry = { id: string; group: boolean };

/**
 * Desktop (Blatt G unten, „Tag mit geöffnetem Termin“): Ein Eintrag öffnet sich in einer Spalte rechts neben dem
 * Kalender, oben „Schließen“, darunter dasselbe Formular wie am Handy (`@kiezcoins/routine`). Der Kalender bleibt
 * daneben stehen; Speichern schließt die Spalte und lädt neu.
 */
export function EntryAside({ entry, onClose, onSaved }: { entry: OpenEntry; onClose: () => void; onSaved: () => void }) {
  return (
    <View style={styles.aside}>
      <ReminderForm
        withTravel
        key={`${entry.group ? 'g' : 'r'}:${entry.id}`}
        editId={entry.group ? undefined : entry.id}
        groupEditId={entry.group ? entry.id : undefined}
        autoFocus={false}
        onSaved={onSaved}
        shell={({ fields, save }) => (
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <Text style={styles.close} accessibilityRole="button" onPress={onClose}>
              Schließen
            </Text>
            <Text style={styles.title} accessibilityRole="header">
              {entry.group ? 'Eintrag bearbeiten' : 'Termin bearbeiten'}
            </Text>
            {fields}
            <View style={styles.save}>{save}</View>
          </ScrollView>
        )}
      />
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    aside: { width: DESKTOP_MENU_WIDTH, borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: color.line.hairline },
    content: { paddingHorizontal: space[24], paddingTop: space[24], paddingBottom: space[48], gap: space[16] },
    close: { ...text.small, fontFamily: font.medium, color: color.text.primary, alignSelf: 'flex-start', paddingVertical: space[12] },
    title: { ...text.headline, color: color.text.primary },
    save: { flexDirection: 'row', justifyContent: 'flex-end' },
  }),
);
