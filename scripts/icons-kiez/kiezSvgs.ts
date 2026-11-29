// Kiez-Icons der Leiste (Daria, 2026-11-29, Thread „Kiez-Icons in Richtung der Vorlage“): gefüllte Formen in der Sprache
// der Vorlage von Artur Zherdetskii (Dribbble, Montclair Film): Grundformen aus Rechteck, Kreis und Kapsel, eine
// Linienstärke, viel Leere, ein Stern als Licht. Groß, ab etwa 150 px, sind dieselben Formen Kreidelinien (1 : 60 der
// Höhe); in der Leiste bleibt davon die Fläche, Innenlinien 1 : 12 des Felds. Regeln: Documentation
// kiez-coins/design/Icons_zeichnen.md, Abschnitt „Icons der Leiste“.
//
// Jedes Motiv steht in einem Feld von 100 × 100 und ist so eingepasst, dass alle sechs dieselbe Tintenmenge haben
// (wie die drei Hände der Vorlage), gedeckelt durch eine Keyline von 75 % des Felds (breit 83 × 67, hoch 67 × 83).
// `s`, `dx`, `dy` sind diese Einpassung; die Zahlen stammen aus dem Messskript (fit.mjs im Projektordner icons-kiez).
//
// Teile: `front` ist die gefüllte Form, `cuts` sind Linien, die aus ihr ausgespart werden (Klappe, Kopfzeile, Linse),
// `back` liegt dahinter als Linie und wird von `front` verdeckt (zweites Herz), `lines` sind freie Balken (Menü,
// Kalenderringe, Kronensockel), `star` wird ausgespart, wo etwas an ist.
// Erzeugt mit scripts/icons-kiez/gen.mjs; von Hand nur die Kommentare ändern.

export type KiezName = 'feed' | 'message' | 'calendar' | 'crown' | 'burger' | 'camera';

type Motif = { back?: string; front?: string; cuts: string[]; lines: string[]; star?: string; s: number; dx: number; dy: number };

const motifs: Record<KiezName, Motif> = {
  feed: {back: 'M40 69.2 C26.8 57.2 13.6 46.4 13.6 35.6 A13.2 13.2 0 0 1 40 35.6 A13.2 13.2 0 0 1 66.4 35.6 C66.4 46.4 53.2 57.2 40 69.2 Z',front: 'M62 81.2 C48.8 69.2 35.6 58.4 35.6 47.6 A13.2 13.2 0 0 1 62 47.6 A13.2 13.2 0 0 1 88.4 47.6 C88.4 58.4 75.2 69.2 62 81.2 Z',cuts: [],lines: [],star: 'M62 46 Q62.51 51.44 70 54 Q62.51 56.56 62 62 Q61.49 56.56 54 54 Q61.49 51.44 62 46 Z',s: 0.994,dx: -0.67,dy: -1.47},
  message: {front: 'M22 30 H78 a6 6 0 0 1 6 6 V70 a6 6 0 0 1 -6 6 H22 a6 6 0 0 1 -6 -6 V36 a6 6 0 0 1 6 -6 Z',cuts: ['M18 34 L50 58 L82 34'],lines: [],star: 'M50 14 Q50.38 18.08 56 20 Q50.38 21.92 50 26 Q49.62 21.92 44 20 Q49.62 18.08 50 14 Z',s: 1,dx: 0,dy: -3},
  calendar: {front: 'M25 24 H75 a7 7 0 0 1 7 7 V75 a7 7 0 0 1 -7 7 H25 a7 7 0 0 1 -7 -7 V31 a7 7 0 0 1 7 -7 Z',cuts: ['M18 42 H82'],lines: ['M34 14 V32','M66 14 V32'],star: 'M50 53 Q50.58 59.12 59 62 Q50.58 64.88 50 71 Q49.42 64.88 41 62 Q49.42 59.12 50 53 Z',s: 0.887,dx: 5.67,dy: 7.44},
  crown: {front: 'M24 74 L17 40 Q16 33 22 36 L34 50 Q37 53 39 49 L47 26 Q50 20 53 26 L61 49 Q63 53 66 50 L78 36 Q84 33 83 40 L76 74 Z',cuts: [],lines: ['M24 74 H76'],star: 'M50 53 Q50.45 57.76 57 60 Q50.45 62.24 50 67 Q49.55 62.24 43 60 Q49.55 57.76 50 53 Z',s: 1.038,dx: -1.9,dy: -0.34},
  burger: {cuts: [],lines: ['M24 34 H76','M24 50 H76','M24 66 H60'],star: 'M76 60 Q76.38 64.08 82 66 Q76.38 67.92 76 72 Q75.62 67.92 70 66 Q75.62 64.08 76 60 Z',s: 1.381,dx: -19.03,dy: -19.03},
  camera: {front: 'M21 32 H79 a7 7 0 0 1 7 7 V75 a7 7 0 0 1 -7 7 H21 a7 7 0 0 1 -7 -7 V39 a7 7 0 0 1 7 -7 Z',cuts: ['M35 57 a15 15 0 1 0 30 0 a15 15 0 1 0 -30 0 Z'],lines: ['M28 32 V22 H48 V32'],star: 'M44 46 Q44.32 49.4 49 51 Q44.32 52.6 44 56 Q43.68 52.6 39 51 Q43.68 49.4 44 46 Z',s: 0.909,dx: 4.57,dy: 2.75},
};

/** Linie im Innern und freie Balken: 1 : 12 des Felds */
const LINE = 100 / 12;
/** Unter diesem Feld fällt der Stern weg, er wäre kleiner als die Linie */
export const STAR_MIN = 32;

export const isKiezName = (name: string): name is KiezName => name in motifs;

/**
 * Quadratisches SVG mit dem Motiv in der Farbe `c`. `px` ist das Feld in Pixeln; `star` spart den Stern aus, wo
 * etwas an ist (gewählter Tab, Hauptaktion). `uid` macht die Masken-Ids je Instanz eindeutig (Web: ein Dokument).
 */
export function kiezSvg(name: KiezName, c: string, px: number, star: boolean, uid: string): string {
  const m = motifs[name];
  const lw = LINE / m.s;
  const stroke = `stroke-width="${lw}" stroke-linecap="round" stroke-linejoin="round"`;
  const withStar = star && px >= STAR_MIN && m.star;
  const frontId = `kf${uid}`;
  const backId = `kb${uid}`;
  const defs: string[] = [];
  let body = '';
  if (m.back && m.front) {
    // Hinten: Linie, dort weggenommen, wo die vordere Form liegt
    defs.push(`<mask id="${backId}"><rect width="100" height="100" fill="#fff"/><path d="${m.front}" fill="#000"/></mask>`);
    body += `<path d="${m.back}" fill="none" stroke="${c}" ${stroke} mask="url(#${backId})"/>`;
  }
  if (m.front) {
    const holes = m.cuts.map((d) => `<path d="${d}" fill="none" stroke="#000" ${stroke}/>`).join('') + (withStar ? `<path d="${m.star}" fill="#000"/>` : '');
    if (holes) defs.push(`<mask id="${frontId}"><rect width="100" height="100" fill="#fff"/>${holes}</mask>`);
    body += `<path d="${m.front}" fill="${c}"${holes ? ` mask="url(#${frontId})"` : ''}/>`;
  }
  body += m.lines.map((d) => `<path d="${d}" fill="none" stroke="${c}" ${stroke}/>`).join('');
  if (!m.front && withStar) body += `<path d="${m.star}" fill="${c}"/>`;
  return (
    `<svg width="${px}" height="${px}" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">` +
    (defs.length ? `<defs>${defs.join('')}</defs>` : '') +
    `<g transform="translate(${m.dx} ${m.dy}) scale(${m.s})">${body}</g></svg>`
  );
}
