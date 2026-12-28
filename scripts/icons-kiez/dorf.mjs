// Dorf-Icon (2026-11-30): node --experimental-strip-types scripts/icons-kiez/dorf.mjs [Kronenmitte x] [Versatz Haus 2] [Abstand R] [Maßstab Baum] [Ausgabe]
// Liest die drei Formen aus klartextSvgs.village VOR dem Umbau (Baum, kleines Haus, großes Haus) und schreibt die neue Zeile.
// Dorf-Icon: Baum hinter das kleine Haus. Der Baum endet am Haus mit Luft (R = halbe Linie + Lücke + halbe Linie).
import fs from 'fs';
import { chromium } from 'playwright';
import { klartextSvgs } from '../../packages/ui/components/icons/klartextSvgs.ts';
const src = klartextSvgs.village.svg('#000', 1, 0);
const ds = [...src.matchAll(/<path d="([^"]+)"/g)].map((m) => m[1]);
const [treeD, house1D, house2D] = ds;
const CX = +(process.argv[2] ?? 15), DX_H2 = +(process.argv[3] ?? 1.5), R = +(process.argv[4] ?? 3.6), S = +(process.argv[5] ?? 1.25), OUT = process.argv[6] ?? 'village';
const tx = (x) => (x - 7.6) * S + CX, ty = (y) => 34.5 - (34.5 - y) * S;

// Pfad → Liste kubischer Segmente [p0,p1,p2,p3]
function parse(d, dx = 0, map = null) {
  const toks = d.match(/[MCLZ]|-?\d*\.?\d+/g); let i = 0, cur = null, start = null; const segs = [];
  const num = () => parseFloat(toks[i++]);
  while (i < toks.length) {
    const c = toks[i++];
    if (c === 'M') { cur = [num() + dx, num()]; start = cur; }
    else if (c === 'L') { const p = [num() + dx, num()]; segs.push([cur, cur, p, p]); cur = p; }
    else if (c === 'C') { const a = [num() + dx, num()], b = [num() + dx, num()], p = [num() + dx, num()]; segs.push([cur, a, b, p]); cur = p; }
    else if (c === 'Z') { if (cur[0] !== start[0] || cur[1] !== start[1]) segs.push([cur, cur, start, start]); cur = start; }
  }
  return map ? segs.map((sg) => sg.map(([x, y]) => [map[0](x - dx), map[1](y)])) : segs;
}
const bez = ([p0, p1, p2, p3], t) => { const u = 1 - t; return [u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]; };
// Teilstück [t0,t1] eines kubischen Segments (de Casteljau)
function sub(seg, t0, t1) {
  const split = (s, t) => { const [p0, p1, p2, p3] = s; const l = (a, b) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; const a = l(p0, p1), b = l(p1, p2), c = l(p2, p3), d = l(a, b), e = l(b, c), f = l(d, e); return [[p0, a, d, f], [f, e, c, p3]]; };
  const right = split(seg, t0)[1]; const u = (t1 - t0) / (1 - t0); return split(right, u)[0];
}
const flat = (segs) => segs.flatMap((s) => Array.from({ length: 24 }, (_, k) => bez(s, k / 24)));
const distSeg = (p, a, b) => { const vx = b[0] - a[0], vy = b[1] - a[1]; const l2 = vx * vx + vy * vy || 1e-9; let t = ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / l2; t = Math.max(0, Math.min(1, t)); return Math.hypot(p[0] - a[0] - t * vx, p[1] - a[1] - t * vy); };
const inside = (p, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const near = (p, poly, r) => { if (inside(p, poly)) return true; for (let i = 0; i < poly.length; i++) if (distSeg(p, poly[i], poly[(i + 1) % poly.length]) < r) return true; return false; };

const tree = parse(treeD, 0, [tx, ty]), h1 = parse(house1D, 0), h2 = parse(house2D, DX_H2);
const h1poly = flat(h1), h2poly = flat(h2);
// Baum zerschneiden: sichtbar, wo nicht nahe an einem Haus
const hidden = (p) => near(p, h1poly, R) || near(p, h2poly, R);
const pieces = []; let run = [];
for (const seg of tree) {
  const N = 48; let t = 0; let vis = !hidden(bez(seg, 0));
  let tStart = 0;
  for (let k = 1; k <= N; k++) {
    const tk = k / N; const v = !hidden(bez(seg, tk));
    if (v !== vis) { // Grenze per Bisektion
      let lo = (k - 1) / N, hi = tk; for (let b = 0; b < 20; b++) { const m = (lo + hi) / 2; (!hidden(bez(seg, m)) === vis ? lo = m : hi = m); }
      if (vis) { run.push(sub(seg, tStart, lo)); pieces.push(run); run = []; } else { tStart = hi; }
      vis = v;
    }
  }
  if (vis) run.push(sub(seg, tStart, 1));
}
if (run.length) pieces.push(run);
// Erstes und letztes Stück verbinden, wenn der Pfad im Sichtbaren beginnt und endet
if (pieces.length > 1 && !hidden(bez(tree[0], 0))) { const last = pieces.pop(); pieces[0] = last.concat(pieces[0]); }
const f = (n) => (Math.round(n * 100) / 100).toString();
const toD = (segs, close) => { let d = `M${f(segs[0][0][0])} ${f(segs[0][0][1])}`; for (const [, a, b, p] of segs) d += `C${f(a[0])} ${f(a[1])} ${f(b[0])} ${f(b[1])} ${f(p[0])} ${f(p[1])}`; return d + (close ? 'Z' : ''); };
const treePaths = pieces.map((p) => toD(p, false));
const h1D = toD(h1, true), h2D = toD(h2, true);
// viewBox aus allen Punkten + 0.9 Rand
const pts = [...pieces.flat().flatMap((s) => [s[0], s[3]]), ...flat(h1), ...flat(h2)];
const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
const vb = [Math.min(...xs) - 0.9, Math.min(...ys) - 0.9, Math.max(...xs) - Math.min(...xs) + 1.8, Math.max(...ys) - Math.min(...ys) + 1.8].map((n) => Math.round(n * 10) / 10);
const paths = [...treePaths, h1D, h2D].map((d) => `<path d="${d}"/>`).join('');
const line = `klartextSvgs.village = make('${vb.join(' ')}', '${paths}');`;
fs.writeFileSync(OUT + '_new.txt', line);
console.log('Stücke Baum:', pieces.length, 'viewBox', vb.join(' '), 'Zeichen', line.length);
// Vorschau: vorher / nachher
const svg = (vbox, inner, h, stroke) => { const [x, y, w, hh] = vbox; const unit = hh / h; const pad = 2 * unit; return `<svg height="${h}" viewBox="${x - pad} ${y - pad} ${w + 2 * pad} ${hh + 2 * pad}" fill="none"><g stroke="#111" stroke-width="${stroke * unit}" stroke-linecap="round" stroke-linejoin="round">${inner}</g></svg>`; };
const oldVb = [-0.9, 2.1, 52.0, 33.4]; const oldInner = ds.map((d) => `<path d="${d}"/>`).join('');
const row = (vbox, inner) => [300, 45, 30, 24, 16].map((h) => svg(vbox, inner, h, 1.5)).join(' ');
fs.writeFileSync(OUT + '.html', `<html><body style="background:#EDEDE8;margin:20px;font-family:sans-serif;color:#666"><div>vorher</div>${row(oldVb, oldInner)}<div>nachher</div>${row(vb, paths)}</body></html>`);
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1000, height: 760 }, deviceScaleFactor: 2 });
await p.goto('file://' + process.cwd() + '/' + OUT + '.html'); await p.screenshot({ path: OUT + '.png' }); await b.close();
