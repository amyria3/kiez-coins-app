import { Image } from 'expo-image';

import { OFFLINE_OPACITY } from './KaterRing';

/**
 * Das Profilbild des Katers wie auf Instagram und den anderen Kanälen (Maria Arkadieff, 2026-12-23: „kann das Avatar
 * im Chat mit dem Kater bitte genauso sein wie mit dem Kater in Insta“): der Kater aus ihrer Figma-Datei vor der
 * Hügellandschaft, dieselbe Datei wie im KiezCoins-Konto des Katers. Der dunkle Rand der Datei bleibt im Kreis als Ring.
 */
export const KATER_PROFILBILD = { source: require('../../../assets/kater/profilbild.jpg') as number, label: 'Cat The Käptn' };

export function KaterProfilbild({ size, offline = false }: { size: number; offline?: boolean }) {
  return (
    <Image
      source={KATER_PROFILBILD.source}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      contentFit="cover"
      // Offline ohne Guthaben (Maria Arkadieff, 2026-12-23): blass, wie abwesend
      style={{ width: size, height: size, borderRadius: size / 2, opacity: offline ? OFFLINE_OPACITY : 1 }}
    />
  );
}
