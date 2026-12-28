import { StyleSheet, Text, View } from 'react-native';

import { color, groundStyle, themed } from '../theme/tokens';
import { useLook } from '../theme/look';

/** Startseite der Kalender-App. Stand 28.12.2026: Platzhalter, bis die Ansicht „Tag“ steht. */
export default function KalenderHome() {
  useLook();
  return (
    <View style={styles.screen}>
      <Text style={styles.title}>Kalender</Text>
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  screen: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: color.bg.screen, ...groundStyle },
  title: { color: color.text.primary },
}));
