import assert from "node:assert/strict";
import { test } from "node:test";

import { planReestimate } from "../packages/daten/data/reestimatePlan";
import type { TravelPlace } from "../packages/daten/data/travelStart";

const moved = { latitude: 51.36, longitude: 12.4 };
const dentist = { latitude: 51.3326, longitude: 12.3236 };
const now = new Date(2026, 11, 30, 8, 0).getTime();
const row = (id: string, minutes = 15) => ({
  entry_kind: "reminder" as const,
  entry_id: id,
  mode: "walk" as const,
  minutes,
  place: "Karl-Heine-Straße 40",
});
const sources = { list: [], events: [], group: [], me: "u" };
const lookup = async () => dentist;
const at = (h: number) => new Date(2026, 11, 30, h, 0);

test("neues Zuhause: kommende Schätzung neu, vergangene bleibt", async () => {
  const plan = await planReestimate({
    rows: [row("soon"), row("past")],
    home: moved,
    places: [],
    sources,
    entryOf: (r) => ({
      at: r.entry_id === "past" ? at(7) : at(12),
      place: "Karl-Heine-Straße 40",
    }),
    lookup,
    now,
  });
  assert.deepEqual(
    plan.update.map((u) => u.row.entry_id),
    ["soon"],
  );
  assert.ok(plan.update[0].minutes > 15);
  assert.equal(plan.remove.length, 0);
  assert.equal(plan.complete, true);
});

test("ohne Startpunkt fällt die Schätzung weg, ohne Ortssuche", async () => {
  let asked = 0;
  const plan = await planReestimate({
    rows: [row("a")],
    home: null,
    places: [],
    sources,
    entryOf: () => ({ at: at(12), place: "x Straße" }),
    lookup: async () => (asked++, dentist),
    now,
  });
  assert.equal(plan.remove.length, 1);
  assert.equal(asked, 0);
});

test("ein anderer Ort passt: von dort", async () => {
  const work: TravelPlace = {
    id: "w",
    name: "Arbeit",
    point: dentist,
    weekdays: [3],
    from: "09:00",
    until: "17:00",
  };
  const plan = await planReestimate({
    rows: [row("a", 30)],
    home: null,
    places: [work],
    sources,
    entryOf: () => ({ at: at(12), place: "Karl-Heine-Straße 40" }),
    lookup,
    now,
  });
  assert.equal(plan.remove.length, 0);
  assert.equal(plan.update[0].minutes, 5);
});

test("ohne Netz: nichts ändern, später nachholen", async () => {
  const plan = await planReestimate({
    rows: [row("a")],
    home: moved,
    places: [],
    sources,
    entryOf: () => ({ at: at(12), place: "Karl-Heine-Straße 40" }),
    lookup: async () => {
      throw new Error("offline");
    },
    now,
  });
  assert.equal(plan.update.length + plan.remove.length, 0);
  assert.equal(plan.complete, false);
});

test("begrenzt: gleiche Orte einmal gesucht, über der Grenze später", async () => {
  let asked = 0;
  const rows = [row("a"), row("b"), { ...row("c"), place: "Anderer Ort" }];
  const plan = await planReestimate({
    rows,
    home: moved,
    places: [],
    sources,
    entryOf: (r) => ({ at: at(12), place: r.place ?? "" }),
    lookup: async () => (asked++, dentist),
    now,
    maxLookups: 1,
  });
  assert.equal(asked, 1);
  assert.equal(plan.update.length, 2);
  assert.equal(plan.complete, false);
});
