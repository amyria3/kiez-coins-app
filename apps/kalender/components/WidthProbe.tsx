import {
  Platform,
  StyleSheet,
  View,
  type StyleProp,
  type TextStyle,
} from "react-native";
import { Text } from "@kiezcoins/ui/components/T";

/**
 * Unsichtbar: misst, wie breit ein Text in einer Zeile ist, so wie `Segments` misst. In einer breiten Zeile, und am
 * iPhone über `onTextLayout`: Dort meldet `onLayout` eines Texts nur die Breite seines Kastens. Steht der Text in
 * zu wenig Platz, bricht er um, und der Kasten bleibt so schmal wie vorher. So blieb „Heut / e“ nach größerer
 * Systemschrift stehen, bis man die Ansichtswahl aufklappte (Simulator am Mac, 2026-12-30).
 * Misst bei jeder neuen Schriftgröße neu, weil der Text dann neu gesetzt wird.
 */
export function WidthProbe({
  children,
  style,
  maxScale,
  noTranslate,
  onWidth,
}: {
  children: string;
  style: StyleProp<TextStyle>;
  maxScale?: number;
  noTranslate?: boolean;
  onWidth: (width: number) => void;
}) {
  const set = (w: number) => {
    if (w > 0) onWidth(Math.ceil(w));
  };
  return (
    <View
      pointerEvents="none"
      style={styles.probe}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View style={styles.row}>
        <Text
          noTranslate={noTranslate}
          numberOfLines={1}
          maxFontSizeMultiplier={maxScale}
          style={[style, styles.text]}
          onTextLayout={
            Platform.OS === "web"
              ? undefined
              : (e) =>
                  set(Math.max(0, ...e.nativeEvent.lines.map((l) => l.width)))
          }
          onLayout={
            Platform.OS === "web"
              ? (e) => set(e.nativeEvent.layout.width)
              : undefined
          }
        >
          {children}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  probe: {
    position: "absolute",
    left: 0,
    top: 0,
    width: 0,
    height: 0,
    overflow: "hidden",
    opacity: 0,
  },
  row: { width: 4000, flexDirection: "row", alignItems: "flex-start" },
  text: { flexShrink: 0 },
});
