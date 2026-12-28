// Flieger „abschicken“ (2026-12-01): node scripts/icons-kiez/flieger.mjs schreibt flieger_new.txt (Zeilen für
// klartextSvgs.ts und svgs.ts) und flieger.png (Vorschau neben dem Teilen-Flieger).
// Daria: „Können wir das Flugzeug hier etwas ändern, damit es sich vom anderen ‚Post weiterschicken‘ unterscheidet?“
// Der Teilen-Flieger (`send`) fliegt schräg zu jemandem hin. Der Abschick-Flieger steigt senkrecht auf, eine kleine
// Schleife unter dem Heck zeigt den Start. Darias Linie: Umriss als eine Linie, Falz als zweite, Ecken eng gerundet,
// je Kante höchstens eine Abweichung, nicht spiegelgleich (Icons_zeichnen.md).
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
const line = (pts, g = [0.3, 0.5], dev = 0) => { let d = `M${f(pts[0][0])} ${f(pts[0][1])}`; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i]; const ch = sub(b, a); const n = perp(unit(ch)); const h1 = add(add(a, mul(ch, g[0])), mul(n, dev)), h2 = add(sub(b, mul(ch, g[1])), mul(n, dev)); d += `C${f(h1[0])} ${f(h1[1])} ${f(h2[0])} ${f(h2[1])} ${f(b[0])} ${f(b[1])}`; } return d; };

// Feld 35 × 35. Nase oben in der Mitte, Flügelspitzen unten links und rechts, Heckkerbe dazwischen. Der Flieger
// steht leicht schief (Nase 0,6 nach rechts), die rechte Tragfläche ist ein wenig breiter als die linke.
const nose = [18.1, 1.2], wingL = [4.6, 23.6], tail = [18.0, 19.2], wingR = [31.6, 24.4];
const outer = outline([nose, wingR, tail, wingL],
  [{ grip: [0.3, 0.5], dev: [0.55, 0.22] }, { grip: [0.5, 0.3] }, { grip: [0.35, 0.3] }, { grip: [0.5, 0.3], dev: [0.4, -0.2] }],
  [0.55, 0.5, 0.4, 0.5]);
// Falz von der Nase zur Heckkerbe, endet mit Luft vor beiden Linien
const fold = line([[18.0, 3.6], [17.4, 11.0], [17.9, 17.4]], [0.3, 0.5], 0.25);
// Startschleife unter dem Heck: eine kleine Schlaufe, die nach links unten ausläuft
const trail = 'M20.4 27.2C21.9 29.4 19.6 32.4 16.6 31.6C13.4 30.7 14.3 27.2 17.2 28.1C19.4 28.8 18.6 32.6 12.2 33.4';
const paths = `<path d="${outer}"/><path d="${fold}"/><path d="${trail}"/>`;
const vb = '-1.09 -1.09 37.19 37.19';
const klartext = `klartextSvgs.submit = make('${vb}', '${paths}');`;
const figma = `  submit: {\n    width: 35,\n    height: 35,\n    svg: (c) =>\n      \`<svg width="35" height="35" viewBox="0 0 35 35" fill="none" xmlns="http://www.w3.org/2000/svg"><g stroke="\${c}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${paths}</g></svg>\`,\n  },`;
fs.writeFileSync('scripts/icons-kiez/flieger_new.txt', klartext + '\n\n' + figma + '\n');

// Vorschau: Teilen-Flieger (send) und Abschick-Flieger bei 14 und 20 pt, Strich 1,5 pt, hell und dunkel, dazu die Pille
const src = fs.readFileSync('packages/ui/components/icons/klartextSvgs.ts', 'utf8');
const sendPaths = src.match(/'send': make\('[^']+', '([^']+)'\)/)[1];
const svg = (p, h, col) => { const unit = 35 / h; const s = 1.5 * unit, pad = 2 * unit; return `<svg xmlns="http://www.w3.org/2000/svg" width="${h + 4}" height="${h + 4}" viewBox="${-1.09 - pad} ${-1.09 - pad} ${37.19 + 2 * pad} ${37.19 + 2 * pad}" fill="none"><g stroke="${col}" stroke-width="${s}" stroke-linecap="round" stroke-linejoin="round">${p}</g></svg>`; };
const block = (bg, col, pill, txt) => `<div style="background:${bg};color:${col};padding:20px 28px;font:13px sans-serif;display:flex;gap:28px;align-items:center">
  <div>Teilen (send)<br>${svg(sendPaths, 14 * 1.5, col)} ${svg(sendPaths, 20 * 1.5, col)} ${svg(sendPaths, 60, col)}</div>
  <div>Abschicken (submit)<br>${svg(paths, 14 * 1.5, col)} ${svg(paths, 20 * 1.5, col)} ${svg(paths, 60, col)}</div>
  <div style="background:${pill};color:${txt};border-radius:28px;padding:12px 22px;display:flex;gap:18px;align-items:center;font-size:17px">Antworten oder ergänzen … <span style="width:30px;display:inline-block">${svg(src.match(/'camera': make\('[^']+', '([^']+)'\)/)[1].replace(/<path/g, '<path transform="translate(-10 -4) scale(0.64)"'), 20 * 1.5, col)}</span>${svg(paths, 20 * 1.5, col)}</div></div>`;
const html = `<html><body style="margin:0">${block('#EDEDE8', '#161617', '#F6F6F2', '#8a8a86')}${block('#161617', '#EEE0C9', '#2a2a26', '#8a8a86')}</body></html>`;
fs.writeFileSync('scripts/icons-kiez/flieger.html', html);
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 900, height: 300 }, deviceScaleFactor: 2 });
await p.goto('file://' + process.cwd() + '/scripts/icons-kiez/flieger.html'); await p.screenshot({ path: 'scripts/icons-kiez/flieger.png', fullPage: true }); await b.close();
console.log('ok');
