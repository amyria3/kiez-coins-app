// Blasen um ein Wort oder einen Absatz, in der Linie der Klartext-Icons (Tinte #0D0E19, Feder 1,5 px).
// Gezeichnet zur Laufzeit in Pixeln auf die echte Größe des Kastens, damit die Linie nah am Text sitzt und beim
// Strecken nichts verzerrt (Maria, 2026-12-29: „schwebende Themencluster … handgezeichnete Bubble“, „mehr wie die
// wackelige Hand und die Linie näher am Text“).
//
// Woher die Hand kommt (Zeichenverfahren, design/Icons_zeichnen.md: „Zeichnen, nicht erzeugen“, „Darias Vektoren zuerst“):
// 1. Die Rundungen sind das Radiusprofil des Klartext-Lupenglases (klartextSvgs.search, von Maria abgenommen 23.12.2026),
//    der Ring in vier Viertel geschnitten und an die Ecken gelegt. Jede Blase nimmt einen anderen Ausschnitt des Rings.
//    Dasselbe Profil trägt den Handkreis des App-Icons (scripts/app-icon-linie/linie.py, kreis_lupe).
// 2. Die Geraden folgen einem von Hand gesetzten Zug (HANDZUG): langsames Abtreiben mit Knicken, keine Welle, kein Zittern.
//    Jede Blase beginnt an einer anderen Stelle des Zugs.
// 3. Die Grundform ist schief: Ecken ungleich rund, Ober- und Unterkante leicht gekippt.
// 4. Zuletzt wenige Ausrutscher wie bei Glocke, Abschicken und Anhang (scripts/icons-kiez/hand-nachziehen.py, Maria 2026-12-23
//    „ja deutlich besser“): Gauß-Beulen mit σ 1,5–2,8 px, etwa eine je 22 px Linie, bis 0,4 px hoch, die Enden bleiben fest.
//    Kein hand(): dessen Sprünge gehören auf die Kiez-Bänder (2,8 breit), auf der Feder von 1,5 px werden sie Stufen und Haken
//    (Maria, 2026-12-29: „die Linien und ihre Schwankungen im Icon-Chat … waren weicher“).
// 5. Der Strich läuft am Ende ein Stück über den Anfang, etwas versetzt, wie ein Stift, der ein Wort einkreist. Der Versatz
//    wächst weich ab dem Treffpunkt, damit die zweite Spur ohne Knick abzweigt.
// Läuft im Browser und in Node, keine Abhängigkeiten.

export const TINTE = '#0D0E19';
export const SENF = '#F0D266';
export const FEDER = 1.5;
/** Abstand der Linie vom Rand des Kastens in px (Platz für Kippen und Unruhe). */
export const RAND = 3;

// Radiusprofil des Lupenglases: 48 Winkel ab -180° im Uhrzeigersinn (Bildschirmkoordinaten), Abweichung vom mittleren Radius.
const LUPE = [0.068, 0.041, 0.012, 0.007, -0.013, -0.031, -0.043, -0.049, -0.058, -0.069, -0.076, -0.073, -0.071, -0.044,
  -0.025, -0.009, 0.007, 0.012, 0.032, 0.018, -0.012, -0.033, -0.041, -0.045, -0.045, -0.031, -0.026, -0.027, -0.021, -0.034,
  -0.029, -0.035, -0.03, -0.025, -0.021, -0.013, 0.003, 0.019, 0.03, 0.063, 0.088, 0.092, 0.104, 0.108, 0.118, 0.118, 0.105, 0.084];

// Von Hand gesetzter Zug für die Geraden, in px bei einer Blase von 50 px Höhe, ein Wert je Schritt (Schritt ≈ ein Viertel der Höhe).
// Gesetzt wie eine Linie, die jemand ohne Lineal zieht: ein Stück hält (gleiche Werte), driftet weg, knickt zurück, hält wieder.
// Keine gleichmäßige Welle (zweiter Blick 2026-12-29: der Boden wellte wie ein Sinus, die Icons haben Bauch, dann lange fast gerade).
const HANDZUG = [0, 0.2, 0.3, 0.3, 1.1, 1.4, 1.3, 1.2, 1.2, 0.4, -0.3, -0.4, -0.5, -1.4, -1.6, -1.5, -0.2, 0.1, 0.1, 0.0,
  0.9, 1.9, 1.7, 1.6, 1.6, 0.5, -0.6, -0.7, -0.7, -1.8, -1.5, -0.1, 0.2, 0.2, 1.2, 1.3, 0.3, 0.2, -1.1, -1.3,
  -1.2, 0.3, 0.4, 0.5, 1.6, 1.3, 1.2, -0.4, -1.1, -1.5];

function zufall(saat) {
  let a = (saat >>> 0) || 1;
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

function lupe(winkel) {
  const n = LUPE.length; const i = ((winkel + Math.PI) / (2 * Math.PI) * n) % n;
  const a = Math.floor(i), b = (a + 1) % n, t = i - a;
  return LUPE[(a + n) % n] * (1 - t) + LUPE[b] * t;
}

/** Wenige Ausrutscher (wie `wobble` in hand-nachziehen.py): Gauß-Beulen quer zur Linie, etwa eine je `je` px, σ 1,5–2,8 px. */
export function ausrutscher(pts, rnd, { je = 22, hoehe = 0.4, zu = false } = {}) {
  const n = pts.length; if (n < 3 || hoehe <= 0) return pts;
  const d = [0]; for (let i = 1; i < n; i++) d.push(d[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const L = d[n - 1]; if (L < 6) return pts;
  const off = new Array(n).fill(0);
  for (let k = 0; k < Math.round(L / je) + 1; k++) {
    const s0 = rnd() * L, sig = 1.5 + rnd() * 1.3, h = (0.55 + rnd() * 0.45) * hoehe * (rnd() < 0.5 ? -1 : 1);
    for (let i = 0; i < n; i++) { let dd = Math.abs(d[i] - s0); if (zu) dd = Math.min(dd, L - dd); if (dd < 4 * sig) off[i] += h * Math.exp(-0.5 * (dd / sig) ** 2); }
  }
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const ende = zu ? 1 : Math.min(1, Math.min(d[i], L - d[i]) / 1.5);   // Enden bleiben
    const v = off[i] * ende;
    return [p[0] - (b[1] - a[1]) / l * v, p[1] + (b[0] - a[0]) / l * v];
  });
}

/** Catmull-Rom durch die Knoten, als Polygonzug mit Punkten im Abstand ≈ `schritt`. `zu`: geschlossen. */
export function glatt(k, schritt = 1.4, zu = false) {
  const n = k.length, aus = [];
  const P = i => k[zu ? (i + n) % n : Math.max(0, Math.min(n - 1, i))];
  const segs = zu ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    const l = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]); const m = Math.max(2, Math.round(l / schritt));
    for (let j = 0; j < m; j++) {
      const t = j / m, t2 = t * t, t3 = t2 * t;
      aus.push([0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)]);
    }
  }
  if (!zu) aus.push(k[n - 1]);
  return aus;
}

export const pfad = (pts, zu = false) => pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(2) + ' ' + p[1].toFixed(2)).join('') + (zu ? 'Z' : '');

/**
 * Knoten einer Blase im Kasten w × h (px). `ecke`: größter Eckradius (Standard: Pille). Gibt { strich, flaeche } zurück:
 * `strich` die Knoten des offenen Strichs mit Überlauf, `flaeche` die geschlossenen Knoten ohne Überlauf.
 */
export function knoten(w, h, saat = 1, { ecke = Infinity, rand = RAND } = {}) {
  const rnd = zufall(saat * 2654435761 + 97);
  const x0 = rand, y0 = rand, x1 = w - rand, y1 = h - rand;
  const H = y1 - y0, W = x1 - x0;
  const rMax = Math.min(ecke, H / 2, W / 2);
  const m = Math.min(1.4, Math.max(0.7, H / 44));              // Maß der Hand: bei kleineren Blasen etwas feiner, nie ganz weg
  const schritt = Math.min(16, Math.max(9, 0.27 * H));          // ein Knoten je gut ein Viertel der Höhe (Wendestellen wie in Marias Icons)
  // Grundform schief: Ecken ungleich rund (±12 %, Lupenglas), Kanten gekippt (2–3 % der Höhe), je Seite anders
  const r = [0, 1, 2, 3].map(() => rMax * (1 + (rnd() * 2 - 1) * 0.12));   // 0 oben links, 1 oben rechts, 2 unten rechts, 3 unten links
  const kippOben = (rnd() < 0.5 ? -1 : 1) * (0.02 + rnd() * 0.01) * H, kippUnten = (rnd() < 0.5 ? -1 : 1) * (0.02 + rnd() * 0.01) * H;
  const drehung = rnd() * 2 * Math.PI, staerke = 0.7;
  const zugStart = Math.floor(rnd() * HANDZUG.length);
  let zugI = zugStart;
  const zug = () => { const v = HANDZUG[zugI % HANDZUG.length] * m; zugI++; return v; };

  const K = [];
  // Gerade zwischen zwei Punkten, Knoten alle `schritt`, seitlich der Handzug + Kippen (linear von a nach b)
  const gerade = (a, b, kipp) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < schritt * 0.6) return;
    const n = Math.max(1, Math.round(l / schritt)); const nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l;
    for (let i = 1; i < n; i++) { const t = i / n, v = zug() + kipp * (t - 0.5); K.push([a[0] + (b[0] - a[0]) * t + nx * v, a[1] + (b[1] - a[1]) * t + ny * v]); }
  };
  // Viertelbogen um Mitte c mit Radius r von Winkel a0 bis a1, Radius mit dem Lupenprofil
  const bogen = (c, rr, a0, a1, erster) => {
    const n = Math.max(3, Math.round(rr * Math.PI / 2 / (schritt * 0.7)));
    for (let i = erster ? 0 : 1; i <= n; i++) {
      const t = i / n, a = a0 + (a1 - a0) * t;
      const fenster = Math.min(1, t / 0.2, (1 - t) / 0.2); const dev = lupe(a + drehung) * staerke * (rr / (rr + 6)) * fenster * (2 - fenster);   // am Ende tangential
      K.push([c[0] + Math.cos(a) * rr * (1 + dev), c[1] + Math.sin(a) * rr * (1 + dev)]);
    }
  };
  const Q = Math.PI / 2;
  // Umlauf im Uhrzeigersinn, Start oben links nach der Ecke
  const obenA = [x0 + r[0], y0], obenB = [x1 - r[1], y0];
  K.push(obenA); gerade(obenA, obenB, kippOben);
  bogen([x1 - r[1], y0 + r[1]], r[1], -Q, 0, true);
  gerade([x1, y0 + r[1]], [x1, y1 - r[2]], 0);
  bogen([x1 - r[2], y1 - r[2]], r[2], 0, Q, true);
  gerade([x1 - r[2], y1], [x0 + r[3], y1], kippUnten);
  bogen([x0 + r[3], y1 - r[3]], r[3], Q, 2 * Q, true);
  gerade([x0, y1 - r[3]], [x0, y0 + r[0]], 0);
  bogen([x0 + r[0], y0 + r[0]], r[0], 2 * Q, 3 * Q, true);
  // doppelte Knoten (Bogenanfang = Geradenende) entfernen
  const F = K.filter((p, i) => i === 0 || Math.hypot(p[0] - K[i - 1][0], p[1] - K[i - 1][1]) > 0.8);

  // Strich: beginnt irgendwo auf dem Umlauf (nicht immer oben links, sonst liest man zwölf Blasen als Stempel), läuft einmal
  // herum und ein Stück über den Anfang, dabei 1–2 px quer zur Linie versetzt
  const start = 1 + Math.floor(rnd() * (F.length - 2));
  const ueber = Math.min(Math.max(8, (0.06 + rnd() * 0.08) * w), 30);
  const nUeber = Math.max(2, Math.round(ueber / schritt) + 1);
  const versatz = (rnd() < 0.5 ? -1 : 1) * (1.0 + rnd() * 0.8) * m;
  const normale = (i) => { const a = F[(i - 1 + F.length) % F.length], b = F[(i + 1) % F.length]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; };
  const S = [];
  for (let i = start; i < F.length; i++) S.push(F[i]);
  // zweite Runde ab F[1]: der letzte Bogenknoten liegt schon auf F[0]. Versatz null bis zum Treffpunkt, dann weich (3u²−2u³) auf voll
  for (let k = 1; k <= start + nUeber; k++) {
    const i = k % F.length; const p = F[i]; const u = Math.min(1, Math.max(0, (k - start) / nUeber)), t = u * u * (3 - 2 * u); const nn = normale(i);
    S.push([p[0] + nn[0] * versatz * t, p[1] + nn[1] * versatz * t]);
  }
  return { strich: S, flaeche: F, schritt, rnd };
}

/** Pfade in px für den Kasten w × h: `d` offener Strich, `dFlaeche` geschlossene Fläche. */
export function blase(w, h, saat = 1, opt = {}) {
  const { strich, flaeche, rnd } = knoten(w, h, saat, opt);
  const s = ausrutscher(glatt(strich, 1.4, false), rnd, { hoehe: 0.4 * Math.min(1.4, Math.max(0.7, h / 50)) });
  const f = glatt(flaeche, 1.4, true);
  return { d: pfad(s), dFlaeche: pfad(f, true), w, h };
}

/** Fertiges SVG (Zeichenkette) in Kastengröße. `fuellung`: Farbe der Fläche oder null (aktiv: Senf, Linie bleibt). */
export function svg(w, h, saat = 1, { fuellung = null, tinte = TINTE, feder = FEDER, ...opt } = {}) {
  const b = blase(w, h, saat, opt);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">` +
    (fuellung ? `<path d="${b.dFlaeche}" fill="${fuellung}"/>` : '') +
    `<path d="${b.d}" fill="none" stroke="${tinte}" stroke-width="${feder}" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

/** CSS-Wert url("data:…") für background-image. */
export const cssUri = (w, h, saat, opt) => `url("data:image/svg+xml,${encodeURIComponent(svg(w, h, saat, opt)).replace(/%20/g, ' ').replace(/%22/g, "'")}")`;
