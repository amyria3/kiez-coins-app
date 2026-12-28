import { Redirect, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useModes } from '../../data/features';
import { useStore } from '../../data/store';
import { PLACE_OF_MODE } from '../../lib/appPlace';
import { themed, color, groundStyle } from '@kiezcoins/ui/theme/tokens';
import { useLook } from '@kiezcoins/ui/theme/look';

/**
 * Route `me` (Was Du so machst): leitet auf den Standard-Reiter weiter, z. B. `/me/kiez` (Daria, 01.12.2026, lib/appPlace.ts).
 * Bis die eigenen Modi geladen sind, bleibt der Grund stehen, sonst landete man kurz im falschen Reiter.
 */
export default function JourneyStart() {
  useLook();
  const params = useLocalSearchParams<Record<string, string>>();
  const modes = useModes();
  const { currentUserId } = useStore();
  if (currentUserId && !modes.ready) return <View style={styles.screen} />;
  return <Redirect href={{ pathname: '/me/[...ort]', params: { ...params, ort: [PLACE_OF_MODE[modes.standard]] } }} />;
}

const styles = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.bg.screen, ...groundStyle },
}));
