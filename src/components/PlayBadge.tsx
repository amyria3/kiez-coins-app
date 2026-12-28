/**
 * Zeichen „Video“ über einem Standbild (Videos in Posts, Maria Arkadieff, 2026-12-22): runde dunkle Scheibe mit
 * Abspiel-Dreieck, mittig. Auf Kacheln im Formular und auf der Karte im Feed nur ein Zeichen, im Slide der Knopf zum
 * Abspielen. Dunkle Scheibe und Weiß wie das „×“ auf den Kacheln, damit es auf jedem Foto lesbar bleibt.
 */
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Icon } from '@kiezcoins/ui/components/icons/Icon';
import { themed } from '@kiezcoins/ui/theme/tokens';

export const PLAY_DISC = 'rgba(31,33,35,0.75)';

export function PlayBadge({ size = 32, style }: { size?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center, style]}>
      <View style={[styles.disc, { width: size, height: size, borderRadius: size / 2 }]}>
        {/* Das Dreieck optisch mittig: sein Schwerpunkt liegt links der Mitte */}
        <View style={{ marginLeft: size * 0.08 }}>
          <Icon name="play" size={Math.round(size * 0.45)} color="#FFFFFF" />
        </View>
      </View>
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  disc: { alignItems: 'center', justifyContent: 'center', backgroundColor: PLAY_DISC },
}));
