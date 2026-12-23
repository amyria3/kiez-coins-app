import { useId } from 'react';
import { SvgXml } from 'react-native-svg';

import { katerRingSvg } from './katerAvatarSvg';

/**
 * Der runde Kater still als ein Bild (katerRingSvg), mit eigener id für den Ausschnitt je Bild. Im Web löst der Browser
 * `url(#…)` auf das erste Element mit dieser id im ganzen Dokument auf; liegt das auf einer versteckten Seite im
 * Stapel, zeichnet er weder Fläche noch Kater, nur den Ring (Maria, 2026-12-22, Zeile „Auf eine Frotzerei“).
 */
export function KaterRing({ size }: { size: number }) {
  const clipId = 'katerRing' + useId().replace(/\W/g, '');
  return <SvgXml xml={katerRingSvg(clipId)} width={size} height={size} />;
}
