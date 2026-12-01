// Eigene Reihenfolge der Gruppen (Daria, 2026-12-01), ohne Speicher und Netz. Getestet in tests/groupOrder.test.ts.

type Sortable = { id: string; createdAt: string };

/**
 * Gruppen in der Reihenfolge der Person: erst die einsortierten nach `positions`, dahinter alle übrigen (neu gegründet
 * oder beigetreten) nach Gründungsdatum, die älteste zuerst. So steht eine neue Gruppe unten, bis die Person sie verschiebt.
 */
export function inOwnOrder<G extends Sortable>(groups: G[], positions: ReadonlyMap<string, number>): G[] {
  return [...groups].sort((a, b) => {
    const pa = positions.get(a.id);
    const pb = positions.get(b.id);
    if (pa !== undefined && pb !== undefined && pa !== pb) return pa - pb;
    if (pa !== undefined && pb === undefined) return -1;
    if (pa === undefined && pb !== undefined) return 1;
    return a.createdAt.localeCompare(b.createdAt);
  });
}

/** Eintrag von `from` nach `to` verschoben; die anderen rücken nach */
export function moved<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || from >= list.length) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(Math.max(0, Math.min(next.length, to)), 0, item);
  return next;
}
