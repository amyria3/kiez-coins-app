import { type ReactElement } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { type Stack } from '@kiezcoins/daten/data/stacks';
import type { ShelfStack } from '@kiezcoins/daten/data/stackView';
import type { Reminder } from '@kiezcoins/daten/data/reminders';
import { t } from '@kiezcoins/sprache/texts';
import { themed, color, space } from '@kiezcoins/ui/theme/tokens';
import { useColumnGap } from '@kiezcoins/ui/theme/layout';
import { QuestionHint } from '@kiezcoins/ui/components/Content';
import { Icon } from '@kiezcoins/ui/components/icons/Icon';
import { ManageButton, resolveActions } from '@kiezcoins/ui/components/ActionMenu';
import { STACK_MENU } from '@kiezcoins/ui/lib/actions';
import { Text } from '@kiezcoins/ui/components/T';
import { HandButton } from './cards';
import { DayStack } from './stack';
import { stackStyles, styles as routineStyles } from './styles';

/**
 * Stapel (Daria, 2026-11-30: „Ich möchte Erinnerungen an mich, To-dos mit Fälligkeit oder ohne, einmalige Aufgaben in
 * Stapeln ablegen“). Hier stehen die Bausteine dafür:
 * - `StackShelf`: „Deine Stapel“ unter dem Tag. Jeder Stapel sieht aus wie ein Stapel bei „Nach Typ sortieren“:
 *   Punkt, Name, Anzahl, darunter derselbe Kartenstapel (`DayStack`). Eine zweite Darstellung gibt es nicht.
 * - `StackChoice` (packages/routine/StackChoice.tsx): Auswahl in Formular und Dialog.
 * - `StackDialogHost`: „Auf einen Stapel legen“ aus dem Kartenmenü und der Name beim Anlegen und Umbenennen.
 */

/** Was der Kartenstapel zeigen soll und was die Knöpfe tun */
export type StackActions = {
  /** Karte einer Erinnerung, ohne Namen des Stapels in der Kopfzeile */
  cardOf: (r: Reminder) => ReactElement;
  onNew: () => void;
  onAdd: (s: Stack) => void;
  onRename: (s: Stack) => void;
  onDelete: (s: Stack) => void;
};

/**
 * „Deine Stapel“ unter dem Tag. Überschrift mit „Neuer Stapel“ rechts. Ohne Stapel erklärt eine Frage, wofür sie sind.
 * Jeder Stapel: Kopf wie bei „Nach Typ“ mit „+ Aufgabe“ und „•••“ (Aufgabe hinzufügen, Umbenennen, Löschen), darunter seine Karten.
 */
export function StackShelf({ shelf, actions }: { shelf: ShelfStack[]; actions: StackActions }) {
  const g = useColumnGap();
  return (
    <View style={[styles.shelf, { gap: g.item }]}>
      <View style={styles.head}>
        <Text style={[routineStyles.groupTitle, styles.flex]} accessibilityRole="header">
          Deine Stapel
        </Text>
        <HandButton label="Neuen Stapel anlegen" icon="plus" tone={color.text.primary} onPress={actions.onNew} />
      </View>
      {shelf.length ? (
        shelf.map(({ stack, cards }) => {
          // Kopf: Name mit Anzahl in Klammern, „+ Aufgabe“ und „Auffächern“ als kleine Formen, rechts „•••“
          // (Daria, 2026-11-30: „Hier kleiner Button ‚+ Task‘“, „Form / stroke um + Task“, „App (7) Fan out Button“)
          const head = (toggle: (() => void) | undefined, open: boolean) => (
            <View style={stackStyles.groupHead}>
              <View style={[stackStyles.groupDot, { backgroundColor: color.routine.stack }]} />
              {/* Lange Namen kürzen, die Anzahl bleibt stehen */}
              {/* Ein Tipp auf Name und Anzahl fächert ebenfalls auf (Daria, 2026-11-30) */}
              <Pressable
                onPress={toggle}
                disabled={!toggle}
                accessibilityRole={toggle ? 'button' : undefined}
                accessibilityState={toggle ? { expanded: !!open } : undefined}
                accessibilityHint={toggle ? t(open ? 'Zusammenschieben' : 'Auffächern') : undefined}
                hitSlop={8}
                style={({ pressed }) => [styles.title, pressed && stackStyles.pressed]}
              >
                <Text noTranslate style={[stackStyles.groupName, styles.name]} numberOfLines={1}>
                  {stack.name}
                </Text>
                <Text noTranslate style={stackStyles.count}>{`(${cards.length})`}</Text>
                {/* Pfeil statt eigenem Knopf (Daria, 2026-12-01: „Button fan out konkurriert hier mit Task, das sollte
                    wohl der Pfeil sein neben dem Namen des Stapels und der Zahl“) */}
                {toggle ? (
                  <View style={[styles.chevron, { transform: [{ rotate: open ? '-90deg' : '90deg' }] }]}>
                    <Icon name="chevron-right" size={16} color={color.icon.trail ?? color.text.secondary} />
                  </View>
                ) : null}
              </Pressable>
              <View style={styles.tools}>
                <HandButton small label="Aufgabe" icon="plus" tone={color.text.primary} accessibilityLabel="Aufgabe hinzufügen" onPress={() => actions.onAdd(stack)} />
              </View>
              <View style={styles.flex} />
              <ManageButton
                dots={color.text.primary}
                label="Mehr zu diesem Stapel"
                items={resolveActions(STACK_MENU, {
                  addTask: () => actions.onAdd(stack),
                  rename: () => actions.onRename(stack),
                  delete: () => actions.onDelete(stack),
                })}
              />
            </View>
          );
          return (
            <View key={stack.id} style={[stackStyles.group, styles.group]}>
              {cards.length ? (
                <DayStack key={stack.id} cards={cards.map(actions.cardOf)} head={head} />
              ) : (
                <>
                  {head(undefined, false)}
                  {/* Hinzufügen steht im Kopf, hier nur der Hinweis */}
                  <Text style={routineStyles.dayBar}>{t('Noch nichts auf diesem Stapel.')}</Text>
                </>
              )}
            </View>
          );
        })
      ) : (
        <QuestionHint
          question="Wofür sind Stapel?"
          answer="Für To-dos, die zusammengehören, zum Beispiel alles für einen Umzug. Mit Frist oder ohne. Eine Aufgabe mit Frist liegt an ihrem Tag zusätzlich im Tagesstapel."
        />
      )}
    </View>
  );
}

// Fragen nach Stapel und Name: gemeinsam mit dem Kalender in packages/routine (2026-12-29)
export { askStack, askStackName, StackDialogHost } from '@kiezcoins/routine/StackDialog';

const styles = themed(() => StyleSheet.create({
  shelf: {},
  // Maria, 2026-12-21: „Kleine Elemente in Zeilen deutlich weniger gedrängt“, dann Pin „Hier auch ein wenig mehr Space“: 16 Luft unter „Deine Stapel“ zusätzlich zur Lücke der Spalte
  head: { flexDirection: 'row', alignItems: 'center', gap: space[16], marginBottom: space[16] },
  flex: { flex: 1 },
  // Lange Namen kürzen, Anzahl, Knöpfe und „•••“ bleiben stehen
  // Name, Anzahl und Pfeil: 6 statt 4 dazwischen (Maria, 2026-12-21, „weniger gedrängt“)
  title: { flexDirection: 'row', alignItems: 'center', gap: space[6], flexShrink: 1, minWidth: 64 },
  chevron: { marginLeft: space[4] },
  // Mehr Luft zwischen den Stapeln (Daria, 2026-12-01: „Mehr Space“)
  group: { marginBottom: space[24] },
  name: { flexShrink: 1 },
  // Kleine Formen im Kopf, mit etwas Abstand zum Namen
  // Vor „+ Aufgabe“ 24 statt 12 (Maria, 2026-12-21, „weniger gedrängt“): Der Knopf klebte am Pfeil
  tools: { flexDirection: 'row', alignItems: 'center', gap: space[8], marginLeft: space[12], flexShrink: 0 },
}));
