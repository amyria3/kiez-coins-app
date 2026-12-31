import {
  estimateMinutes,
  type Point,
  type TravelKind,
  type TravelMode,
} from "./travel";
import { entryBefore, startFor, type TravelPlace } from "./travelStart";

// Ohne Netz und Speicher, damit es sich testen lässt (tests/reestimate.test.ts); der Lauf steht in reestimate.ts

/** Ortssuchen je Lauf */
const MAX_LOOKUPS = 40;

export type Row = {
  entry_kind: TravelKind;
  entry_id: string;
  mode: TravelMode;
  minutes: number;
  place: string | null;
};
export type Entry = { at?: Date; place: string };

export type ReestimateDeps = {
  rows: Row[];
  home: Point | null;
  places: TravelPlace[];
  sources: Parameters<typeof entryBefore>[1];
  /** Eintrag zur Fahrzeit; `undefined`, wenn er nicht (mehr) bekannt ist */
  entryOf: (row: Row) => Entry | undefined;
  lookup: (place: string) => Promise<Point | null>;
  now: number;
  maxLookups?: number;
};

export type ReestimatePlan = {
  update: { row: Row; minutes: number }[];
  remove: Row[];
  complete: boolean;
};

/** Rechnet ohne Speichern, was sich ändert (tests/reestimate.test.ts). `complete: false`: später nachholen. */
export async function planReestimate({
  rows,
  home,
  places,
  sources,
  entryOf,
  lookup,
  now,
  maxLookups = MAX_LOOKUPS,
}: ReestimateDeps): Promise<ReestimatePlan> {
  const plan: ReestimatePlan = { update: [], remove: [], complete: true };
  const points = new Map<string, Point | null>();
  let lookups = 0;
  const pointOf = async (place: string): Promise<Point | null | "later"> => {
    const key = place.trim();
    if (points.has(key)) return points.get(key) ?? null;
    if (lookups >= maxLookups) return "later";
    lookups += 1;
    try {
      const p = await lookup(key);
      points.set(key, p);
      return p;
    } catch {
      return "later";
    }
  };
  for (const row of rows) {
    const entry = entryOf(row);
    // Unbekannt (gelöscht, weiter als die bekannten Tage) oder vorbei: nichts anfassen
    if (!entry || (entry.at && entry.at.getTime() <= now)) continue;
    const place = entry.place.trim() || row.place?.trim() || "";
    let before = null;
    if (entry.at) {
      const b = entryBefore(entry.at, sources, { id: row.entry_id, place });
      const bp = b ? await pointOf(b.place) : null;
      if (bp === "later") {
        plan.complete = false;
        continue;
      }
      before = b && bp ? { title: b.title, point: bp, endsAt: b.endsAt } : null;
    }
    // Ohne Beginn (etwa jede Woche) rechnet das Formular von zu Hause, hier genauso
    const start = entry.at
      ? startFor({ at: entry.at, before, places, home })
      : home
        ? { point: home }
        : null;
    if (!start) {
      plan.remove.push(row);
      continue;
    }
    const target = place.length >= 3 ? await pointOf(place) : null;
    if (target === "later") {
      plan.complete = false;
      continue;
    }
    if (!target) continue;
    const minutes = estimateMinutes(start.point, target, row.mode);
    if (minutes !== row.minutes) plan.update.push({ row, minutes });
  }
  return plan;
}
