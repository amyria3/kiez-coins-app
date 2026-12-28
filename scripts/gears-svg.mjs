// Baut die sechs Zahnräder der Lade- und Startanimation aus Darias Zeichnung (assets/animations/gears-moving.svg).
// Aufruf vom Repo-Ordner aus: `node scripts/gears-svg.mjs`. Schreibt packages/ui/components/icons/gearsSvgs.ts und die
// Zahnräder vor dem Laden in public/index.html (zwischen den Markierungen „zahnraeder“).
//
// Ineinandergreifend (Daria, 2026-12-01: „passende Zahnräder“): In der Vorlage waren die drei kleinen Räder nur
// verkleinerte große, mit 13 kleineren Zähnen. Ihre Zähne passten nicht in die Lücken der großen, und weil ein Durchlauf
// keine ganze Zahl an Zähnen weiterdrehte, sprangen sie alle 6 Sekunden. Jetzt:
// - Ring und Zähne sind Darias Zeichnung. Jeder Zahn behält seine Form und Größe, nur seine Lage im Kreis ist gleichmäßig.
// - Alle Räder haben dieselbe Zahngröße. Kleine Räder haben weniger Zähne (9, 10, 8), der Ring ist entsprechend kleiner.
// - Abstand zweier Räder = Summe ihrer Teilkreise, Zahn gegenüber Lücke, Drehzahl umgekehrt zur Zahnzahl.
// - In einem Durchlauf (6 s) dreht jedes Rad um genau 13 Zähne weiter: Ende und Anfang sehen gleich aus, kein Sprung.
import { readFileSync, writeFileSync } from 'node:fs';

const SOURCE = 'assets/animations/gears-moving.svg';
const src = readFileSync(SOURCE, 'utf8');
const body = src.replace(/<style>[\s\S]*?<\/style>/, '');

// ---------- Pfade lesen und umrechnen ----------

/** Pfad in Abschnitte mit absoluten Punkten: M, L, C, Z */
function parsePath(d) {
  const tokens = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/g);
  const segs = [];
  let i = 0;
  let cmd = '';
  let x = 0;
  let y = 0;
  let sx = 0;
  let sy = 0;
  const n = () => parseFloat(tokens[i++]);
  while (i < tokens.length) {
    if (/[a-zA-Z]/.test(tokens[i])) cmd = tokens[i++];
    const rel = cmd === cmd.toLowerCase();
    const c = cmd.toUpperCase();
    if (c === 'Z') {
      segs.push({ c: 'Z', p: [] });
      x = sx;
      y = sy;
      continue;
    }
    if (c === 'M' || c === 'L') {
      const nx = n() + (rel ? x : 0);
      const ny = n() + (rel ? y : 0);
      segs.push({ c, p: [[nx, ny]] });
      x = nx;
      y = ny;
      if (c === 'M') {
        sx = x;
        sy = y;
        cmd = rel ? 'l' : 'L';
      }
    } else if (c === 'H') {
      x = n() + (rel ? x : 0);
      segs.push({ c: 'L', p: [[x, y]] });
    } else if (c === 'V') {
      y = n() + (rel ? y : 0);
      segs.push({ c: 'L', p: [[x, y]] });
    } else if (c === 'C') {
      const p = [];
      for (let k = 0; k < 3; k++) p.push([n() + (rel ? x : 0), n() + (rel ? y : 0)]);
      segs.push({ c, p });
      [x, y] = p[2];
    } else {
      throw new Error(`Pfadbefehl ${cmd} wird nicht unterstützt`);
    }
  }
  return segs;
}

/** In einzelne Teilpfade (je M … Z) zerlegen */
function subpaths(segs) {
  const out = [];
  for (const s of segs) {
    if (s.c === 'M') out.push([]);
    out[out.length - 1].push(s);
  }
  return out;
}

const mapSegs = (segs, f) => segs.map((s) => ({ c: s.c, p: s.p.map(f) }));
const fmt = (v) => {
  const r = Math.round(v * 1000) / 1000;
  return Object.is(r, -0) ? '0' : String(r);
};
const toD = (segs) => segs.map((s) => s.c + s.p.map(([x, y]) => `${fmt(x)} ${fmt(y)}`).join(' ')).join('');

/** Punkte entlang eines Teilpfads (Kurven fein abgetastet), für Schwerpunkt und Radius */
function sample(segs) {
  const pts = [];
  let last = null;
  for (const s of segs) {
    if (s.c === 'M' || s.c === 'L') {
      pts.push(s.p[0]);
      last = s.p[0];
    } else if (s.c === 'C') {
      const [a, b, c] = s.p;
      for (let k = 1; k <= 16; k++) {
        const t = k / 16;
        const u = 1 - t;
        pts.push([
          u * u * u * last[0] + 3 * u * u * t * a[0] + 3 * u * t * t * b[0] + t * t * t * c[0],
          u * u * u * last[1] + 3 * u * u * t * a[1] + 3 * u * t * t * b[1] + t * t * t * c[1],
        ]);
      }
      last = c;
    }
  }
  return pts;
}

/** Flächenschwerpunkt eines Umrisses */
function centroid(pts) {
  let a = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % pts.length];
    const f = x0 * y1 - x1 * y0;
    a += f;
    cx += (x0 + x1) * f;
    cy += (y0 + y1) * f;
  }
  return [cx / (3 * a), cy / (3 * a)];
}

// ---------- Vorlage: das erste große Rad ----------

const groupStart = body.indexOf('<g id="icon_settings"');
const groupEnd = body.indexOf('<g id="icon_settings_2"');
const group = body.slice(groupStart, groupEnd);
const paths = [...group.matchAll(/<path([^>]*)>/g)].map((m) => ({
  d: m[1].match(/ d="([^"]*)"/)[1],
  move: (m[1].match(/transform="translate\(([-\d.]+) ([-\d.]+)\)"/) ?? [0, 0, 0]).slice(1).map(Number),
}));
// Drehpunkt im Rad laut Animation der Vorlage
const pivot = src
  .match(/@keyframes kf_Group_1_transform_0 \{[\s\S]*?translate\(([-\d.]+)px, ([-\d.]+)px\) rotate/)
  .slice(1)
  .map(Number);
const centered = (segs, [mx, my]) => mapSegs(segs, ([x, y]) => [x + mx - pivot[0], y + my - pivot[1]]);

// Erster Pfad: Ring (Außenkante und Loch), die übrigen: 13 Zähne, je Teilpfad einer
const ring = centered(parsePath(paths[0].d), paths[0].move);
const teeth = paths
  .slice(1)
  .flatMap((p) => subpaths(centered(parsePath(p.d), p.move)))
  .map((segs) => {
    const [cx, cy] = centroid(sample(segs));
    return { segs, angle: Math.atan2(cy, cx), radius: Math.hypot(cx, cy) };
  })
  .sort((a, b) => a.angle - b.angle);
const BIG = teeth.length;
if (BIG !== 13) throw new Error(`Erwartet 13 Zähne in der Vorlage, gefunden: ${BIG}`);

// Mittlerer Radius der Außenkante des Rings
const ringOuter = sample(subpaths(ring)[0]);
const ringRadius = ringOuter.reduce((sum, [x, y]) => sum + Math.hypot(x, y), 0) / ringOuter.length;

// Lage der großen Räder in der Vorlage (Mitte = Gruppe + Drehpunkt)
const centerOf = (id) => {
  // Gruppe des Rads und die Gruppe darin, je mit translate(x y); Drehpunkt aus der Animation der inneren Gruppe
  const [outer, inner] = [...body.slice(body.indexOf(`<g id="${id}"`)).matchAll(/<g id="([^"]+)" transform="translate\(([-\d.]+) ([-\d.]+)\)"/g)];
  const [px, py] = src
    .match(new RegExp(`#${inner[1]} \\{[^}]*animation: (\\S+)`))
    .slice(1)
    .map((name) => src.match(new RegExp(`@keyframes ${name} \\{[\\s\\S]*?translate\\(([-\\d.]+)px, ([-\\d.]+)px\\) rotate`)).slice(1))[0]
    .map(Number);
  return [Number(outer[2]) + Number(inner[2]) + px, Number(outer[3]) + Number(inner[3]) + py];
};
const source = {
  big: centerOf('icon_settings'),
  top: centerOf('icon_settings_2'),
  left: centerOf('icon_settings_3'),
  right: centerOf('Small_gear_____right'),
  lower: centerOf('Small_gear_____lower'),
  corner: centerOf('Small_gear_____left'),
};
const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);

// Teilkreis der großen Räder: halber Abstand der Mitten in der Vorlage. Daraus die Zahnteilung (Bogen je Zahn).
const pitchRadiusBig = (dist(source.big, source.top) + dist(source.big, source.left)) / 4;
const toothPitch = (2 * Math.PI * pitchRadiusBig) / BIG;
const pitchRadius = (n) => (n * toothPitch) / (2 * Math.PI);
/** Spiel zwischen zwei Rädern: Die gezeichneten Zähne sind breiter als eine halbe Teilung und würden sich sonst streifen */
const CLEARANCE = Number(process.env.SPIEL ?? 0.8);

// ---------- Räder ----------

/**
 * Reihenfolge wie bisher in gearsSvgs (Farben in color.start.gears hängen daran): Mitte, oben, links,
 * oben rechts (klein), unten Mitte (klein), unten rechts (klein). `from`: das Rad, das es antreibt.
 */
const plan = [
  { key: 'big', teeth: 13 },
  { key: 'top', teeth: 13, from: 0 },
  { key: 'left', teeth: 13, from: 0 },
  { key: 'right', teeth: 9, from: 1 },
  { key: 'lower', teeth: 10, from: 0 },
  { key: 'corner', teeth: 8, from: 4 },
];
/** Ein Durchlauf: das große Rad einmal herum (gegen den Uhrzeigersinn, wie in der Vorlage) */
const DURATION = 6000;
const BIG_TURN = -360;

const wrap = (a, p) => ((a % p) + p) % p;
const gears = [];
for (const [index, g] of plan.entries()) {
  const rp = pitchRadius(g.teeth);
  const step = (2 * Math.PI) / g.teeth;
  let center;
  let phase;
  let turnDeg;
  if (g.from === undefined) {
    center = source[g.key];
    // Zähne so, wie sie in der Vorlage im Mittel stehen
    phase = Math.atan2(
      teeth.reduce((s, t, k) => s + Math.sin((t.angle - k * step) * BIG), 0),
      teeth.reduce((s, t, k) => s + Math.cos((t.angle - k * step) * BIG), 0),
    ) / BIG;
    turnDeg = BIG_TURN;
  } else {
    const a = gears[g.from];
    // Richtung wie in der Vorlage, Abstand so, dass sich die Teilkreise berühren
    const theta = Math.atan2(source[g.key][1] - source[plan[g.from].key][1], source[g.key][0] - source[plan[g.from].key][0]);
    const reach = a.rp + rp + CLEARANCE;
    center = [a.center[0] + reach * Math.cos(theta), a.center[1] + reach * Math.sin(theta)];
    // Zahn von B in der Mitte einer Lücke von A, auf der Verbindungslinie gemessen (Bogen auf dem Teilkreis)
    const epsilon = wrap(a.phase - theta, a.step);
    const eta = wrap(-(a.rp * epsilon + toothPitch / 2) / rp, step);
    phase = theta + Math.PI + eta;
    turnDeg = (-a.turnDeg * a.teeth) / g.teeth;
  }
  // Zähne: bei 13 jeder Zahn der Zeichnung an seinem Platz, bei weniger eine gleichmäßige Auswahl
  const picked = Array.from({ length: g.teeth }, (_, k) => teeth[Math.round((k * BIG) / g.teeth) % BIG]);
  const shift = rp - pitchRadiusBig;
  const toothSegs = picked.flatMap((t, k) => {
    const target = phase + k * step;
    const turn = target - t.angle;
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    // Zahn um die Radmitte an seinen Platz drehen und um den Unterschied der Teilkreise nach außen/innen schieben
    return mapSegs(t.segs, ([x, y]) => [
      x * cos - y * sin + shift * Math.cos(target),
      x * sin + y * cos + shift * Math.sin(target),
    ]);
  });
  // Ring: auf den kleineren Kreis skaliert, Abstand Ring–Zahnspitze bleibt wie beim großen Rad
  const scale = (ringRadius + shift) / ringRadius;
  const ringSegs = mapSegs(ring, ([x, y]) => [x * scale, y * scale]);
  gears.push({ index, center, rp, step, phase, teeth: g.teeth, turnDeg, ringSegs, toothSegs });
}

// Kasten je Rad: quadratisch um die Mitte, damit die Drehung um die Mitte des Kastens läuft
for (const g of gears) {
  const pts = [...sample(g.ringSegs), ...sample(g.toothSegs)];
  const reach = Math.max(...pts.map(([x, y]) => Math.hypot(x, y)));
  g.size = Math.ceil((reach + 0.2) * 2 * 1000) / 1000;
}

const viewBox = src.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/).slice(1).map(Number);
for (const g of gears) {
  const r = g.size / 2;
  if (g.center[0] - r < 0 || g.center[1] - r < 0 || g.center[0] + r > viewBox[0] || g.center[1] + r > viewBox[1]) {
    throw new Error(`Rad ${g.index} ragt aus dem Bild (${viewBox.join(' × ')})`);
  }
}

// ---------- gearsSvgs.ts ----------

const local = (g, segs) => toD(mapSegs(segs, ([x, y]) => [x + g.size / 2, y + g.size / 2]));
const ts = [
  '// Aus assets/animations/gears-moving.svg erzeugt (scripts/gears-svg.mjs). Nicht von Hand ändern.',
  '// Je Zahnrad: Lage im Bild, Größe, Zahl der Zähne und Drehung in Grad pro Durchlauf. Farbe zur Laufzeit (`c`).',
  '// Alle Räder greifen ineinander: gleiche Zahngröße, Drehzahl umgekehrt zur Zahnzahl, je Durchlauf 13 Zähne weiter.',
  `export const GEARS_VIEWBOX = { width: ${viewBox[0]}, height: ${viewBox[1]} };`,
  `export const GEARS_DURATION = ${DURATION};`,
  'export const gears: { x: number; y: number; w: number; h: number; teeth: number; turnDeg: number; svg: (c: string) => string }[] = [',
  ...gears.map((g) => {
    const s = fmt(g.size);
    const svg = `<svg width="${s}" height="${s}" viewBox="0 0 ${s} ${s}" xmlns="http://www.w3.org/2000/svg"><path fill-rule="evenodd" d="${local(g, g.ringSegs)}" fill="\${c}"/><path d="${local(g, g.toothSegs)}" fill="\${c}"/></svg>`;
    return `  { x: ${fmt(g.center[0] - g.size / 2)}, y: ${fmt(g.center[1] - g.size / 2)}, w: ${s}, h: ${s}, teeth: ${g.teeth}, turnDeg: ${fmt(g.turnDeg)}, svg: (c) => \`${svg}\` },`;
  }),
  '];',
  '',
].join('\n');
writeFileSync('packages/ui/components/icons/gearsSvgs.ts', ts);

// ---------- public/index.html: Zahnräder vor dem Laden ----------

// Farben wie color.start in packages/ui/theme/tokens.ts: große Räder Beige, die drei kleinen Rosa, Senf, Grün
const BOOT_COLORS = ['#EEE0C9', '#EEE0C9', '#EEE0C9', '#FFB2E5', '#ECCF55', '#7EE798'];
const boot = [
  `<svg viewBox="0 0 ${viewBox[0]} ${viewBox[1]}" xmlns="http://www.w3.org/2000/svg">`,
  ...gears.map(
    (g) =>
      `<g transform="translate(${fmt(g.center[0])} ${fmt(g.center[1])})"><g class="kc-rad" style="animation-name:kc-rad-${g.index}">` +
      `<path fill-rule="evenodd" d="${toD(g.ringSegs)}" fill="${BOOT_COLORS[g.index]}"/><path d="${toD(g.toothSegs)}" fill="${BOOT_COLORS[g.index]}"/></g></g>`,
  ),
  '</svg>',
].join('');
const keyframes = [
  `#boot .kc-rad { animation-duration: ${DURATION}ms; animation-timing-function: linear; animation-iteration-count: infinite; }`,
  ...gears
  .map((g) => `@keyframes kc-rad-${g.index} { from { transform: rotate(0deg); } to { transform: rotate(${fmt(g.turnDeg)}deg); } }`),
].join('\n      ');
const html = readFileSync('public/index.html', 'utf8');
const css = /(\/\* zahnraeder:start \*\/)[\s\S]*?(\/\* zahnraeder:end \*\/)/;
const img = /(<!-- zahnraeder:start[^>]*-->)[\s\S]*?(<!-- zahnraeder:end -->)/;
if (!css.test(html) || !img.test(html)) throw new Error('public/index.html: Markierungen „zahnraeder“ fehlen (Stil und Bild)');
const next = html
  .replace(css, (_, open, close) => `${open}\n      ${keyframes}\n      ${close}`)
  .replace(img, (_, open, close) => `${open}${boot}${close}`);
writeFileSync('public/index.html', next);

for (const g of gears) {
  console.log(
    `Rad ${g.index}: ${g.teeth} Zähne, Mitte ${g.center.map(fmt).join(' / ')}, Teilkreis ${fmt(g.rp)}, ${fmt(g.turnDeg)}° je Durchlauf`,
  );
}
