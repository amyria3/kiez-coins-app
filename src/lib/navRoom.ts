/**
 * Raum der unteren Leiste (Nav) am Handy (Daria, 2026-12-02: „Volle Breite, wenn Platz dann mit Beschriftung
 * ‚Feed‘ ‚Menü‘ etc“). Ohne React Native, damit `tests/navRoom.test.ts` sie prüfen kann.
 *
 * Die Nav steht immer über die volle Breite. Wie sie den Platz nutzt, folgt der Raumregel (wie der Switch,
 * `lib/segmentTracks.ts`): gemessen, nicht nach Bildschirmbreiten, und in Stufen.
 * - Reicht der Platz, stehen die Namen neben allen Icons (`all`),
 * - sonst nur neben dem gewählten (`selected`),
 * - sonst keine Namen (`none`).
 * Was dann noch frei ist, verteilt sich gleich auf die Abstände zwischen den Knöpfen. Fehlt auch ohne Namen Platz,
 * sagt `over`, wie viel; dann wird die Hauptaktion schmaler und zuletzt die ganze Leiste eng (TabBar.tsx).
 */

export type NavLevel = 'all' | 'selected' | 'none';

/** Ein Knopf mit Namen: gewählt? darf er einen Namen tragen? wie viel breiter wird er mit Namen? */
export type NavChip = { selected: boolean; can: boolean; delta: number };

const LEVELS: NavLevel[] = ['all', 'selected', 'none'];

/** Trägt der Knopf auf dieser Stufe seinen Namen? */
export const labeledAt = (level: NavLevel, chip: Pick<NavChip, 'selected' | 'can'>) =>
  chip.can && (level === 'all' || (level === 'selected' && chip.selected));

/** Zusätzliche Breite aller Namen auf dieser Stufe */
export const namesWidth = (level: NavLevel, chips: readonly NavChip[]) =>
  chips.reduce((sum, c) => sum + (labeledAt(level, c) ? Math.max(0, c.delta) : 0), 0);

/**
 * `plain`: Breite der Leiste ohne Namen und ohne verteilten Platz. `room`: Platz für die Leiste. `gaps`: Zahl der
 * Abstände zwischen den Knöpfen der obersten Ebene.
 */
export function navRoom(plain: number, room: number, chips: readonly NavChip[], gaps: number) {
  for (const level of LEVELS) {
    // Eine Stufe mit Namen zählt nur, wenn sie wirklich einen Namen zeigt
    if (level !== 'none' && !chips.some((c) => labeledAt(level, c))) continue;
    const need = plain + namesWidth(level, chips);
    if (need <= room + 0.5) {
      const spread = gaps > 0 ? Math.max(0, Math.floor(((room - need) / gaps) * 2) / 2) : 0;
      return { level, spread, over: undefined as number | undefined };
    }
  }
  return { level: 'none' as NavLevel, spread: 0, over: Math.ceil(plain - room) };
}
