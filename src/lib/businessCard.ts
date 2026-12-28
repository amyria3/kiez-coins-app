import { Platform } from 'react-native';

import { cardLinks, showcasePublicLink, type Showcase } from '../data/showcase';
import { t } from '@kiezcoins/sprache/texts';
import { setCardTranslator, type CardData } from './businessCardCanvas';

/**
 * Visitenkarte des Schaufensters in der App (Daria, 2026-11-12). Das Zeichnen steht in businessCardCanvas.ts, ohne
 * Abhängigkeiten zur App, damit die öffentliche Seite kiezcoins.de/s/<kurzname> dieselbe Karte teilt.
 */
export * from './businessCardCanvas';

if (Platform.OS === 'web') setCardTranslator(t);

export function cardData(s: Showcase): CardData {
  return {
    name: s.name,
    kiez: s.kiez,
    address: s.address,
    email: s.email,
    openingHours: s.openingHours,
    services: s.services,
    links: s.links,
    url: showcasePublicLink(s.slug),
    // Der QR-Code führt zur Visitenkarten-Ansicht mit Kennung der Begegnung (api/_visitenkarte.mjs, Daria, 2026-11-23),
    // mit dem Schlüssel der Karte: Dann stehen auch die Angaben darauf, die nur auf der Karte stehen (2026-12-01)
    qrUrl: cardLinks(s)?.codeLink ?? showcasePublicLink(s.slug),
    logoUri: typeof s.logo === 'object' && s.logo && 'uri' in s.logo ? (s.logo as { uri?: string }).uri : undefined,
  };
}
