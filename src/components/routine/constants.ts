/**
 * Maße der Routine (aus RoutineList.tsx, 2026-11-15). Ohne Abhängigkeiten, damit styles.ts sie beim Laden schon hat.
 * Die Farben der Karten und des Kalenders lesen die Komponenten direkt aus `color.routine` (tokens.ts), damit sie einem
 * Wechsel des Looks folgen (2026-11-30).
 */
/** Kreis in der Legende unter dem Monat: so hoch wie die Großbuchstaben daneben (14 px Schrift) */
export const LEGEND_DAY = 10;
/** Anheben und Ziehen: Maße und Herkunft stehen im Paket (`packages/ui/lib/liftDrag.ts`), seit 2026-12-29 */
export { DRAG_AT, LIFT_MS, UP_FACTOR, UP_ROOM } from '@kiezcoins/ui/lib/liftDragSizes';

/**
 * Mindesthöhe einer Routine-Karte (Maria, 2026-12-21: „Größere Karten wären auf jeden Fall wichtig“, die Karten seien
 * „zu klein zum Wischen“). Vorher richtete sich die Höhe nach dem Inhalt, eine Karte mit Titel und Knöpfen war am Handy
 * rund 148 pt hoch.
 *
 * Zweite Runde (Maria, 2026-12-21, „alle Karten müssen nochmal wachsen“): 42 % der Fensterhöhe, bis 400 pt. Dritte Runde
 * (Maria, 2026-12-22, Pin: „auch bei wenig Inhalt einfach sehr viel Space da“): Die Karte wächst wieder mit ihrem Inhalt,
 * mindestens 260 pt. Die Größe trägt jetzt der Titel (`titleFit`), nicht leere Fläche. Am Desktop zuerst ohne Mindesthöhe,
 * Maria (2026-12-22, 21:26): „Wir wollten aber den Fokus auf die Karte setzen und zur Interaktion anregen“, zum Handy:
 * „Gut!“. Seitdem gilt die Mindesthöhe auch dort. Vierte Runde (Maria, 2026-12-28, zur Gruppenkarte „Müll rausbringen“):
 * Die Mindesthöhe „bleibt aber ein bisschen kleiner“, 220 statt 260 pt.
 */
export const CARD_MIN_HEIGHT = 220;
/** Titel bis zu drei Zeilen, vorher zwei (Maria, 2026-12-21, Pin auf der großen Karte: „Hier passt wohl auch eine Zeile mehr rein“) */
export const TITLE_LINES = 3;

/**
 * Titelgröße nach Platz (Maria, 2026-12-22, Pin auf der großen Karte: „auch bei wenig Inhalt einfach sehr viel Space
 * da“): Die Karte wächst mit dem Inhalt, der Titel trägt die Größe wie auf einem Zettel. Die größte
 * Stufe, bei der der Titel in höchstens `TITLE_LINES` Zeilen passt und kein Wort bricht. Lange Titel bleiben bei 24.
 * Breite je Zeichen geschätzt (Space Grotesk Medium, im Mittel gut eine halbe Schriftgröße).
 */
/** Stufen von groß nach klein: Schriftgröße je Stufe aus `text.cardTitleLarge`, `text.cardTitleMedium`, sonst `titleRoomy` */
export type TitleStep = 'large' | 'medium' | 'base';
const TITLE_STEPS: { step: TitleStep; size: number }[] = [
  { step: 'large', size: 34 },
  { step: 'medium', size: 26 },
];
const CHAR_EM = 0.56;
export function titleFit(title: string, width: number): TitleStep {
  if (!width) return 'base';
  const words = title.trim().split(/\s+/);
  const fits = (fontSize: number) => {
    const perLine = Math.floor(width / (fontSize * CHAR_EM));
    let lines = 1;
    let used = 0;
    for (const w of words) {
      if (w.length > perLine) return false;
      const need = used ? used + 1 + w.length : w.length;
      if (need <= perLine) used = need;
      else {
        lines++;
        used = w.length;
      }
    }
    return lines <= TITLE_LINES;
  };
  return TITLE_STEPS.find((s) => fits(s.size))?.step ?? 'base';
}
