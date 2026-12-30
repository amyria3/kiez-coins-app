/** Maße und Entscheid fürs Zurückwischen vom Rand, ohne React Native (Tests) */

/** So nah am linken Rand muss der Finger aufsetzen: so breit wie der Seitenrand am Handy (16), damit kein Feld darunter liegt */
export const EDGE_FROM = 16;
/** So weit nach rechts, dann geht es zurück */
export const EDGE_BACK = 80;

/** Beginnt hier ein Zurückwischen? Am linken Rand und eher waagerecht als senkrecht */
export const edgeStarts = (startX: number, dx: number, dy: number) =>
  startX <= EDGE_FROM && dx > 8 && Math.abs(dx) > 2 * Math.abs(dy);
/** Geht es beim Loslassen zurück? Weit genug oder schnell genug nach rechts */
export const edgeBacks = (dx: number, vx: number) =>
  dx >= EDGE_BACK || (dx > 24 && vx > 0.5);
