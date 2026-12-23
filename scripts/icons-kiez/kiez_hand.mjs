// Gemeinsame Bausteine für Flächen-Icons im Kiez-Look (seit 2026-12-23): Pfad lesen, Hand, Draht als Fläche, Drehung.
export const f = (n) => (Math.round(n * 100) / 100).toString();
export function rng(seed) { let t = seed >>> 0; return () => { t = (t * 1664525 + 1013904223) >>> 0; return t / 4294967296; }; }
export function parsePath(d) {
  const toks = d.match(/[MCLZ]|-?\d*\.?\d+/g); let i = 0, cur = null, start = null; const subs = []; let segs = [];
  const num = () => parseFloat(toks[i++]);
  while (i < toks.length) {
    const c = toks[i++];
    if (c === 'M') { if (segs.length) subs.push(segs); segs = []; cur = [num(), num()]; start = cur; }
    else if (c === 'L') { const p = [num(), num()]; segs.push([cur, cur, p, p]); cur = p; }
    else if (c === 'C') { const a = [num(), num()], b = [num(), num()], p = [num(), num()]; segs.push([cur, a, b, p]); cur = p; }
    else if (c === 'Z') { if (cur[0] !== start[0] || cur[1] !== start[1]) segs.push([cur, cur, start, start]); cur = start; }
  }
  if (segs.length) subs.push(segs); return subs;
}
export const bez = ([p0, p1, p2, p3], t) => { const u = 1 - t; return [u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]; };
// Pfad (M/C/L/Z) in Punkte mit Abstand step; nur der erste Teilpfad
export function sample(d, step = 1.2, close = false) {
  const segs = parsePath(d)[0]; const pts = [];
  for (const sg of segs) { let L = 0; const K = 8; let prev = bez(sg, 0); for (let k = 1; k <= K; k++) { const q = bez(sg, k / K); L += Math.hypot(q[0] - prev[0], q[1] - prev[1]); prev = q; } const N = Math.max(1, Math.round(L / step)); for (let k = 0; k < N; k++) pts.push(bez(sg, k / N)); }
  if (!close) pts.push(bez(segs[segs.length - 1], 1));
  return pts;
}
// Hand: kleine Versätze quer zur Linie in unregelmäßigen Abständen, dazwischen Beruhigung
export function hand(poly, seed, amp = 0.3, rate = 0.12, closed = true) {
  const r = rng(seed); let off = 0; const res = []; const n = poly.length;
  for (let k = 0; k < n; k++) {
    if (r() < rate) off = Math.max(-amp * 1.4, Math.min(amp * 1.4, off + (r() - 0.5) * 2 * amp)); else off *= 0.94;
    const a = closed ? poly[(k - 1 + n) % n] : poly[Math.max(0, k - 1)], b = closed ? poly[(k + 1) % n] : poly[Math.min(n - 1, k + 1)];
    const tx = b[0] - a[0], ty = b[1] - a[1]; const l = Math.hypot(tx, ty) || 1;
    res.push([poly[k][0] - ty / l * off, poly[k][1] + tx / l * off]);
  }
  return res;
}
// Linie als Fläche: Mittellinie beidseitig versetzen, Breite darf je Punkt schwanken (wfn(i, n) → Breite), runde Enden
export function band(pts, w, seed, wfn) {
  const r = rng(seed); const L = [], R = []; const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    const ww = (wfn ? wfn(i, n) : w) / 2 * (1 + (r() - 0.5) * 0.14);
    L.push([pts[i][0] - ty * ww, pts[i][1] + tx * ww]); R.push([pts[i][0] + ty * ww, pts[i][1] - tx * ww]);
  }
  const cap = (p, q, k) => { const cx = (p[0] + q[0]) / 2, cy = (p[1] + q[1]) / 2; const rr = Math.hypot(p[0] - cx, p[1] - cy); if (rr < 0.05) return []; const a0 = Math.atan2(p[1] - cy, p[0] - cx); const out = []; for (let j = 1; j < k; j++) { const a = a0 - Math.PI * j / k; out.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]); } return out; };
  return [...L, ...cap(L[n - 1], R[n - 1], 7), ...R.reverse(), ...cap(R[n - 1], L[0], 7)];
}
export function rot(poly, deg, cx, cy) { const a = deg * Math.PI / 180; return poly.map(([x, y]) => [cx + x * Math.cos(a) - y * Math.sin(a), cy + x * Math.sin(a) + y * Math.cos(a)]); }
export const toD = (poly, close = true) => 'M' + poly.map(([x, y]) => `${f(x)} ${f(y)}`).join('L') + (close ? 'Z' : '');
