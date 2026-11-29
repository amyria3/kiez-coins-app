import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { isKlartext } from '../theme/look';
import { useColumnGap } from '../theme/layout';
import { color, page, size, space, text } from '../theme/tokens';
import { isRtl, t } from '../data/texts';
import { Icon } from './icons/Icon';
import { HandFrame } from './HandFrame';
import { Text } from './T';

/**
 * Fortschritts-Karte (Muster im Designsystem, 2026-11-29, Anlass: „Das gibt es zu gewinnen“, Daria: „mehr Space der
 * einzelnen Karten und generell Layout überdenken“). Eine Karte beantwortet drei Fragen in Lesereihenfolge: Was ist
 * es (Bild und Name), was ist zu tun (Regel), wie weit bin ich (Balken mit Zählung). Deshalb:
 * - Eine Spalte, jede Karte über die ganze Breite. Zu zweit war jede Karte am Desktop knapp 300 px schmal, Regeln
 *   brachen um und schoben die Nachbarkarte aus der Linie.
 * - Bild links, Text rechts daneben: Name, Regel und Balken teilen sich eine linke Kante.
 * - Die Zählung steht am Ende des Balkens, zu dem sie gehört, nicht oben rechts in der Ecke. Alle Zählungen einer
 *   Liste sind gleich breit (`ProgressCardList`), so enden alle Balken an derselben Linie.
 * - Jede Karte hat eine eigene Fläche: in Klartext den gezeichneten Rahmen wie die Karten der Routine.
 * - Rechts der Pfeil wie bei den Zeilen in „Dein Konto“: Ein Tipp öffnet das Detail. Ohne ihn sah die Karte nicht
 *   antippbar aus.
 */

/** Gemeinsame Breite der Zählung in einer Liste, damit alle Balken an derselben Linie enden */
const CountWidth = createContext<{ width: number; report: (key: string, width: number) => void } | null>(null);

/** Stapel aus Fortschritts-Karten mit Abstand `item` */
export function ProgressCardList({ children }: { children: ReactNode }) {
  const g = useColumnGap();
  const [widths, setWidths] = useState<Record<string, number>>({});
  const report = useCallback((key: string, width: number) => {
    setWidths((w) => (w[key] === width ? w : { ...w, [key]: width }));
  }, []);
  // onLayout rundet: 1 pt Zugabe, damit die breiteste Zählung nicht umbricht
  const value = useMemo(() => {
    const max = Math.max(0, ...Object.values(widths));
    return { width: max ? Math.ceil(max) + 1 : 0, report };
  }, [widths, report]);
  return (
    <CountWidth.Provider value={value}>
      <View style={{ gap: g.item }}>{children}</View>
    </CountWidth.Provider>
  );
}

/** Balken mit Zählung „9 von 15“ an seinem Ende */
export function ProgressBar({ have, need, id = 'bar' }: { have: number; need: number; id?: string }) {
  const shared = useContext(CountWidth);
  const share = need > 0 ? Math.min(1, Math.max(0, have / need)) : 0;
  return (
    <View style={styles.progress}>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${Math.round(share * 100)}%` }]} />
      </View>
      {/* Die Zählung misst ihre eigene Breite (rechtsbündig, nicht gestreckt), der Platz um sie herum ist so breit wie
          die breiteste der Liste */}
      <View style={shared?.width ? { width: shared.width } : null}>
        <Text
          noTranslate
          style={styles.count}
          onLayout={shared ? (e) => shared.report(id, e.nativeEvent.layout.width) : undefined}
        >
          {t('{have} von {need}', { have, need })}
        </Text>
      </View>
    </View>
  );
}

export function ProgressCard({
  image,
  title,
  rule,
  steps,
  seed = 0,
  onPress,
  id,
}: {
  /** Bild links, z. B. das Abzeichen in 56 pt */
  image: ReactNode;
  title: string;
  rule: string;
  steps: { have: number; need: number } | null;
  /** Fassung des gezeichneten Rahmens, damit nebeneinander keine zwei gleich sind */
  seed?: number;
  onPress?: () => void;
  id: string;
}) {
  const g = useColumnGap();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.card, { padding: g.inset, gap: g.item }, pressed && styles.pressed]}
    >
      {isKlartext ? <HandFrame fill={color.bg.surface} line={color.text.primary} seed={seed} /> : null}
      <View style={styles.image}>{image}</View>
      <View style={[styles.body, { gap: g.item }]}>
        <View style={styles.texts}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.rule}>{rule}</Text>
        </View>
        {steps ? <ProgressBar have={steps.have} need={steps.need} id={id} /> : null}
      </View>
      {/* In einer View: Im Web malt der Browser den absolut gesetzten Rahmen sonst über das nackte SVG */}
      {onPress ? (
        <View>
          <Icon name="chevron-right" size={size.icon} color={color.text.primary} flip={isRtl()} />
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Klartext: ohne Fläche und Radius, der Rahmen ist gezeichnet. Andere Looks: Kachel wie bisher.
  // Pfeil mittig in der Höhe wie in den Zeilen im Konto, Bild und Text oben
  card: isKlartext
    ? { flexDirection: 'row', alignItems: 'center' }
    : { flexDirection: 'row', alignItems: 'center', borderRadius: page.tileRadius, backgroundColor: color.bg.surface },
  pressed: { opacity: 0.8 },
  image: { alignSelf: 'flex-start' },
  body: { flex: 1, minWidth: 0, alignSelf: 'flex-start' },
  // Name und Regel sind ein Element: Abstand `tight`, die Zeilenhöhe des Lesetexts gibt die übrige Luft
  texts: { gap: space[4] },
  title: { ...text.cardTitle, color: color.text.primary },
  rule: { ...text.reading, color: color.text.secondary },
  progress: { flexDirection: 'row', alignItems: 'center', gap: space[12] },
  track: { flex: 1, height: 8, borderRadius: 4, backgroundColor: color.progress.track, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4, backgroundColor: color.progress.fill },
  count: { ...text.label, color: color.text.primary, alignSelf: 'flex-end', fontVariant: ['tabular-nums'] },
});
