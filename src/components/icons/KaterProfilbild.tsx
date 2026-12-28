import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { OFFLINE_OPACITY } from './KaterRing';
import { KATER_RING_INSET, katerRingOnlySvg } from '@kiezcoins/ui/components/icons/katerAvatarSvg';

/**
 * Das Profilbild des Katers wie auf Instagram und den anderen Kanälen (Maria Arkadieff, 2026-12-23: „kann das Avatar
 * im Chat mit dem Kater bitte genauso sein wie mit dem Kater in Insta“): der Kater aus ihrer Figma-Datei vor der
 * Hügellandschaft, dieselbe Datei wie im KiezCoins-Konto des Katers. Mit dem dunklen Ring des runden Katers
 * (Maria, 2026-12-24: „mit Linie“); das Bild endet in der Mitte des Rings, damit außen kein heller Saum schimmert.
 */
export const KATER_PROFILBILD = { source: require('../../../assets/kater/profilbild.jpg') as number, label: 'Cat The Käptn' };

export function KaterProfilbild({ size, offline = false }: { size: number; offline?: boolean }) {
  const inset = size * KATER_RING_INSET;
  return (
    <View
      style={{ width: size, height: size, opacity: offline ? OFFLINE_OPACITY : 1 }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Image
        source={KATER_PROFILBILD.source}
        contentFit="cover"
        style={{ position: 'absolute', top: inset, left: inset, right: inset, bottom: inset, borderRadius: size / 2 - inset }}
      />
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <SvgXml xml={katerRingOnlySvg()} width={size} height={size} />
      </View>
    </View>
  );
}
