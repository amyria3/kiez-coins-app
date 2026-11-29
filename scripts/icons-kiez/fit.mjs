// Misst jedes Motiv (Box und Tinte) und berechnet die Einpassung: gleiche Tinte je Motiv, Deckel durch Keyline.
// Braucht Playwright (npx playwright install chromium). Schreibt fit.json; danach node scripts/icons-kiez/gen.mjs.
import fs from 'fs';
import { chromium } from 'playwright';
import { motifs, paths, BG, INK } from './kiez.mjs';
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 800, height: 800 } });
const names = Object.keys(motifs);
// Linie 1/12 des Felds (100) = 8.33 Einheiten, wie in der Leiste; Tinte zählt mit Linie, ohne Sterne
const html = names.map((n) => `<svg id="${n}" width="400" height="400" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">${paths(n, { lwUnits: 100 / 12, withStars: false, filled: true, ink: '#fff', bg: '#000' })}</svg>`).join('');
await p.setContent(`<html><body style="background:#000;margin:0">${html}</body></html>`);
const res = await p.evaluate(async (names) => {
  const out = {};
  for (const n of names) {
    const svg = document.getElementById(n);
    // Box inkl. Linie: getBBox der Pfade plus halbe Linie
    const bb = svg.getBBox(); const lw = 100 / 12;
    const box = { x: bb.x - lw / 2, y: bb.y - lw / 2, w: bb.width + lw, h: bb.height + lw };
    // Tinte: in Canvas zeichnen, weiße Pixel zählen
    const img = new Image(); const s = new XMLSerializer().serializeToString(svg);
    img.src = 'data:image/svg+xml;base64,' + btoa(s); await img.decode();
    const c = document.createElement('canvas'); c.width = 400; c.height = 400; const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0); const d = ctx.getImageData(0, 0, 400, 400).data; let ink = 0;
    for (let i = 0; i < d.length; i += 4) ink += d[i] / 255;
    out[n] = { box, ink: ink / 16 }; // in Feld-Einheiten² (400 px = 100 Einheiten → 16 px² je Einheit²)
  }
  return out;
}, names);
await b.close();
// Keyline im 100er-Feld (Material 24: Quadrat 18, breit 20×16, hoch 16×20) → 75, 83×67, 67×83
function keyline(box) { const a = box.w / box.h; if (a > 1.15) return [83.3, 66.7]; if (a < 0.87) return [66.7, 83.3]; return [75, 75]; }
const target = Math.min(...names.map((n) => res[n].ink)); // gleiche Tinte: alle auf das sparsamste Motiv? nein, auf den Median
const inks = names.map((n) => res[n].ink).sort((a, b) => a - b); const median = inks[Math.floor(inks.length / 2)];
const fits = {};
for (const n of names) {
  const { box, ink } = res[n]; const [kw, kh] = keyline(box);
  let s = Math.sqrt(median / ink); // Tinte skaliert mit s² (Linie skaliert mit, Linie wird nachher konstant gesetzt, Näherung)
  const cap = Math.min(kw / box.w, kh / box.h);
  if (s > cap) s = cap;
  const w = box.w * s, h = box.h * s;
  fits[n] = { s, dx: 50 - (box.x + box.w / 2) * s, dy: 50 - (box.y + box.h / 2) * s, w, h, ink, box, keyline: [kw, kh] };
}
fs.writeFileSync('fit.json', JSON.stringify({ median, fits }, null, 1));
for (const n of names) { const f = fits[n]; console.log(n.padEnd(9), 'Box', f.box.w.toFixed(0) + '×' + f.box.h.toFixed(0), 'Tinte', f.ink.toFixed(0), 'Keyline', f.keyline.join('×'), 's', f.s.toFixed(2), '→', f.w.toFixed(0) + '×' + f.h.toFixed(0)); }
console.log('Median Tinte', median.toFixed(0));
