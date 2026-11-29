// Die sechs gesetzten Motive. Jedes in einem 100 × 100 Feld. kind: front (geschlossen, im Zustand gefüllt), back (geschlossen, verdeckt), line (offen), cut (Linie, im Zustand in BG), fill (Stern, im Zustand ausgespart)
export const BG = '#161617', INK = '#EEE0C9', PINK = '#FFB2E5', LILA = '#9A9AF5';
export const star = (cx, cy, r) => { const s = r * 0.32; return `M${cx} ${cy - r} Q${cx + s * 0.2} ${cy - s} ${cx + r} ${cy} Q${cx + s * 0.2} ${cy + s} ${cx} ${cy + r} Q${cx - s * 0.2} ${cy + s} ${cx - r} ${cy} Q${cx - s * 0.2} ${cy - s} ${cx} ${cy - r} Z`; };
export const rrect = (x, y, w, h, r) => `M${x + r} ${y} H${x + w - r} a${r} ${r} 0 0 1 ${r} ${r} V${y + h - r} a${r} ${r} 0 0 1 -${r} ${r} H${x + r} a${r} ${r} 0 0 1 -${r} -${r} V${y + r} a${r} ${r} 0 0 1 ${r} -${r} Z`;
export const circle = (cx, cy, r) => `M${cx - r} ${cy} a${r} ${r} 0 1 0 ${2 * r} 0 a${r} ${r} 0 1 0 -${2 * r} 0 Z`;
export const heartB = (cx, cy, s) => { const r = s * 0.55; return `M${cx} ${cy + s * 1.05} C${cx - s * 0.55} ${cy + s * 0.55} ${cx - s * 1.1} ${cy + s * 0.1} ${cx - s * 1.1} ${cy - s * 0.35} A${r} ${r} 0 0 1 ${cx} ${cy - s * 0.35} A${r} ${r} 0 0 1 ${cx + s * 1.1} ${cy - s * 0.35} C${cx + s * 1.1} ${cy + s * 0.1} ${cx + s * 0.55} ${cy + s * 0.55} ${cx} ${cy + s * 1.05} Z`; };
export const motifs = {
  feed: [[heartB(40, 44, 24), 'back'], [heartB(62, 56, 24), 'front'], [star(62, 54, 8), 'fill']],
  message: [[rrect(16, 30, 68, 46, 6), 'front'], ['M18 34 L50 58 L82 34', 'cut'], [star(50, 20, 6), 'fill']],
  calendar: [[rrect(18, 24, 64, 58, 7), 'front'], ['M18 42 H82', 'cut'], ['M34 14 V32', 'line'], ['M66 14 V32', 'line'], [star(50, 62, 9), 'fill']],
  crown: [['M24 74 L17 40 Q16 33 22 36 L34 50 Q37 53 39 49 L47 26 Q50 20 53 26 L61 49 Q63 53 66 50 L78 36 Q84 33 83 40 L76 74 Z', 'front'], ['M24 74 H76', 'line'], [star(50, 60, 7), 'fill']],
  burger: [['M24 34 H76', 'line'], ['M24 50 H76', 'line'], ['M24 66 H60', 'line'], [star(76, 66, 6), 'fill']],
  camera: [[rrect(14, 32, 72, 50, 7), 'front'], ['M28 32 V22 H48 V32', 'line'], [circle(50, 57, 15), 'cut'], [star(44, 51, 5), 'fill']],
};
export const defs = `<defs><filter id="chalk" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="3" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="1.8" xChannelSelector="R" yChannelSelector="G" result="d"/><feTurbulence type="fractalNoise" baseFrequency="1.3" numOctaves="1" seed="7" result="g"/><feColorMatrix in="g" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 1.3 -0.12" result="ga"/><feComposite in="d" in2="ga" operator="in"/></filter><filter id="edge" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="3" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="1.8" xChannelSelector="R" yChannelSelector="G"/></filter></defs>`;
// Pfade eines Motivs als <g>. lwUnits = Linienstärke in Feld-Einheiten. withStars: Sterne zeichnen. fit: {s, dx, dy} verschiebt und skaliert das Motiv im Feld.
export function paths(name, { lwUnits, lwBar = lwUnits, filled = false, ink = INK, bg = BG, withStars = true, fit = null }) {
  const sw = `stroke-width="${lwUnits}" stroke-linecap="round" stroke-linejoin="round"`;
  const swBar = `stroke-width="${lwBar}" stroke-linecap="round" stroke-linejoin="round"`;
  const inner = motifs[name].map(([d, kind]) => {
    if (kind === 'fill') return withStars ? `<path d="${d}" fill="${filled ? bg : ink}"/>` : '';
    if (kind === 'front') return `<path d="${d}" fill="${filled ? ink : bg}" stroke="${ink}" ${sw}/>`;
    if (kind === 'back') return `<path d="${d}" fill="${bg}" stroke="${ink}" ${sw}/>`;
    if (kind === 'cut') return `<path d="${d}" fill="none" stroke="${filled ? bg : ink}" ${sw}/>`;
    return `<path d="${d}" fill="none" stroke="${ink}" ${swBar}/>`;
  }).join('');
  const t = fit ? `transform="translate(${fit.dx} ${fit.dy}) scale(${fit.s})"` : '';
  return `<g ${t}>${inner}</g>`;
}
