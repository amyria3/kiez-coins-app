import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { t } from '@kiezcoins/sprache/texts';
import { Icon } from '@kiezcoins/ui/components/icons/Icon';
import { Pill } from '@kiezcoins/ui/components/Pill';
import { Text } from '@kiezcoins/ui/components/T';
import { color, radius, space, text, themed } from '@kiezcoins/ui/theme/tokens';

/**
 * Mehrere auswählen, gleich in Tag, Stapel und Habits (Maria Arkadieff, 2026-12-30: „Die Breite bestimmt nur das Layout.
 * Die Funktionen sind überall gleich, und Maus oder Finger entscheidet, wie man sie erreicht“ – „ja natürlich“).
 * Ein Eintrag der Auswahl: `key` ist die Zeile, `id` die Erinnerung (ein Termin über mehrere Zeilen ist eine).
 */
export type PickItem = { key: string; id: string; source?: string };

/** Was mit einer ausgewählten Zeile geschah, solange „Rückgängig“ an ihrer Stelle steht */
export type LeftHow = 'deleted' | 'moved' | 'paused';

export type Selection = {
  keys: ReadonlySet<string>;
  /** Eigene Aufgaben und Habits, keine Termine (die sagt man ab) und nichts Fremdes */
  can: (item: PickItem) => boolean;
  pick: (item: PickItem, how: 'toggle' | 'range') => void;
  left: ReadonlyMap<string, LeftHow>;
  restore: (item: PickItem) => void;
};

/** Innenabstand jeder Zeile links und rechts, in jedem Zustand gleich: Flächen (offen, ausgewählt) füllen genau die Zeile */
export const ROW_INSET = space[8];

/** Spalte des Kästchens vorn an jeder Zeile: Kästchen 24 breit und 8 Luft bis zum Rest der Zeile */
export const PICK_COL = space[24] + space[8];

/** Mit ⌘, Strg oder ⇧ oder während schon etwas gewählt ist, wählt ein Klick auf die Zeile, statt sie zu öffnen */
export function pickClick(e: unknown, picking: boolean, pick: ((how: 'toggle' | 'range') => void) | undefined): boolean {
  if (!pick) return false;
  const k = ((e as { nativeEvent?: unknown })?.nativeEvent ?? {}) as { metaKey?: boolean; ctrlKey?: boolean; shiftKey?: boolean };
  if (!(k.metaKey || k.ctrlKey || k.shiftKey || picking)) return false;
  pick(k.shiftKey ? 'range' : 'toggle');
  return true;
}

/**
 * Das Kästchen in der Spalte vorn (Maria Arkadieff, 2026-12-30: „Checkbox beim Drüberfahren passt“, „Die Checkbox ist
 * außerhalb des Grids“ → eigene Spalte vorn). Erscheint beim Darüberfahren und mit Tastatur-Fokus, steht, solange etwas
 * gewählt ist. Steht als erstes Element in der Zeile (Flex), so breit wie die Spalte; Zeilen ohne Kästchen halten die
 * Spalte mit `PickSpace` frei (Maria Arkadieff, 2026-12-30: „jedes Item … ist entweder flex oder grid oder beides ineinander“).
 */
export function PickBox({ shown, selected, name, pick, onHover }: { shown: boolean; selected: boolean; name: string; pick: (how: 'toggle' | 'range') => void; onHover: (on: boolean) => void }) {
  const [focus, setFocus] = useState(false);
  return (
    <Pressable
      onPress={(e) => pick(((e?.nativeEvent ?? {}) as { shiftKey?: boolean }).shiftKey ? 'range' : 'toggle')}
      onHoverIn={() => onHover(true)}
      onHoverOut={() => onHover(false)}
      onFocus={() => setFocus(true)}
      onBlur={() => setFocus(false)}
      hitSlop={6}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={t('{name} auswählen', { name })}
      style={[styles.pick, !shown && !focus && styles.hidden]}
    >
      <View style={[styles.box, selected && styles.boxOn]}>{selected ? <Icon name="check" color={color.text.primary} size={12} /> : null}</View>
    </Pressable>
  );
}

/** Die Spalte des Kästchens in einer Zeile, die selbst keins hat (Termine, Fremdes) */
export function PickSpace() {
  return <View style={styles.space} />;
}

/**
 * Fokus der Zeile im Browser: nur bei Tastatur, als runder Rahmen genau um die Fläche der Zeile (Maria Arkadieff,
 * 2026-12-30, Bild der Zeile mit doppelten Linien). Die allgemeine Fokus-Linie aus index.html läge 2 außerhalb und doppelt
 * auf den Trennlinien, deshalb schaltet die Zeile sie für sich ab (Inline-Stil, die Regel in index.html gewinnt sonst).
 */
export function useKeyFocus() {
  const [on, setOn] = useState(false);
  if (Platform.OS !== 'web') return { ring: null, onFocus: undefined, onBlur: undefined };
  return {
    ring: on ? styles.focusRing : null,
    onFocus: (e: unknown) => {
      const el = (e as { target: HTMLElement }).target;
      el.style.outline = 'none';
      setOn(!!el.matches?.(':focus-visible'));
    },
    onBlur: () => setOn(false),
  };
}

/** An der Stelle einer Zeile, die aus der Auswahl heraus gelöscht, verschoben oder pausiert wurde, mit „Rückgängig“ */
export function LeftLine({ how, name, line, indent, onUndo }: { how: LeftHow; name: string; line: boolean; indent: boolean; onUndo: () => void }) {
  const label = how === 'deleted' ? t('„{name}“ gelöscht', { name }) : how === 'paused' ? t('„{name}“ Pausentag', { name }) : t('„{name}“ auf morgen', { name });
  return (
    <View style={[styles.left, line && styles.leftLine]}>
      {indent ? <PickSpace /> : null}
      <View style={styles.sign} />
      {/* Durchgestrichen wie Abgesagtes im Tag; Vorleseprogramme hören „… gelöscht“ */}
      <View style={styles.leftBody} accessible accessibilityLiveRegion="polite" accessibilityLabel={label}>
        <Text noTranslate numberOfLines={1} style={[styles.leftTitle, how === 'deleted' && styles.struck]}>
          {name}
        </Text>
        {how === 'moved' ? <Text style={styles.leftSub}>Auf morgen</Text> : how === 'paused' ? <Text style={styles.leftSub}>Pausentag</Text> : null}
      </View>
      <View style={styles.trail}>
        <Pill label="Rückgängig" small onPress={onUndo} />
      </View>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    // Höhe einer Zeile Titel: das Kästchen steht mittig zur ersten Zeile des Titels
    pick: { width: PICK_COL, height: text.bodyLarge.lineHeight, alignItems: 'flex-start', justifyContent: 'center' },
    space: { width: PICK_COL },
    hidden: { opacity: 0 },
    box: { width: 16, height: 16, borderRadius: 4, borderWidth: 1.5, borderColor: color.text.secondary, alignItems: 'center', justifyContent: 'center' },
    boxOn: { backgroundColor: color.selection.fill, borderColor: color.text.primary },
    // Wie die Zeilen in Stapel und Habits: Zeichen 18 breit, Titel 12 dahinter
    left: { flexDirection: 'row', alignItems: 'center', paddingVertical: space[12], paddingHorizontal: ROW_INSET },
    leftLine: { borderTopWidth: 1, borderTopColor: color.line.hairline },
    sign: { width: 18 },
    leftBody: { flex: 1, minWidth: 0, marginLeft: space[12], gap: space[4] },
    leftTitle: { ...text.bodyLarge, color: color.text.secondary },
    leftSub: { ...text.small, color: color.text.secondary },
    struck: { textDecorationLine: 'line-through' },
    // Die Pille ist etwas höher als die Zeile Text: ragt in den Rand, damit die Zeile so hoch bleibt wie vorher
    trail: { marginLeft: space[12], marginVertical: -space[4] },
    focusRing: { borderRadius: radius.sm, borderWidth: 2, borderColor: color.text.primary },
  }),
);
