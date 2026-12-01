// Edenstein als Linie für den Kiez-Look Klartext (2026-12-01). Drei Steine nach den Figma-Diamanten 1–3: Außenkante
// eine geschlossene Linie, zwei Facettenlinien, die mit Luft vor der Außenkante enden. Ungleiche Griffe, je Seite eine
// Abweichung, Ecken eng gerundet (Icons_zeichnen.md). Zeichenfläche 20 × 35.
import fs from 'fs';
import pkg from '/opt/node-tools/node_modules/playwright/index.js';
const { chromium } = pkg;
const f = (n) => (Math.round(n * 100) / 100).toString();
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], add = (a, b) => [a[0] + b[0], a[1] + b[1]], mul = (a, k) => [a[0] * k, a[1] * k];
const len = (a) => Math.hypot(a[0], a[1]), unit = (a) => mul(a, 1 / len(a)), perp = (a) => [-a[1], a[0]];
function outline(verts, edges, radii) {
  const n = verts.length; const pieces = [];
  for (let i = 0; i < n; i++) {
    const a = verts[i], b = verts[(i + 1) % n], c = verts[(i + 2) % n];
    const ab = unit(sub(b, a)), bc = unit(sub(c, b));
    const ra = radii[i], rb = radii[(i + 1) % n];
    const start = add(a, mul(ab, ra)), end = sub(b, mul(ab, rb));
    const e = edges[i] ?? { grip: [0.35, 0.35] }; const chord = sub(end, start); const nrm = perp(ab);
    if (e.dev) {
      const [pos, amt] = e.dev; const mid = add(add(start, mul(chord, pos)), mul(nrm, amt));
      pieces.push([start, add(start, mul(chord, pos * e.grip[0] * 1.6)), sub(mid, mul(chord, pos * 0.45)), mid]);
      pieces.push([mid, add(mid, mul(chord, (1 - pos) * 0.45)), sub(end, mul(chord, (1 - pos) * e.grip[1] * 1.6)), end]);
    } else pieces.push([start, add(start, mul(chord, e.grip[0])), sub(end, mul(chord, e.grip[1])), end]);
    const next = add(b, mul(bc, rb)); const k = 0.55;
    pieces.push([end, add(end, mul(ab, rb * k)), sub(next, mul(bc, rb * k)), next]);
  }
  return `M${f(pieces[0][0][0])} ${f(pieces[0][0][1])}` + pieces.map(([, h1, h2, p]) => `C${f(h1[0])} ${f(h1[1])} ${f(h2[0])} ${f(h2[1])} ${f(p[0])} ${f(p[1])}`).join('') + 'Z';
}
// offene Linie aus Punkten, mit Griffen und optionaler Abweichung
const line = (pts, g = [0.3, 0.5], dev = 0) => { let d = `M${f(pts[0][0])} ${f(pts[0][1])}`; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i]; const ch = sub(b, a); const n = perp(unit(ch)); const h1 = add(add(a, mul(ch, g[0])), mul(n, dev)), h2 = add(sub(b, mul(ch, g[1])), mul(n, dev)); d += `C${f(h1[0])} ${f(h1[1])} ${f(h2[0])} ${f(h2[1])} ${f(b[0])} ${f(b[1])}`; } return d; };
const G = { grip: [0.3, 0.5] }, G2 = { grip: [0.5, 0.25] };
// Stein 1: breit, Spitze links der Mitte, Riss von der Spitze nach unten links, Querlinie im unteren Drittel
const s1 = outline([[8.3, 0.6], [15.4, 9.2], [17.6, 22.4], [13.2, 31.6], [9.0, 34.2], [4.2, 29.4], [1.2, 17.6], [3.6, 8.0]],
  [{ grip: [0.3, 0.5], dev: [0.55, 0.16] }, G2, G, { grip: [0.4, 0.3], dev: [0.45, -0.16] }, G, { grip: [0.3, 0.5], dev: [0.6, 0.16] }, G2, G],
  [0.3, 0.45, 0.5, 0.4, 0.35, 0.4, 0.5, 0.45]);
const s1a = line([[7.9, 3.2], [6.6, 10.4], [4.4, 15.8]], [0.3, 0.5], 0.2);
const s1b = line([[4.0, 20.8], [10.2, 20.2], [15.2, 19.3]], [0.5, 0.25], -0.15);
// Stein 2: schlank und hoch, Spitze rechts, Riss rechts oben, Querlinie bei 60 %, kurze Senkrechte darunter
const s2 = outline([[10.6, 0.6], [16.2, 11.0], [17.0, 24.0], [12.4, 32.8], [8.4, 34.4], [3.8, 27.6], [2.4, 14.4], [5.2, 6.4]],
  [G, { grip: [0.5, 0.25], dev: [0.4, -0.16] }, G, G2, { grip: [0.3, 0.5], dev: [0.5, 0.16] }, G, { grip: [0.5, 0.3], dev: [0.55, 0.16] }, G2],
  [0.3, 0.45, 0.5, 0.4, 0.35, 0.45, 0.5, 0.4]);
const s2a = line([[11.2, 3.4], [13.4, 9.6], [12.6, 16.8]], [0.3, 0.5], -0.2);
const s2b = line([[4.8, 21.2], [14.4, 20.0]], [0.4, 0.3], 0.15);
const s2c = line([[9.4, 22.6], [9.0, 30.8]], [0.3, 0.5], 0.15);
// Stein 3: gedrungen, Spitze mittig, Riss von der Spitze bis zur Mitte, lange schräge Facette unten
const s3 = outline([[9.6, 0.6], [16.4, 8.8], [18.0, 21.0], [14.6, 31.0], [9.4, 34.4], [4.4, 30.6], [1.6, 19.6], [3.0, 8.6]],
  [{ grip: [0.5, 0.25], dev: [0.5, 0.16] }, G, { grip: [0.3, 0.5], dev: [0.45, -0.16] }, G2, G, { grip: [0.4, 0.3], dev: [0.5, 0.16] }, G, G2],
  [0.3, 0.45, 0.5, 0.4, 0.35, 0.4, 0.5, 0.45]);
const s3a = line([[9.4, 3.2], [8.6, 10.8], [9.8, 17.0]], [0.3, 0.5], 0.2);
const s3b = line([[4.2, 24.4], [9.6, 21.6], [15.4, 22.2]], [0.5, 0.25], -0.15);
const stones = [[s1, s1a, s1b], [s2, s2a, s2b, s2c], [s3, s3a, s3b]];
const vb = [0, 0, 20, 35];
const make = (paths) => `make('${vb.join(' ')}', '${paths.map((d) => `<path d="${d}"/>`).join('')}')`;
fs.writeFileSync('kristall_new.txt', stones.map((p, i) => `  ${i + 1}: ${make(p)},`).join('\n'));
const svg = (paths, h, col, sw = 1.5) => { const u = vb[3] / h; const pad = 1.6 * u; const w = (vb[2] / vb[3]) * h; return `<svg width="${w + 3.2}" height="${h + 3.2}" viewBox="${vb[0] - pad} ${vb[1] - pad} ${vb[2] + 2 * pad} ${vb[3] + 2 * pad}" fill="none"><g stroke="${col}" stroke-width="${sw * u}" stroke-linecap="round" stroke-linejoin="round">${paths.map((d) => `<path d="${d}"/>`).join('')}</g></svg>`; };
const row = (bg, col) => `<div style="background:${bg};padding:16px 20px;border-radius:14px;margin:8px 0;display:flex;gap:28px;align-items:flex-end;font-family:sans-serif;color:${col}">${stones.map((p) => `<span>${svg(p, 40, col)} <b style="font-size:22px;vertical-align:top">12</b></span>`).join('')}<span style="margin-left:30px">${stones.map((p) => svg(p, 24, col)).join(' ')}</span><span style="margin-left:30px">${stones.map((p) => svg(p, 160, col)).join(' ')}</span></div>`;
fs.writeFileSync('kristall.html', `<html><body style="margin:20px;background:#9a9a9a">${row('#161617', '#EEE0C9')}${row('#EDEDE8', '#161617')}</body></html>`);
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1100, height: 460 }, deviceScaleFactor: 2 });
await p.goto('file://' + process.cwd() + '/kristall.html'); await p.screenshot({ path: 'kristall.png' }); await b.close();
console.log('ok');
