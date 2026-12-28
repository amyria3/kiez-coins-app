import { useEffect, useState } from 'react';
import { takenHandles } from './remote';
import { t } from '@kiezcoins/sprache/texts';

// Kater-Vorschläge für den Decknamen. Die App schlägt nur Namen vor, die noch frei sind (Daria, 28.10.2026).
// Seit 20.12.2026 beim Ändern unter „Dein Konto“, das Onboarding fragt den Decknamen nicht mehr ab.
const NAMES = [
  'Käpt’n Kompost', 'Rostige Rosi', 'Flinke Flora', 'Kesse Kastanie', 'Muntere Möwe', 'Stille Eule',
  'Bunte Hummel', 'Schlaue Schnecke', 'Tapfere Tulpe', 'Wilder Wilhelm', 'Fixer Felix', 'Kühne Kelle',
  'Fröhliche Frida', 'Leise Laterne', 'Brave Brezel', 'Muntere Mira', 'Flotte Lotte', 'Gute Gießkanne',
  'Heitere Hilde', 'Schneller Schorsch', 'Rote Rübe', 'Lustiger Lurch', 'Sanfte Socke', 'Mutige Maus',
];
const SHOWN = 3;
const POOL = 12;

/**
 * Drei freie Decknamen in der Sprache der App, damit Feld und Vorschlag denselben Namen zeigen. Die kürzesten aus einer
 * zufälligen Auswahl, damit alle drei in eine Zeile passen, danach wieder gemischt. Klappt die Prüfung auf freie Namen
 * nicht, gibt es keine Vorschläge.
 */
export function useHandleSuggestions(live: boolean): string[] {
  const [names, setNames] = useState<string[]>([]);
  useEffect(() => {
    let active = true;
    const pool = NAMES.map((n) => t(n)).sort(() => Math.random() - 0.5).slice(0, POOL);
    (async () => {
      const taken = live ? await takenHandles(pool) : new Set<string>();
      if (!active || !taken) return;
      setNames(
        pool
          .filter((c) => !taken.has(c.toLowerCase()))
          .sort((a, b) => a.length - b.length)
          .slice(0, SHOWN)
          .sort(() => Math.random() - 0.5),
      );
    })();
    return () => {
      active = false;
    };
  }, [live]);
  return names;
}
