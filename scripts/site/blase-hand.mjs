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
// 3. Die Grundform ist schief: Ecken ungleich rund (±18 %), Ober- und Unterkante leicht gekippt.
// 4. Zuletzt wenige Ausrutscher wie bei Glocke, Abschicken und Anhang (scripts/icons-kiez/hand-nachziehen.py, Maria 2026-12-23
//    „ja deutlich besser“): Gauß-Beulen mit σ 1,5–2,8 px, etwa eine je 22 px Linie, bis 0,4 px hoch, die Enden bleiben fest.
//    Kein hand(): dessen Sprünge gehören auf die Kiez-Bänder (2,8 breit), auf der Feder von 1,5 px werden sie Stufen und Haken
//    (Maria, 2026-12-29: „die Linien und ihre Schwankungen im Icon-Chat … waren weicher“).
// 5. Der Strich beginnt an wechselnder Stelle der Ober- oder Unterkante, läuft einmal herum und ein Stück über den Anfang, etwas
//    versetzt, wie ein Stift, der ein Wort einkreist. Der Versatz wächst weich ab dem Treffpunkt, damit die zweite Spur ohne Knick abzweigt.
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

/** Catmull-Rom (zentripetal, α 0,5) durch die Knoten, als Polygonzug mit Punkten im Abstand ≈ `schritt`. `zu`: geschlossen.
 *  Zentripetal, weil ein kurzes Stück zwischen zwei langen (Bogenende neben Bogenanfang) sonst überschwingt und hakt. */
export function glatt(k, schritt = 1.4, zu = false) {
  const n = k.length, aus = [];
  const P = i => k[zu ? (i + n) % n : Math.max(0, Math.min(n - 1, i))];
  const segs = zu ? n : n - 1;
  const dt = (a, b) => Math.max(1e-3, Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1])));
  for (let i = 0; i < segs; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    const t0 = 0, t1 = t0 + dt(p0, p1), t2 = t1 + dt(p1, p2), t3 = t2 + dt(p2, p3);
    const l = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]); const m = Math.max(2, Math.round(l / schritt));
    for (let j = 0; j < m; j++) {
      const t = t1 + (t2 - t1) * j / m;
      const A1 = [0, 1].map(c => (t1 - t) / (t1 - t0) * p0[c] + (t - t0) / (t1 - t0) * p1[c]);
      const A2 = [0, 1].map(c => (t2 - t) / (t2 - t1) * p1[c] + (t - t1) / (t2 - t1) * p2[c]);
      const A3 = [0, 1].map(c => (t3 - t) / (t3 - t2) * p2[c] + (t - t2) / (t3 - t2) * p3[c]);
      const B1 = [0, 1].map(c => (t2 - t) / (t2 - t0) * A1[c] + (t - t0) / (t2 - t0) * A2[c]);
      const B2 = [0, 1].map(c => (t3 - t) / (t3 - t1) * A2[c] + (t - t1) / (t3 - t1) * A3[c]);
      aus.push([0, 1].map(c => (t2 - t) / (t2 - t1) * B1[c] + (t - t1) / (t2 - t1) * B2[c]));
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
  const schritt = Math.min(20, Math.max(11, 0.35 * H));         // ein Knoten je gut ein Drittel der Höhe (Wendestellen wie in Marias Icons; enger zitterte die lange Oberkante schneller als jede Icon-Linie)
  // Grundform schief: Ecken ungleich rund (±12 %, Lupenglas), Kanten gekippt (2–3 % der Höhe), je Seite anders
  const r = [0, 1, 2, 3].map(() => rMax * (1 + (rnd() * 2 - 1) * 0.18));   // 0 oben links, 1 oben rechts, 2 unten rechts, 3 unten links
  // Zwei Bögen an einer Seite dürfen zusammen nicht länger sein als die Seite, sonst läuft die Linie zurück und knotet
  // (zweiter Blick 2026-12-29: Knoten links und rechts auf halber Höhe jeder Pille)
  for (const [a, b, seite] of [[0, 1, W], [1, 2, H], [2, 3, W], [3, 0, H]]) { const f = seite / (r[a] + r[b]); if (f < 1) { r[a] *= f; r[b] *= f; } }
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
    for (let i = 1; i < n; i++) {
      const t = i / n, ein = Math.min(1, t / 0.25, (1 - t) / 0.25);   // Zug läuft am Bogen weich ein und aus (sonst Stufe am Übergang)
      const v = zug() * ein + kipp * (t - 0.5); K.push([a[0] + (b[0] - a[0]) * t + nx * v, a[1] + (b[1] - a[1]) * t + ny * v]);
    }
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
  if (Math.hypot(F[0][0] - F[F.length - 1][0], F[0][1] - F[F.length - 1][1]) < 0.8) F.pop();   // der letzte Bogen endet auf dem ersten Knoten

  // Strich: beginnt irgendwo auf dem Umlauf (nicht immer oben links, sonst liest man zwölf Blasen als Stempel), läuft einmal
  // herum und ein Stück über den Anfang, dabei 1–2 px quer zur Linie versetzt
  // Anfang auf der Ober- oder Unterkante, an wechselnder Stelle, so weit vor der Ecke, dass der Überlauf auf der Kante bleibt
  // (im Bogen wurde er ein Keil). Nur gut die Hälfte der Blasen läuft über, die anderen enden neben ihrem Anfang; sonst liest
  // man die Reihe als Stempel (zweiter und dritter Blick 2026-12-29).
  const n = F.length;
  const ueber = Math.min(Math.max(8, (0.06 + rnd() * 0.08) * w), 22);
  const laeuftUeber = rnd() < 0.55;
  const nUeber = laeuftUeber ? Math.max(2, Math.round(ueber / schritt) + 1) : 0;
  const frei = (laeuftUeber ? ueber : 0) + schritt;
  const kanten = F.map((p, i) => i).filter(i => (Math.abs(F[i][1] - y0) < 1.5 && F[i][0] > x0 + rMax * 0.6 && F[i][0] < x1 - rMax - frei)
    || (Math.abs(F[i][1] - y1) < 1.5 && F[i][0] > x0 + rMax + frei && F[i][0] < x1 - rMax * 0.6));
  const start = kanten.length ? kanten[Math.floor(rnd() * kanten.length)] : Math.floor(rnd() * n);
  const versatz = (rnd() < 0.5 ? -1 : 1) * (laeuftUeber ? 1.0 + rnd() * 0.8 : 0.3 + rnd() * 0.3) * m;
  const normale = (i) => { const a = F[(i - 1 + n) % n], b = F[(i + 1) % n]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; };
  const S = [];
  // einmal um den Ring (k = start … start + n) und nUeber Knoten darüber hinaus; Versatz null bis kurz vor dem Treffpunkt,
  // dann weich (3u²−2u³) auf voll. Ohne Überlauf endet der Strich auf dem Anfangsknoten, leicht daneben.
  const anlauf = laeuftUeber ? nUeber : 1;
  for (let k = start; k <= start + n + nUeber; k++) {
    const i = k % n, p = F[i]; const u = Math.min(1, Math.max(0, (k - start - n + (laeuftUeber ? 0 : 1)) / anlauf)), t = u * u * (3 - 2 * u); const nn = normale(i);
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
