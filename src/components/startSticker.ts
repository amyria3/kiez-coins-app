import { t } from '@kiezcoins/sprache/texts';

/**
 * Sticker für den Startbildschirm (Daria, 27.12.2026: „ein paar von den ‚joyful‘ Stickern, dasselbe Prinzip, bei jedem
 * Klick kommt eins, vielleicht mit ‚Moment‘, ‚noch eine Sekunde‘, ‚90 %‘ und auch random positive Sätze“, dazu „2 / 3
 * einfach so und andere auf Klick“). Dieselben Formen wie die Sticker auf kiezcoins.de (`KcSticker` in
 * scripts/site/appstore-meldung.mjs): Zacken, Stern, Welle, Herz, gefüllt mit Tintenrand, Druckschatten und Papierrand,
 * kleine Handfehler. Formen mit Wort werden für längere Sätze breiter und zweizeilig.
 */

/** Senf, Rosa, Lila, Gelbgrün, Pfirsich, Papier wie auf der Webseite */
const COLORS = ['#F7B5D6', '#BBBCFF', '#C0DE71', '#F9A782', '#F0D266', '#FCFBF8'];
const INK = '#0D0E19';
const PAPER = '#FCFBF8';

/** Zuerst die Wartesätze in dieser Reihenfolge, danach gemischt mit den netten Sätzen */
const waiting = () => [t('Moment'), t('Noch eine Sekunde'), t('90 %')];
const friendly = () => [
  t('Juhu!'),
  t('Schön, dass Du da bist'),
  t('Gleich geht’s los'),
  t('Fast geschafft'),
  t('Heute wird ein guter Tag'),
  t('Hurra!'),
  t('Gut, dass es Dich gibt'),
  t('Yay!'),
];

type Random = () => number;

/** Kleiner Zufallsgenerator mit Saat, damit Handfehler und Reihenfolge je Start anders, im Lauf aber stabil sind */
export function seeded(seed = 1 + Math.floor(Math.random() * 2147483645)): Random {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const between = (r: Random, a: number, b: number) => a + (b - a) * r();

function spikes(r: Random, n: number, inner: number, wide: number) {
  let d = '';
  for (let i = 0; i < n * 2; i++) {
    const w = (i / (n * 2)) * Math.PI * 2 + between(r, -0.06, 0.06);
    const rad = i % 2 ? inner * between(r, 0.92, 1.06) : between(r, 0.8, 1);
    d += `${i ? 'L' : 'M'}${(Math.cos(w) * 44 * rad * wide).toFixed(1)} ${(Math.sin(w) * 44 * rad).toFixed(1)}`;
  }
  return `${d}Z`;
}

function wave(r: Random, wide: number) {
  const n = 14;
  let d = '';
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const b = ((i + 0.5) / n) * Math.PI * 2;
    const c = ((i + 1) / n) * Math.PI * 2;
    const ra = between(r, 39, 41);
    const q = between(r, 47, 49);
    if (!i) d = `M${(Math.cos(a) * ra * wide).toFixed(1)} ${(Math.sin(a) * ra).toFixed(1)}`;
    d += `Q${(Math.cos(b) * q * wide).toFixed(1)} ${(Math.sin(b) * q).toFixed(1)} ${(Math.cos(c) * ra * wide).toFixed(1)} ${(Math.sin(c) * ra).toFixed(1)}`;
  }
  return `${d}Z`;
}

const HEART = 'M0 38C-10 30-41 12-41-11C-41-27-29-37-17-37C-8-37-3-31 0-25C3-31 9-37 18-36C30-36 41-27 40-11C40 12 9 31 0 38Z';

/** Satz auf höchstens zwei Zeilen, getrennt am Leerzeichen nahe der Mitte */
function lines(phrase: string): string[] {
  if (phrase.length <= 8 || !phrase.includes(' ')) return [phrase];
  const middle = phrase.length / 2;
  let best = -1;
  for (let i = 0; i < phrase.length; i++) if (phrase[i] === ' ' && (best < 0 || Math.abs(i - middle) < Math.abs(best - middle))) best = i;
  return [phrase.slice(0, best), phrase.slice(best + 1)];
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** `wide`: Verhältnis Breite zu Höhe, damit der Platz auf dem Bildschirm passt */
export type Sticker = { svg: string; wide: number };

/** Jeder zweite Sticker trägt einen Satz (Formen reihum: Zacken, Stern, Welle, Herz) */
export const hasPhrase = (n: number) => n % 4 === 0 || n % 4 === 2;

/**
 * Zieht den nächsten Sticker. `n` zählt die Sticker dieses Starts, `phraseNo` die schon gezeigten Sätze: zuerst die
 * Wartesätze der Reihe nach, danach zufällig aus allen.
 */
export function nextSticker(r: Random, n: number, phraseNo: number): Sticker {
  const fill = COLORS[Math.floor(r() * COLORS.length)];
  let phrase = '';
  if (hasPhrase(n)) {
    const w = waiting();
    const all = [...friendly(), ...w];
    phrase = phraseNo < w.length ? w[phraseNo] : all[Math.floor(r() * all.length)];
  }
  const rows = phrase ? lines(phrase) : [];
  const longest = rows.reduce((m, row) => Math.max(m, row.length), 0);
  // Bis etwa 6 Zeichen rund, darüber in die Breite gezogen
  const wide = phrase ? Math.min(2.1, Math.max(1.45, longest / 5)) : 1;
  const d = !phrase ? (n % 4 === 1 ? spikes(r, 5, 0.5, 1) : HEART) : n % 4 === 2 ? wave(r, wide) : spikes(r, 12 + Math.round(wide * 3), 0.82, wide);
  // Text bleibt innerhalb der inneren Zacken: etwa 60 % der Formbreite, Zeichen ~0,62 der Schriftgröße
  const size = Math.min(rows.length > 1 ? 22 : 26, (88 * wide * 0.6) / (longest * 0.62 || 1));
  const box = 62 * wide;
  const lineHeight = size * 1.02;
  const y0 = size * 0.36 - ((rows.length - 1) * lineHeight) / 2;
  const text = rows
    .map(
      (row, i) =>
        `<text x="0" y="${(y0 + i * lineHeight).toFixed(1)}" text-anchor="middle" font-family="SpaceGrotesk_500Medium, Space Grotesk, sans-serif" font-weight="500" font-size="${size.toFixed(1)}" fill="${INK}" stroke="${PAPER}" stroke-width="3" paint-order="stroke" stroke-linejoin="round">${esc(row)}</text>`,
    )
    .join('');
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${(-box).toFixed(1)} -62 ${(box * 2).toFixed(1)} 124">` +
    `<g fill="${PAPER}" stroke="${PAPER}" stroke-width="12" stroke-linejoin="round"><path d="${d}"/><path d="${d}" transform="translate(4 4)"/></g>` +
    `<path d="${d}" transform="translate(4 4)" fill="${INK}"/>` +
    `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>` +
    (text ? `<g transform="rotate(-8)">${text}</g>` : '') +
    '</svg>';
  return { svg, wide };
}
