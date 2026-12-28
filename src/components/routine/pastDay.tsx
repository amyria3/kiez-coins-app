import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { PastEntry, PastState } from '@kiezcoins/daten/data/pastDay';
import { capitalize } from '@kiezcoins/daten/data/reminders';
import { t } from '@kiezcoins/sprache/texts';
import { themed, color, space, stroke, text } from '@kiezcoins/ui/theme/tokens';
import { Text } from '@kiezcoins/ui/components/T';

/** Wörter wie im Kalender (Daria, 2026-11-13 und 2026-11-27) */
const wordOf = (state: PastState) =>
  ({
    done: t('geschafft'),
    missed: t('ausgefallen'),
    open: t('offen'),
    passed: t('ausgelassen'),
    skipped: t('ausgesetzt'),
    notAttended: t('nicht geklappt'),
    givenUp: t('aufgegeben'),
    cancelled: t('abgebrochen'),
    calledOff: t('abgesagt'),
  })[state];
/** Beendet: steht durchgestrichen, wie eine Zeile, die man auf dem Zettel streicht */
const ENDED: PastState[] = ['givenUp', 'cancelled', 'calledOff'];
/** Zurückgenommen: nicht geschafft, aber auch nichts, was fehlt */
const QUIET: PastState[] = ['passed', 'skipped', 'notAttended', ...ENDED];

/**
 * Vergangener Tag (Daria, 2026-11-29: „Wieso sehe ich vergangene Tage nicht?“): Statt eines leeren Stapels steht da,
 * was an dem Tag anstand und was daraus wurde. Nur lesen, nichts mehr abhaken: Karten mit Knöpfen hießen „das geht
 * noch“. Klartext wie der Monat am Desktop: Zeilen mit feiner Linie darüber, Uhrzeit in Mono vorn, der Zustand rechts.
 * Geschafft und ausgefallen in Tinte, damit beides lesbar bleibt (wie die Tageskreise); ausgesetzt, ausgelassen und
 * beendet zurückgenommen, beendet zusätzlich gestrichen.
 */
export function PastDay({ entries }: { entries: PastEntry[] }) {
  // Uhrzeiten in einer Spalte: so breit wie die breiteste („bis 18:00“), damit die Titel auf einer Linie stehen
  const [timeWidth, setTimeWidth] = useState(0);
  const timed = entries.some((e) => e.time);
  if (!entries.length) return <Text style={styles.empty}>{t('An diesem Tag stand nichts an.')}</Text>;
  return (
    <View accessibilityRole="list">
      {entries.map((e) => {
        const quiet = QUIET.includes(e.state);
        const word = wordOf(e.state);
        const time = e.time ? (e.until ? t('bis {time}', { time: e.time }) : e.time) : '';
        return (
          <View
            key={e.id}
            style={styles.row}
            accessible
            accessibilityLabel={[time, capitalize(e.want), e.doneAt ? t('geschafft um {time}', { time: e.doneAt }) : word].filter(Boolean).join(', ')}
          >
            {timed ? (
              <View style={{ minWidth: timeWidth }}>
                <Text
                  noTranslate
                  style={styles.time}
                  onLayout={(l) => {
                    const w = Math.ceil(l.nativeEvent.layout.width);
                    if (w > timeWidth) setTimeWidth(w);
                  }}
                >
                  {time}
                </Text>
              </View>
            ) : null}
            <Text noTranslate style={[styles.want, quiet && styles.quiet, ENDED.includes(e.state) && styles.ended]}>
              {capitalize(e.want)}
            </Text>
            <Text noTranslate style={[styles.state, !quiet && styles.stateInk]}>
              {e.times && e.times > 1 ? `${word} ${e.times}×` : word}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  empty: { ...text.bodySm, marginTop: space[4], color: color.text.secondary },
  row: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: space[12],
    paddingVertical: space[12],
    borderTopWidth: stroke.thin,
    borderTopColor: color.line.hairline,
  },
  // Uhrzeit oben an der Zeile, auch wenn der Text daneben umbricht (flex-row, Uhrzeit fixed, Text fill)
  time: { ...text.meta, color: color.text.secondary, fontVariant: ['tabular-nums'], alignSelf: 'flex-start' },
  want: { ...text.body, color: color.text.primary, flex: 1 },
  quiet: { color: color.text.secondary },
  ended: { textDecorationLine: 'line-through' },
  state: { ...text.meta, color: color.text.secondary },
  stateInk: { color: color.text.primary },
}));
