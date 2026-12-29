// Erzeugt die Variablen --hand-blase-1..3(-senf) in seite.css: node scripts/site/themen-blasen.mjs, Ausgabe dort einsetzen.
// Themen-Blasen, Punkt für Punkt gesetzt (Icons_zeichnen.md: „Zeichnen, nicht erzeugen“): wenige Knoten, jede Blase eigene
// Form, der Strich läuft am Ende ein Stück über den Anfang wie ein gezogener Stift. Glättung nur als Catmull-Rom zwischen
// den gesetzten Punkten.
export const blasen = [
  // Ei, links breiter, rechts schmaler
  [[56, 11], [104, 4], [150, 8], [182, 22], [197, 45], [190, 70], [164, 88], [120, 98], [72, 97], [32, 87], [7, 67], [3, 42], [18, 21], [44, 10], [70, 4], [92, 5], [104, 9]],
  // schief: links tiefer, rechts höher, oben flacher
  [[120, 9], [160, 6], [188, 18], [199, 38], [192, 62], [166, 82], [120, 95], [70, 99], [30, 93], [6, 76], [2, 55], [14, 34], [42, 18], [84, 8], [118, 4], [140, 5], [152, 11]],
  // runder, unten voller, rechts tief ausgebaucht
  [[80, 8], [128, 3], [168, 10], [192, 30], [197, 58], [182, 82], [146, 96], [100, 100], [56, 96], [22, 82], [4, 60], [6, 34], [26, 15], [58, 5], [88, 2], [108, 4], [118, 9]],
];
// Hand wie hand() aus Icons_zeichnen.md: die Linie in kurze Stücke teilen; an jedem Stück springt der seitliche Versatz
// mit kleiner Wahrscheinlichkeit, sonst klingt er ab. So entstehen gerade Strecken mit kleinen Sprüngen, kein Zittern.
// (Maria, 2026-12-29: „mehr wie die wackelige Hand“)
function zufall(saat) { let x = saat; return () => { x = (x * 16807) % 2147483647; return (x - 1) / 2147483646; }; }
function kurve(pts, t) {
  const n = pts.length - 1, i = Math.min(n - 1, Math.floor(t * n)), u = t * n - i;
  const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n, i + 2)];
  return [0, 1].map((k) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * u + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * u * u + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * u * u * u));
}
export function hand(pts, saat, { schritt = 3, rate = 0.16, staerke = 1.1, abklingen = 0.9 } = {}) {
  const r = zufall(saat), m = 400, dicht = [];
  for (let j = 0; j <= m; j++) dicht.push(kurve(pts, j / m));
  const aus = [dicht[0]];
  let weg = 0, v = 0;
  for (let j = 1; j < dicht.length; j++) {
    weg += Math.hypot(dicht[j][0] - dicht[j - 1][0], dicht[j][1] - dicht[j - 1][1]);
    if (weg < schritt && j < dicht.length - 1) continue;
    weg = 0;
    if (r() < rate) v = Math.max(-staerke * 1.4, Math.min(staerke * 1.4, v + (r() - 0.5) * 2 * staerke));
    else v *= abklingen;
    const a = dicht[Math.max(0, j - 1)], b = dicht[Math.min(dicht.length - 1, j + 1)], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = -(b[1] - a[1]) / len, ny = (b[0] - a[0]) / len;
    const ende = j >= dicht.length - 3;
    aus.push([+(dicht[j][0] + (ende ? 0 : nx * v)).toFixed(2), +(dicht[j][1] + (ende ? 0 : ny * v)).toFixed(2)]);
  }
  return aus;
}
export function linie(pts) { let d = `M${pts[0].join(' ')}`; for (const p of pts.slice(1)) d += `L${p.join(' ')}`; return d; }
export function pfad(pts) {
  let d = `M${pts[0].join(' ')}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${c1.map((v) => v.toFixed(1)).join(' ')} ${c2.map((v) => v.toFixed(1)).join(' ')} ${p2.join(' ')}`;
  }
  return d;
}
export function uri(d, fill, flaeche) {
  const unter = flaeche ? `<path d='${flaeche}Z' fill='${fill}'/>` : '';
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='-2 -2 204 104' preserveAspectRatio='none'>${unter}<path d='${d}' fill='none' stroke='#0D0E19' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round' vector-effect='non-scaling-stroke'/></svg>`;
  return `url("data:image/svg+xml,${svg.replace(/#/g, '%23').replace(/</g, '%3C').replace(/>/g, '%3E')}")`;
}

if (import.meta.url === `file://${process.argv[1]}`) blasen.forEach((b, i) => { const h = hand(b, 7 + i * 13); const d = linie(h); console.log(`  --hand-blase-${i + 1}: ${uri(d, 'none')};`); console.log(`  --hand-blase-${i + 1}-senf: ${uri(d, '#F0D266', d)};`); });
