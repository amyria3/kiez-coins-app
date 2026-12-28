// Stift-Icon (2026-12-01): node scripts/icons-kiez/stift.mjs schreibt stift_new.txt (Zeile für klartextSvgs.ts) und stift.png (Vorschau).
// Stift in Darias Linie: Sechseck aus Körper und Spitze, eine Innenlinie am Spitzenansatz. Gerade Kanten als
// ein Segment mit ungleichen Griffen, je Seite höchstens eine deutliche Abweichung, Ecken eng gerundet.
import fs from 'fs';
import { chromium } from 'playwright';
const f = (n) => (Math.round(n * 100) / 100).toString();
// Stift-Koordinaten: u entlang der Achse (0 = Spitze), v quer. Achse 45° von unten links nach oben rechts.
const T = [5.2, 18.8], ANG = -Math.PI / 4; // Spitze, Richtung
const W = 2.6, TIP = 4.6, LEN = 19.4, R = 0.55;
const P = (u, v) => [T[0] + u * Math.cos(ANG) - v * Math.sin(ANG), T[1] + u * Math.sin(ANG) + v * Math.cos(ANG)];
// Umriss gegen den Uhrzeigersinn: Spitze, obere Spitzenkante, obere Körperkante, Ende, untere Körperkante, untere Spitzenkante
const verts = [P(0, 0), P(TIP, -W), P(LEN, -W), P(LEN, W), P(TIP, W)];
// Abweichung je Kante: [Lage 0..1, Stärke (+ nach außen), Breite]; Griffe: [a, b] Anteile der Sehne
const edges = [
  { grip: [0.3, 0.5], dev: null }, // Spitze oben
  { grip: [0.45, 0.22], dev: [0.62, 0.2, 0.35] }, // Körper oben: Delle
  { grip: [0.3, 0.3], dev: null }, // Ende
  { grip: [0.25, 0.48], dev: [0.35, -0.16, 0.3] }, // Körper unten: Beule nach außen
  { grip: [0.5, 0.3], dev: null }, // Spitze unten
];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], add = (a, b) => [a[0] + b[0], a[1] + b[1]], mul = (a, k) => [a[0] * k, a[1] * k];
const len = (a) => Math.hypot(a[0], a[1]), unit = (a) => mul(a, 1 / len(a)), perp = (a) => [-a[1], a[0]];
// Ecken eng runden: jede Ecke wird durch zwei Punkte im Abstand R ersetzt, dazwischen ein kleiner Bogen
const n = verts.length; let d = ''; const pieces = [];
for (let i = 0; i < n; i++) {
  const a = verts[i], b = verts[(i + 1) % n], c = verts[(i + 2) % n];
  const ab = unit(sub(b, a)), bc = unit(sub(c, b));
  const start = add(a, mul(ab, R)), end = sub(b, mul(ab, R)); // Kante zwischen den Rundungen
  const e = edges[i]; const chord = sub(end, start); const L = len(chord); const nrm = perp(ab);
  // Griffe entlang der Sehne, die Abweichung als Versatz quer (Delle/Beule an einer Stelle: Griffe dorthin ziehen)
  let h1 = add(start, mul(chord, e.grip[0])), h2 = sub(end, mul(chord, e.grip[1]));
  if (e.dev) {
    const [pos, amt] = e.dev; const q = mul(nrm, amt);
    // Zwei Segmente: bis zur Stelle und danach, damit die Abweichung örtlich bleibt
    const mid = add(add(start, mul(chord, pos)), q);
    // Griffe an der Stelle in einer Linie mit der Sehne, damit kein Knick entsteht
    const h1a = add(start, mul(chord, pos * e.grip[0] * 1.6)), h2a = sub(mid, mul(chord, pos * 0.45));
    const h1b = add(mid, mul(chord, (1 - pos) * 0.45)), h2b = sub(end, mul(chord, (1 - pos) * e.grip[1] * 1.6));
    pieces.push([start, h1a, h2a, mid], [mid, h1b, h2b, end]);
  } else pieces.push([start, h1, h2, end]);
  // Rundung an b: Viertelbogen-Näherung mit kappa
  const next = add(b, mul(bc, R)); const k = 0.55;
  pieces.push([end, add(end, mul(ab, R * k)), sub(next, mul(bc, R * k)), next]);
}
d = `M${f(pieces[0][0][0])} ${f(pieces[0][0][1])}` + pieces.map(([, h1, h2, p]) => `C${f(h1[0])} ${f(h1[1])} ${f(h2[0])} ${f(h2[1])} ${f(p[0])} ${f(p[1])}`).join('') + 'Z';
// Innenlinie am Spitzenansatz, etwas kürzer als die Breite (Luft zur Außenlinie), leicht schräg
const l1 = P(TIP + 0.2, -W + 0.9), l2 = P(TIP - 0.05, W - 0.9);
const line = `M${f(l1[0])} ${f(l1[1])}C${f(l1[0] + (l2[0] - l1[0]) * 0.3 - 0.08)} ${f(l1[1] + (l2[1] - l1[1]) * 0.3 - 0.08)} ${f(l1[0] + (l2[0] - l1[0]) * 0.65)} ${f(l1[1] + (l2[1] - l1[1]) * 0.65)} ${f(l2[0])} ${f(l2[1])}`;
const paths = `<path d="${d}"/><path d="${line}"/>`;
fs.writeFileSync('stift_new.txt', `klartextSvgs.pencil = make('-2 -2 28 28', '${paths}');`);
// Vorschau neben den drei Punkten, im runden Knopf 34 (Icon size 14 → 21 px hoch), hell und dunkel, und groß
const svg = (inner, px, c, vb = [-2, -2, 28, 28]) => { const unit = vb[3] / px; const pad = 2.2 * unit; return `<svg width="${px + 4.4}" height="${px + 4.4}" viewBox="${vb[0] - pad} ${vb[1] - pad} ${vb[2] + 2 * pad} ${vb[3] + 2 * pad}" fill="none"><g stroke="${c}" stroke-width="${1.5 * unit}" stroke-linecap="round" stroke-linejoin="round">${inner}</g></svg>`; };
const moreSrc = fs.readFileSync(new URL('../../packages/ui/components/icons/klartextSvgs.ts', import.meta.url), 'utf8').match(/klartextSvgs\.more = make\('[^']+', '([^']+)'\)/)[1];
const btn = (inner, bg, c, ring) => `<span style="display:inline-flex;width:34px;height:34px;border-radius:17px;background:${bg};border:1px solid ${ring};align-items:center;justify-content:center;margin:6px">${svg(inner, 21, c)}</span>`;
const card = (bg, c, ring, label) => `<div style="background:${bg};padding:16px 20px;border-radius:14px;margin:10px 0;color:${c};font-family:sans-serif"><div style="font-size:13px;opacity:.6">${label}</div>${btn(moreSrc, 'transparent', c, ring)}${btn(paths, 'transparent', c, ring)}${btn(paths, c, bg, c)} <span style="vertical-align:middle">${svg(paths, 16, c)} ${svg(paths, 24, c)} ${svg(paths, 36, c)}</span></div>`;
const html = `<html><body style="margin:20px;background:#9a9a9a">${card('#161617', '#EEE0C9', '#3a3a3c', 'dunkel')}${card('#EDEDE8', '#161617', '#c9c9c4', 'hell')}<div style="background:#EDEDE8;padding:20px;border-radius:14px">${svg(paths, 240, '#161617')} ${svg(moreSrc, 240, '#161617')}</div></body></html>`;
fs.writeFileSync('stift.html', html);
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 620, height: 560 }, deviceScaleFactor: 2 });
await p.goto('file://' + process.cwd() + '/stift.html'); await p.screenshot({ path: 'stift.png' }); await b.close();
console.log(d.length, 'Zeichen');
