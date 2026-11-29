// Schreibt src/components/icons/kiezSvgs.ts aus kiez.mjs und fit.json: node scripts/icons-kiez/gen.mjs
import fs from 'fs';
import { motifs } from './kiez.mjs';
const { fits } = JSON.parse(fs.readFileSync('fit.json'));
const r2 = (s) => s.replace(/-?\d+\.\d+/g, (m) => String(Math.round(parseFloat(m) * 100) / 100));
const out = [];
for (const [name, shapes] of Object.entries(motifs)) {
  const f = fits[name];
  const by = (k) => shapes.filter(([, kind]) => kind === k).map(([d]) => r2(d));
  const o = { back: by('back')[0], front: by('front')[0], cuts: by('cut'), lines: by('line'), star: by('fill')[0], s: Math.round(f.s * 1000) / 1000, dx: Math.round(f.dx * 100) / 100, dy: Math.round(f.dy * 100) / 100 };
  out.push(`  ${name}: ${JSON.stringify(o).replace(/"(\w+)":/g, '$1: ').replace(/"/g, "'")},`);
}
const ts = `// Kiez-Icons der Leiste (Daria, 2026-11-29, Thread „Kiez-Icons in Richtung der Vorlage“): gefüllte Formen in der Sprache
// der Vorlage von Artur Zherdetskii (Dribbble, Montclair Film): Grundformen aus Rechteck, Kreis und Kapsel, eine
// Linienstärke, viel Leere, ein Stern als Licht. Groß, ab etwa 150 px, sind dieselben Formen Kreidelinien (1 : 60 der
// Höhe); in der Leiste bleibt davon die Fläche, Innenlinien 1 : 12 des Felds. Regeln: Documentation
// kiez-coins/design/Icons_zeichnen.md, Abschnitt „Icons der Leiste“.
//
// Jedes Motiv steht in einem Feld von 100 × 100 und ist so eingepasst, dass alle sechs dieselbe Tintenmenge haben
// (wie die drei Hände der Vorlage), gedeckelt durch eine Keyline von 75 % des Felds (breit 83 × 67, hoch 67 × 83).
// \`s\`, \`dx\`, \`dy\` sind diese Einpassung; die Zahlen stammen aus dem Messskript (fit.mjs im Projektordner icons-kiez).
//
// Teile: \`front\` ist die gefüllte Form, \`cuts\` sind Linien, die aus ihr ausgespart werden (Klappe, Kopfzeile, Linse),
// \`back\` liegt dahinter als Linie und wird von \`front\` verdeckt (zweites Herz), \`lines\` sind freie Balken (Menü,
// Kalenderringe, Kronensockel), \`star\` wird ausgespart, wo etwas an ist.
// Erzeugt mit scripts/icons-kiez/gen.mjs; von Hand nur die Kommentare ändern.

export type KiezName = 'feed' | 'message' | 'calendar' | 'crown' | 'burger' | 'camera';

type Motif = { back?: string; front?: string; cuts: string[]; lines: string[]; star?: string; s: number; dx: number; dy: number };

const motifs: Record<KiezName, Motif> = {
${out.join('\n')}
};

/** Linie im Innern und freie Balken: 1 : 12 des Felds */
const LINE = 100 / 12;
/** Unter diesem Feld fällt der Stern weg, er wäre kleiner als die Linie */
export const STAR_MIN = 32;

export const isKiezName = (name: string): name is KiezName => name in motifs;

/**
 * Quadratisches SVG mit dem Motiv in der Farbe \`c\`. \`px\` ist das Feld in Pixeln; \`star\` spart den Stern aus, wo
 * etwas an ist (gewählter Tab, Hauptaktion). \`uid\` macht die Masken-Ids je Instanz eindeutig (Web: ein Dokument).
 */
export function kiezSvg(name: KiezName, c: string, px: number, star: boolean, uid: string): string {
  const m = motifs[name];
  const lw = LINE / m.s;
  const stroke = \`stroke-width="\${lw}" stroke-linecap="round" stroke-linejoin="round"\`;
  const withStar = star && px >= STAR_MIN && m.star;
  const frontId = \`kf\${uid}\`;
  const backId = \`kb\${uid}\`;
  const defs: string[] = [];
  let body = '';
  if (m.back && m.front) {
    // Hinten: Linie, dort weggenommen, wo die vordere Form liegt
    defs.push(\`<mask id="\${backId}"><rect width="100" height="100" fill="#fff"/><path d="\${m.front}" fill="#000"/></mask>\`);
    body += \`<path d="\${m.back}" fill="none" stroke="\${c}" \${stroke} mask="url(#\${backId})"/>\`;
  }
  if (m.front) {
    const holes = m.cuts.map((d) => \`<path d="\${d}" fill="none" stroke="#000" \${stroke}/>\`).join('') + (withStar ? \`<path d="\${m.star}" fill="#000"/>\` : '');
    if (holes) defs.push(\`<mask id="\${frontId}"><rect width="100" height="100" fill="#fff"/>\${holes}</mask>\`);
    body += \`<path d="\${m.front}" fill="\${c}"\${holes ? \` mask="url(#\${frontId})"\` : ''}/>\`;
  }
  body += m.lines.map((d) => \`<path d="\${d}" fill="none" stroke="\${c}" \${stroke}/>\`).join('');
  if (!m.front && withStar) body += \`<path d="\${m.star}" fill="\${c}"/>\`;
  return (
    \`<svg width="\${px}" height="\${px}" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">\` +
    (defs.length ? \`<defs>\${defs.join('')}</defs>\` : '') +
    \`<g transform="translate(\${m.dx} \${m.dy}) scale(\${m.s})">\${body}</g></svg>\`
  );
}
`;
fs.writeFileSync(new URL('../../src/components/icons/kiezSvgs.ts', import.meta.url), ts);
console.log('ok');
