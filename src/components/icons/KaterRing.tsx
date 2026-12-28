import { useId } from 'react';
import { View } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { katerRingSvg } from '@kiezcoins/ui/components/icons/katerAvatarSvg';

/**
 * Der runde Kater still als ein Bild (katerRingSvg), mit eigener id für den Ausschnitt je Bild. Im Web löst der Browser
 * `url(#…)` auf das erste Element mit dieser id im ganzen Dokument auf; liegt das auf einer versteckten Seite im
 * Stapel, zeichnet er weder Fläche noch Kater, nur den Ring (Maria, 2026-12-22, Zeile „Auf eine Frotzerei“).
 */
export function KaterRing({ size, offline = false }: { size: number; offline?: boolean }) {
  const clipId = 'katerRing' + useId().replace(/\W/g, '');
  const ring = <SvgXml xml={katerRingSvg(clipId)} width={size} height={size} />;
  // Offline ohne Guthaben (Maria Arkadieff, 2026-12-23): blass, wie abwesend; daneben steht „Offline“ in Worten
  return offline ? <View style={{ opacity: OFFLINE_OPACITY }}>{ring}</View> : ring;
}

/** Wie blass der Kater offline ist */
export const OFFLINE_OPACITY = 0.4;
