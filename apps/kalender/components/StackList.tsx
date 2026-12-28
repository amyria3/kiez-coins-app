import { Pressable, StyleSheet, View } from 'react-native';

import { capitalize, isOverdue } from '@kiezcoins/daten/data/reminderDates';
import type { Reminder } from '@kiezcoins/daten/data/reminders';
import { whenText } from '@kiezcoins/daten/data/reminderText';
import type { ShelfStack } from '@kiezcoins/daten/data/stackView';
import { restingOf } from '@kiezcoins/daten/data/urgency';
import { t } from '@kiezcoins/sprache/texts';
import { Text } from '@kiezcoins/ui/components/T';
import { color, space, text, themed } from '@kiezcoins/ui/theme/tokens';
import { Sign } from './DayList';

/**
 * Stapel (Blatt F, Maria 2026-12-28: „Stapel bleibt als eigene Ansicht“, Aufgaben nach Themen): je Stapel Name und
 * „3 offen“, darunter die Aufgaben in der Reihenfolge von KiezCoins (`stackShelf`). Erledigtes steht grau am Ende.
 */
export function StackList({ shelf, now, onOpen }: { shelf: ShelfStack[]; now: Date; onOpen: (r: Reminder) => void }) {
  if (!shelf.length) return <Text style={styles.empty}>Noch kein Stapel. Beim Anlegen einer Aufgabe kannst Du einen anfangen.</Text>;
  return (
    <View style={styles.all}>
      {shelf.map(({ stack, cards, open }) => (
        <View key={stack.id}>
          <View style={styles.head}>
            <Text noTranslate style={styles.name}>
              {stack.name}
            </Text>
            <Text style={styles.count}>{t('{n} offen', { n: open })}</Text>
          </View>
          <View style={styles.rows}>
            {cards.map((r, i) => (
              <Row key={r.id} r={r} now={now} line={i > 0} onOpen={onOpen} />
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

function Row({ r, now, line, onOpen }: { r: Reminder; now: Date; line: boolean; onOpen: (r: Reminder) => void }) {
  const quiet = restingOf(r);
  const sub = quiet ? t('Erledigt') : isOverdue(r, now) ? `${t('Überfällig')} · ${whenText(r, now)}` : r.onDate ? whenText(r, now) : null;
  return (
    <Pressable onPress={() => onOpen(r)} accessibilityRole="button" style={({ pressed }) => [styles.row, line && styles.rowLine, pressed && styles.pressed]}>
      <View style={styles.signCol}>
        <Sign sign={r.atTime && !r.untilTime ? 'termin' : 'aufgabe'} quiet={quiet} />
      </View>
      <View style={styles.body}>
        <Text noTranslate style={[styles.title, quiet && styles.quiet]}>
          {capitalize(r.want)}
        </Text>
        {sub ? (
          <Text noTranslate style={styles.sub}>
            {sub}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    all: { gap: space[32] },
    head: { flexDirection: 'row', alignItems: 'baseline', gap: space[8], paddingBottom: space[12] },
    name: { ...text.cardTitle, color: color.text.primary },
    count: { ...text.body, color: color.text.secondary },
    rows: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.line.hairline, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: color.line.hairline },
    row: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: space[12] },
    rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.line.hairline },
    pressed: { opacity: 0.6 },
    signCol: { width: 18, height: text.bodyLarge.lineHeight, alignItems: 'center', justifyContent: 'center' },
    body: { flex: 1, minWidth: 0, marginLeft: space[12], gap: space[4] },
    title: { ...text.bodyLarge, color: color.text.primary },
    quiet: { color: color.text.secondary },
    sub: { ...text.small, color: color.text.secondary },
    empty: { ...text.body, color: color.text.secondary, paddingVertical: space[16] },
  }),
);
