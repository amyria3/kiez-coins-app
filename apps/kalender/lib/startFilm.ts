import type { StartFilmSource } from '@kiezcoins/ui/components/StartFilmFrame';

/**
 * Startfilm des Kalenders: derselbe Kater, darunter wird „CALENDAR“ getippt, in Space Mono fett (Maria Arkadieff,
 * 2026-12-28: „Ja das rechts außen“; Name in allen Sprachen „KiezCoins Calendar“). Gleiche Länge (6,58 s) und Form
 * (quadratisch, 1080², BT.709, 24 fps) wie der Film von KiezCoins, der unverändert bleibt. Kurze Fassung und Standbild
 * sind deckungsgleich zum Ende des Films.
 */
export const KALENDER_FILM: StartFilmSource = {
  source: require('../assets/startfilm/startfilm.mp4'),
  still: require('../assets/startfilm/startfilm-ende.png'),
  blink: require('../assets/startfilm/startfilm-blinzeln.mp4'),
  aspect: 1,
};
