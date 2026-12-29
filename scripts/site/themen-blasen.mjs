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

if (import.meta.url === `file://${process.argv[1]}`) blasen.forEach((b, i) => { const d = pfad(b); console.log(`  --hand-blase-${i + 1}: ${uri(d, 'none')};`); console.log(`  --hand-blase-${i + 1}-senf: ${uri(d, '#F0D266', pfad(b.slice(0, -2)))};`); });
