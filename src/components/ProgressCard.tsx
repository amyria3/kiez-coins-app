import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { t } from '@kiezcoins/sprache/texts';
import { useColumnGap } from '@kiezcoins/ui/theme/layout';
import { appLook } from '@kiezcoins/ui/theme/look';
import { themed, color, page, space, text, withAlpha } from '@kiezcoins/ui/theme/tokens';
import { HandFrame } from '@kiezcoins/ui/components/HandFrame';
import { Text } from '@kiezcoins/ui/components/T';

/**
 * Fortschritts-Karte (Muster im Designsystem, 2026-11-29, Anlass: „Das gibt es zu gewinnen“, Daria: „mehr Space der
 * einzelnen Karten und generell Layout überdenken“). Eine Karte beantwortet drei Fragen in Lesereihenfolge: Was ist
 * es (Bild und Name), was ist zu tun (Regel), wie weit bin ich (Balken mit Zählung). Deshalb:
 * - Eine Spalte, jede Karte über die ganze Breite. Zu zweit war jede Karte am Desktop knapp 300 px schmal, Regeln
 *   brachen um und schoben die Nachbarkarte aus der Linie.
 * - Bild links, Text rechts daneben: Name, Regel und Balken teilen sich eine linke Kante.
 * - Die Zählung steht am Ende des Balkens, zu dem sie gehört, nicht oben rechts in der Ecke. Alle Zählungen einer
 *   Liste sind gleich breit (`ProgressCardList`), so enden alle Balken an derselben Linie.
 * - Jede Karte hat ein eigenes Feld: in Klartext ein gezeichneter Rahmen, gestrichelt, denn was sie zeigt, ist noch
 *   offen (Daria, 2026-11-29: „Gestrichelte Linie passt“), ohne graue Fläche („Keine grauen Objekte“). In den
 *   anderen Looks die Kachel in `bg.surface`.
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
export function ProgressBar({ have, need, id = 'bar', ink }: { have: number; need: number; id?: string; /** Auf farbiger Fläche: Balken, Spur und Zählung in dieser Tinte */ ink?: string }) {
  const shared = useContext(CountWidth);
  const share = need > 0 ? Math.min(1, Math.max(0, have / need)) : 0;
  return (
    <View style={styles.progress}>
      <View style={[styles.track, ink ? { backgroundColor: withAlpha(ink, 0.2) } : null]}>
        <View style={[styles.fill, ink ? { backgroundColor: ink } : null, { width: `${Math.round(share * 100)}%` }]} />
      </View>
      {/* Die Zählung misst ihre eigene Breite (rechtsbündig, nicht gestreckt), der Platz um sie herum ist so breit wie
          die breiteste der Liste */}
      <View style={shared?.width ? { width: shared.width } : null}>
        <Text
          noTranslate
          style={[styles.count, ink ? { color: ink } : null]}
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
  onPress,
  id,
  seed = 0,
}: {
  /** Bild links, z. B. das Abzeichen in 56 pt */
  image: ReactNode;
  title: string;
  rule: string;
  steps: { have: number; need: number } | null;
  onPress?: () => void;
  id: string;
  /** Fassung des gezeichneten Rahmens, damit nebeneinander keine zwei gleich sind */
  seed?: number;
}) {
  const g = useColumnGap();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.card, { padding: g.inset, gap: g.item }, pressed && styles.pressed]}
    >
      {appLook.isKlartext ? <HandFrame fill={color.bg.screen} line={color.text.primary} seed={seed} dashed /> : null}
      {image}
      <View style={[styles.body, { gap: g.item }]}>
        <View style={styles.texts}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.rule}>{rule}</Text>
        </View>
        {steps ? <ProgressBar have={steps.have} need={steps.need} id={id} /> : null}
      </View>
    </Pressable>
  );
}

const styles = themed(() => StyleSheet.create({
  card: appLook.isKlartext
    ? { flexDirection: 'row', alignItems: 'flex-start' }
    : { flexDirection: 'row', alignItems: 'flex-start', borderRadius: page.tileRadius, backgroundColor: color.bg.surface },
  pressed: { opacity: 0.8 },
  body: { flex: 1, minWidth: 0 },
  // Name und Regel sind ein Element: Abstand `tight`, die Zeilenhöhe des Lesetexts gibt die übrige Luft
  texts: { gap: space[4] },
  title: { ...text.cardTitle, color: color.text.primary },
  rule: { ...text.reading, color: color.text.secondary },
  progress: { flexDirection: 'row', alignItems: 'center', gap: space[12] },
  track: { flex: 1, height: 8, borderRadius: 4, backgroundColor: color.progress.track, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4, backgroundColor: color.progress.fill },
  count: { ...text.label, color: color.text.primary, alignSelf: 'flex-end', fontVariant: ['tabular-nums'] },
}));
