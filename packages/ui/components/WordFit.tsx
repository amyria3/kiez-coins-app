import { useCallback, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, View, type LayoutChangeEvent, type StyleProp, type TextStyle } from 'react-native';

import { getLanguage } from '@kiezcoins/sprache/texts';
import { protectSpaces, withFrenchSpaces, withWordJoints } from '../lib/wordJoints';
import { themed } from '@kiezcoins/ui/theme/tokens';
import { Text } from './T';

/**
 * Wörter brechen nie mitten im Wort (Maria Arkadieff, 2026-12-23, „Deine Visitenkarte / n“: „das bitte überall
 * prüfen, auch wenn jemand die Schriftart künstlich hochstellt“). Große Schrift über das System (iPhone, Android) oder
 * Zoom im Browser macht Überschriften und Namen breiter als ihre Spalte. Dann wird der Text eine Stufe kleiner, bis
 * das längste Stück, das nicht getrennt werden darf, ganz in die Zeile passt.
 *
 * Gemessen wird in der Schrift selbst, nicht nach Zeichen: Jede Stufe setzt die Stücke unsichtbar nebeneinander in eine
 * Spalte ohne Breitengrenze, ihre Breite ist die des breitesten Stücks. Ein Stück ist ein Wort, im Web bei Überschriften
 * ein Teil zwischen zwei Wortfugen mit Strich (`lib/wordJoints.ts`), denn dort darf der Browser trennen.
 */
export function unbreakablePieces(value: string, atJoints: boolean): string[] {
  // Erst die geschützten Leerzeichen wie im Text selbst („commencer ?“ bleibt ein Stück), dann an den übrigen trennen
  const lang = getLanguage();
  const words = protectSpaces(withFrenchSpaces(value, lang)).split(/[ \t\n]+/).filter(Boolean);
  if (!atJoints || Platform.OS !== 'web') return words;
  return words.flatMap((w) => {
    const parts = withWordJoints(w, lang).split('\u00AD');
    // Vor der Fuge steht der Strich mit in der Zeile
    return parts.map((p, i) => (i < parts.length - 1 ? `${p}-` : p));
  });
}

/**
 * `ranks`: die Stufen der Schrift, größte zuerst. `start`: kleinste Stufe, die schon vorher feststeht (etwa nach
 * Länge). Liefert die gewählte Stufe, die Messung (`probe`, irgendwo im selben Baum einsetzen) und `onSpace` für die
 * Fläche, in der der Text steht. Solange nicht gemessen ist, bleibt `start`.
 */
export function useWordFit(pieces: string[], ranks: StyleProp<TextStyle>[], start = 0, reserve = 0, maxScale?: number) {
  const [space, setSpace] = useState(0);
  const [widths, setWidths] = useState<Record<number, number>>({});
  const onSpace = useCallback((e: LayoutChangeEvent) => setSpace(e.nativeEvent.layout.width), []);
  let rank = start;
  if (space > 0) {
    while (rank < ranks.length - 1 && (widths[rank] ?? 0) > space - reserve) rank++;
  }
  const key = pieces.join(' ');
  const probe: ReactNode = (
    <View style={styles.probe} pointerEvents="none" aria-hidden importantForAccessibility="no-hide-descendants">
      {ranks.map((style, i) => (
        <View
          key={`${i}:${key}`}
          style={styles.column}
          onLayout={(e) => {
            const w = e.nativeEvent.layout.width;
            setWidths((all) => (all[i] === w ? all : { ...all, [i]: w }));
          }}
        >
          {pieces.map((p, j) => (
            <Text key={j} noTranslate numberOfLines={1} maxFontSizeMultiplier={maxScale} style={style}>
              {p}
            </Text>
          ))}
        </View>
      ))}
    </View>
  );
  return { rank, probe, onSpace, measured: space > 0 && Object.keys(widths).length === ranks.length, widths, space };
}

const styles = themed(() => StyleSheet.create({
  // Weit links außerhalb, ohne Breitengrenze: Jedes Stück steht in einer Zeile so breit, wie es ist
  probe: { position: 'absolute', left: -10000, top: 0, width: 5000, opacity: 0, alignItems: 'flex-start' },
  column: { alignItems: 'flex-start' },
}));
