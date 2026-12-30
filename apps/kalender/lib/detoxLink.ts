import { Linking, Platform } from 'react-native';

/**
 * Wege vom Kalender zu KiezCoins Digital Detox (Maria Arkadieff, abgenommen 2026-12-28 „sieht gut aus“ und 2026-12-29
 * „Klasse!“, Doku `kiez-coins/konzept/Apps_sperren.md`): Detox öffnet mit vorbelegten Werten, ohne die App öffnet der
 * App Store. Digital Detox gibt es nur am iPhone, an anderen Geräten fehlen die Knöpfe.
 */
export const DETOX_SHOWN = Platform.OS === 'ios';

const STORE = 'https://apps.apple.com/app/id6854088616';

export type DetoxLink = { art: 'untilEvening' | 'fromEvening' | 'times'; name?: string; von?: string; bis?: string; tage?: number[] };

/** Adresse in Digital Detox, Seite „Neue Sperrzeit“ (`apps/detox/lib/plans.ts`, `planFromLink`) */
export function detoxUrl(link: DetoxLink): string {
  const params = new URLSearchParams({ art: link.art });
  if (link.name?.trim()) params.set('name', link.name.trim());
  if (link.von) params.set('von', link.von);
  if (link.bis) params.set('bis', link.bis);
  if (link.tage?.length) params.set('tage', link.tage.join(','));
  return `kiezcoinsdetox:///sperrzeit?${params.toString()}`;
}

/** Wochentage des Formulars (1 Montag bis 7 Sonntag) wie in Detox (`Date.getDay()`, 0 Sonntag) */
export const detoxDays = (days: number[]) => days.map((d) => d % 7);

/** Tageszeit ohne führende Null, wie in „Dein Tag“ angezeigt: 08:00 → 8:00 */
export const shortTime = (v: string) => v.replace(/^0(\d)/, '$1');

export function openDetox(link: DetoxLink) {
  Linking.openURL(detoxUrl(link)).catch(() => Linking.openURL(STORE).catch(() => {}));
}
