import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';

import { t } from '@kiezcoins/sprache/texts';
import { photoTag, themed } from '@kiezcoins/ui/theme/tokens';
import { useLook } from '@kiezcoins/ui/theme/look';
import { Text } from '@kiezcoins/ui/components/T';

/**
 * Marke auf einem Foto, z. B. „Vorher“ und „Nachher“: Form, Fläche und Schrift aus `photoTag`. Dieselbe Marke im Feed
 * (BeforeAfterPair) und in der Detailansicht (HeroScreen), damit ein Foto überall gleich gekennzeichnet ist
 * (Daria, 2026-11-30: „Hier fehlt eine Kennzeichnung von Davor / Danach“). Die Lage gibt der Ort vor, an dem sie liegt.
 */
export function PhotoTag({ label, style }: { label: string; style?: StyleProp<ViewStyle> }) {
  useLook();
  return (
    <View style={[styles.tag, style]} pointerEvents="none">
      {photoTag.blur ? <BlurView intensity={30} tint="dark" style={StyleSheet.absoluteFill} /> : null}
      <Text style={photoTag.label}>{t(label)}</Text>
    </View>
  );
}

// Im Stylesheet des Looks, damit die Marke beim Wechsel von Hell auf Dunkel ohne Neuladen mitzieht
const styles = themed(() =>
  StyleSheet.create({
    tag: { ...photoTag.box, position: 'absolute', overflow: 'hidden' },
  }),
);
