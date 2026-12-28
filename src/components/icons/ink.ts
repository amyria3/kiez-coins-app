/**
 * Waagerechte Ausdehnung der Zeichnung in einem SVG, in Einheiten seiner viewBox. Für Knöpfe am Rand einer Spalte:
 * Manche Icons haben Luft auf ihrer Zeichenfläche (der Stift nutzt 19 von 35 Einheiten), dann zählt die Zeichnung,
 * nicht die Fläche (UX_UI_Regeln „Ausrichten“, Maria, 2026-12-28). Liest Pfade (alle Befehle, absolut und relativ),
 * Strichstärke und viewBox. Bögen zählen mit ihrem weitesten Punkt, Kurven mit ihren Kontrollpunkten: Die Grenze
 * liegt so höchstens etwas außerhalb der Zeichnung, nie innerhalb. Ohne lesbare viewBox `undefined`.
 */
export function inkSpan(xml: string): { minX: number; maxX: number; vbX: number; vbW: number } | undefined {
  const vb = /viewBox="([^"]+)"/.exec(xml)?.[1].split(/[\s,]+/).map(Number);
  if (!vb || vb.length !== 4 || vb.some((n) => !Number.isFinite(n))) return undefined;
  const strokes = [...xml.matchAll(/stroke-width="([\d.]+)"/g)].map((m) => Number(m[1]));
  const half = (/stroke="(?!none)/.test(xml) && strokes.length ? Math.max(...strokes) : 0) / 2;
  let min = Infinity;
  let max = -Infinity;
  const add = (x: number, r = 0) => {
    min = Math.min(min, x - r - half);
    max = Math.max(max, x + r + half);
  };
  for (const [, d] of xml.matchAll(/\sd="([^"]+)"/g)) {
    const tokens = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/g) ?? [];
    let i = 0;
    let cmd = '';
    let x = 0;
    let y = 0;
    let sx = 0;
    let sy = 0;
    const num = () => Number(tokens[i++]);
    while (i < tokens.length) {
      if (/[a-zA-Z]/.test(tokens[i])) cmd = tokens[i++];
      const rel = cmd === cmd.toLowerCase();
      const c = cmd.toUpperCase();
      if (c === 'Z') {
        x = sx;
        y = sy;
        continue;
      }
      const ox = rel ? x : 0;
      const oy = rel ? y : 0;
      const startX = x;
      if (c === 'H') {
        x = ox + num();
        add(x);
      } else if (c === 'V') {
        y = oy + num();
      } else if (c === 'A') {
        const rx = Math.abs(num());
        const ry = Math.abs(num());
        const rot = num();
        const large = num();
        const sweep = num();
        const nx = ox + num();
        const ny = oy + num();
        add(x);
        add(nx);
        for (const ex of arcXExtremes(x, y, rx, ry, rot, large, sweep, nx, ny)) add(ex);
        x = nx;
        y = ny;
      } else {
        const pairs = c === 'C' ? 3 : c === 'S' || c === 'Q' ? 2 : 1;
        const xs: number[] = [];
        for (let p = 0; p < pairs; p++) {
          const px = ox + num();
          const py = oy + num();
          xs.push(px);
          if (p === pairs - 1) {
            x = px;
            y = py;
          }
        }
        // Kubische Kurve: ihre waagerechten Extreme statt der Kontrollpunkte; sonst die Punkte selbst (Grenze außen)
        if (c === 'C') for (const ex of cubicXExtremes(startX, xs[0], xs[1], xs[2])) add(ex);
        else for (const px of xs) add(px);
        if (c === 'M') {
          sx = x;
          sy = y;
          cmd = rel ? 'l' : 'L';
        }
      }
      if (!Number.isFinite(x)) return undefined;
    }
  }
  if (!Number.isFinite(min)) return undefined;
  return { minX: Math.max(min, vb[0]), maxX: Math.min(max, vb[0] + vb[2]), vbX: vb[0], vbW: vb[2] };
}

/** Linkester und rechtester Punkt eines Bogens, wenn er dorthin reicht (SVG-Bogen nach Mittelpunkt umgerechnet, SVG 1.1 F.6.5) */
function arcXExtremes(x1: number, y1: number, rx: number, ry: number, rotDeg: number, large: number, sweep: number, x2: number, y2: number): number[] {
  if (!rx || !ry) return [];
  const phi = (rotDeg * Math.PI) / 180;
  const cos = Math.cos(phi);
  const sin = Math.sin(phi);
  const dx = (x1 - x2) / 2;
  const dy = (y1 - y2) / 2;
  const x1p = cos * dx + sin * dy;
  const y1p = -sin * dx + cos * dy;
  const lambda = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
  if (lambda > 1) {
    rx *= Math.sqrt(lambda);
    ry *= Math.sqrt(lambda);
  }
  const num = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p;
  const den = rx * rx * y1p * y1p + ry * ry * x1p * x1p;
  const k = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, num / den));
  const cxp = (k * rx * y1p) / ry;
  const cyp = (-k * ry * x1p) / rx;
  const cx = cos * cxp - sin * cyp + (x1 + x2) / 2;
  const ang = (ux: number, uy: number) => Math.atan2(uy, ux);
  const t1 = ang((x1p - cxp) / rx, (y1p - cyp) / ry);
  let dt = ang((-x1p - cxp) / rx, (-y1p - cyp) / ry) - t1;
  if (sweep && dt < 0) dt += 2 * Math.PI;
  if (!sweep && dt > 0) dt -= 2 * Math.PI;
  // Waagerechte Extreme der gedrehten Ellipse: x(t) = cx + rx·cos φ·cos t − ry·sin φ·sin t
  const t0 = Math.atan2(-ry * sin, rx * cos);
  const out: number[] = [];
  for (const t of [t0, t0 + Math.PI]) {
    let rel = (t - t1) % (2 * Math.PI);
    if (dt > 0 && rel < 0) rel += 2 * Math.PI;
    if (dt < 0 && rel > 0) rel -= 2 * Math.PI;
    if (Math.abs(rel) <= Math.abs(dt)) out.push(cx + rx * cos * Math.cos(t) - ry * sin * Math.sin(t));
  }
  return out;
}

/** Ende und waagerechte Extreme einer kubischen Kurve von p0 nach p3 */
function cubicXExtremes(p0: number, p1: number, p2: number, p3: number): number[] {
  const at = (t: number) => (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * p1 + 3 * (1 - t) * t * t * p2 + t ** 3 * p3;
  const a = -p0 + 3 * p1 - 3 * p2 + p3;
  const b = 2 * (p0 - 2 * p1 + p2);
  const c = p1 - p0;
  const ts: number[] = [];
  if (Math.abs(a) < 1e-9) {
    if (Math.abs(b) > 1e-9) ts.push(-c / b);
  } else {
    const disc = b * b - 4 * a * c;
    if (disc >= 0) ts.push((-b + Math.sqrt(disc)) / (2 * a), (-b - Math.sqrt(disc)) / (2 * a));
  }
  return [p3, ...ts.filter((t) => t > 0 && t < 1).map(at)];
}
