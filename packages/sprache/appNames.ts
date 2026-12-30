/**
 * Namen der KiezCoins-Apps, an einer Stelle (Maria Arkadieff, 2026-12-30: „KiezCoins Social, ganz klar“).
 * Die App mit Feed, Gruppen und Challenges heißt in allen Texten „KiezCoins Social“, nicht „KiezCoins Network“,
 * damit sie sich von „KiezCoins Calendar“ und „KiezCoins Digital Detox“ unterscheidet. Texte setzen den Namen als
 * Platzhalter ein: `t('In {social} einstellen', { social: APP_NAME.social })`. Eigennamen, darum nicht übersetzt.
 *
 * Nicht von hier gelesen: Adressen (app.kiezcoins.de/network/…), Kennungen (`createdIn: 'network'`), der Name im
 * App Store und unter dem Icon (app.json „KiezCoins“, Teil des Fingerabdrucks).
 */
export const APP_NAME = {
  social: 'KiezCoins Social',
  calendar: 'KiezCoins Calendar',
  detox: 'KiezCoins Digital Detox',
} as const;
