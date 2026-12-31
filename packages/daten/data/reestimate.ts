import AsyncStorage from "@react-native-async-storage/async-storage";

import { supabase } from "../lib/supabase";
import { upcomingCalendarEvents } from "./calendar";
import { loadGroupEntries } from "./groupCalendar";
import { placePointOrThrow } from "./placeSearch";
import { loadReminders } from "./reminders";
import { planReestimate, type Entry, type Row } from "./reestimatePlan";
// Gegenseitig mit travelTimes.ts; beide nutzen das andere erst beim Aufruf
import { loadHome, loadPlaces } from "./travelTimes";

/**
 * Geschätzte Fahrzeiten neu schätzen, wenn sich Zuhause oder ein Ort ändert oder wegfällt (Koordinator, 2026-12-31:
 * „Wer umzieht und Zuhause neu einträgt, verliert sonst still die Mitteilung zum Losgehen“). Gespeichert ist nur die
 * Schätzung, nicht ihr Startpunkt; darum rechnet der Kalender jede kommende Schätzung mit denselben Regeln wie das
 * Formular neu (`startFor`: Termin davor, Ort zu dieser Zeit, Zuhause). Passt kein Startpunkt mehr, fällt sie weg.
 * Eigene Minuten bleiben immer. Die Mitteilungen lesen die Minuten beim Senden (`travel_times`), planen sich also mit.
 *
 * - Vergangene Termine bleiben, wie sie sind.
 * - Ortssuchen nacheinander, je Lauf höchstens `MAX_LOOKUPS`, mit kurzer Pause dazwischen.
 * - Schlägt etwas fehl (etwa ohne Netz) oder bleibt etwas übrig, merkt sich das Gerät das und holt es beim nächsten
 *   Öffnen des Tags nach (`retryReestimate`).
 */

const PENDING_KEY = "kalender.neu-schaetzen";
const PAUSE_MS = 250;
/** So weit voraus kennt die App Termine aus verbundenen Kalendern (wie entryBefore.ts) */
const CALENDAR_DAYS = 60;

let running: Promise<boolean> | null = null;

/**
 * Nach einer Änderung an Zuhause oder einem Ort: alle kommenden Schätzungen neu. Gibt zurück, ob sich etwas geändert
 * hat. Läuft nie zweimal gleichzeitig.
 */
export function reestimateTravel(): Promise<boolean> {
  if (running) return running.then(() => reestimateTravel());
  running = (async () => {
    await AsyncStorage.setItem(PENDING_KEY, "1").catch(() => {});
    const done = await run().catch(() => ({ changed: false, complete: false }));
    if (done.complete)
      await AsyncStorage.removeItem(PENDING_KEY).catch(() => {});
    return done.changed;
  })().finally(() => {
    running = null;
  });
  return running;
}

/** Beim Öffnen des Tags: Hat ein früherer Lauf nicht alles geschafft, jetzt nachholen */
export async function retryReestimate(): Promise<boolean> {
  const pending = await AsyncStorage.getItem(PENDING_KEY).catch(() => null);
  return pending ? reestimateTravel() : false;
}

const pause = () => new Promise((r) => setTimeout(r, PAUSE_MS));

async function run(): Promise<{ changed: boolean; complete: boolean }> {
  const { data, error } = await supabase
    .from("travel_times")
    .select("entry_kind, entry_id, mode, minutes, place")
    .eq("estimated", true);
  if (error || !data) return { changed: false, complete: false };
  const rows = data as Row[];
  if (!rows.length) return { changed: false, complete: true };
  const [home, places, list, events, group, auth] = await Promise.all([
    loadHome(),
    loadPlaces(),
    loadReminders().catch(() => null),
    upcomingCalendarEvents(CALENDAR_DAYS).catch(() => null),
    loadGroupEntries().catch(() => null),
    supabase.auth.getUser(),
  ]);
  // Fehlt eine Liste, wären ihre Termine „unbekannt“ und blieben alt: dann später noch einmal
  const partial = !list || !events || !group;
  const atLocal = (day: string, hhmm: string) => {
    const [y, m, d] = day.split("-").map(Number);
    const [h, min] = hhmm.split(":").map(Number);
    return new Date(y, m - 1, d, h, min);
  };
  const entryOf = (row: Row): Entry | undefined => {
    if (row.entry_kind === "calendar") {
      const e = events?.find((x) => x.id === row.entry_id);
      if (!e || e.allDay) return undefined;
      return { at: new Date(e.start), place: e.location ?? "" };
    }
    const r =
      row.entry_kind === "reminder"
        ? list?.find((x) => x.id === row.entry_id)
        : group?.find((x) => x.id === row.entry_id);
    if (!r) return undefined;
    return {
      at:
        r.onDate && r.atTime
          ? atLocal(r.onDate, r.atTime.slice(0, 5))
          : undefined,
      place: r.place ?? "",
    };
  };
  const plan = await planReestimate({
    rows,
    home,
    places,
    sources: {
      list: list ?? [],
      events: events ?? [],
      group: group ?? [],
      me: auth.data.user?.id ?? "",
    },
    entryOf,
    lookup: async (place) => {
      await pause();
      return placePointOrThrow(place);
    },
    now: Date.now(),
  });
  let changed = false;
  let failed = false;
  for (const { row, minutes } of plan.update) {
    // Nur solange es eine Schätzung ist: eigene Minuten, die inzwischen eingetragen wurden, bleiben
    const { error: e } = await supabase
      .from("travel_times")
      .update({ minutes })
      .eq("entry_kind", row.entry_kind)
      .eq("entry_id", row.entry_id)
      .eq("estimated", true);
    if (e) failed = true;
    else changed = true;
  }
  for (const row of plan.remove) {
    const { error: e } = await supabase
      .from("travel_times")
      .delete()
      .eq("entry_kind", row.entry_kind)
      .eq("entry_id", row.entry_id)
      .eq("estimated", true);
    if (e) failed = true;
    else changed = true;
  }
  return { changed, complete: plan.complete && !partial && !failed };
}
