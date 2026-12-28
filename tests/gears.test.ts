import { test } from 'node:test';
import assert from 'node:assert/strict';

import { gears } from '../packages/ui/components/icons/gearsSvgs';

// Zahnräder der Lade- und Startanimation (scripts/gears-svg.mjs, Daria, 2026-12-01: „passende Zahnräder“)
const center = (i: number) => [gears[i].x + gears[i].w / 2, gears[i].y + gears[i].h / 2];
/** Paare, die ineinandergreifen: Mitte–oben, Mitte–links, oben–oben rechts, Mitte–unten, unten–unten rechts */
const PAIRS = [[0, 1], [0, 2], [1, 3], [0, 4], [4, 5]];

test('jedes Rad dreht je Durchlauf eine ganze Zahl an Zähnen weiter (kein Sprung beim nächsten Durchlauf)', () => {
  for (const g of gears) {
    const teeth = (Math.abs(g.turnDeg) * g.teeth) / 360;
    assert.ok(Math.abs(teeth - Math.round(teeth)) < 1e-6, `${g.teeth} Zähne, ${g.turnDeg}°`);
  }
});

test('Räder, die ineinandergreifen, laufen gegenläufig und gleich schnell am Zahn', () => {
  for (const [a, b] of PAIRS) {
    assert.ok(Math.sign(gears[a].turnDeg) === -Math.sign(gears[b].turnDeg), `${a}–${b}`);
    assert.ok(Math.abs(gears[a].turnDeg * gears[a].teeth + gears[b].turnDeg * gears[b].teeth) < 1e-6, `${a}–${b}`);
  }
});

test('Abstand zweier Räder passt zu ihrer Zahnzahl (gleiche Zahngröße überall)', () => {
  // Abstand = Teilkreis A + Teilkreis B + Spiel; Teilkreis wächst mit der Zahnzahl
  const pitch = (n: number) => n / (2 * Math.PI);
  const spans = PAIRS.map(([a, b]) => {
    const [ax, ay] = center(a);
    const [bx, by] = center(b);
    return { d: Math.hypot(bx - ax, by - ay), n: pitch(gears[a].teeth) + pitch(gears[b].teeth) };
  });
  // d = k · n + Spiel für alle Paare mit demselben k und demselben Spiel
  const [p, q] = [spans[0], spans[2]];
  const k = (p.d - q.d) / (p.n - q.n);
  const play = p.d - k * p.n;
  for (const s of spans) assert.ok(Math.abs(s.d - (k * s.n + play)) < 0.01, `Abstand ${s.d}`);
});
