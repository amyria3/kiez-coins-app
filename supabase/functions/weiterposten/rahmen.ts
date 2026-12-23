// Rahmen für Weiterposts (Daria, 13.11.2026): dasselbe Bild wie beim Teilen im Browser (src/lib/sheetImages.ts,
// framePhotoFiles), hier auf dem Server gezeichnet, damit es auf allen Geräten gleich aussieht.
// Weißer Rand, oben rechts Profilbild und „Name @ KiezCoins“ (ohne Namen unten rechts das Logo), Foto mit runden Ecken,
// bei mehreren Fotos unten links die Seitenzahl.
// Die Deno-Fassung: Die npm-Fassung braucht eine native Datei, die es im Supabase-Edge-Runtime nicht gibt
// (Absturz beim Start, 13.11.2026).
import { Image, TextLayout } from 'https://deno.land/x/imagescript@1.3.0/mod.ts';
import { decodeBase64 } from 'jsr:@std/encoding@1/base64';

import { LOGO_PNG } from './logo.ts';
import { VIDEO_HEAD_SCALE, type VideoFrame, videoFrameSize } from './video.ts';
import { SCHRIFTZUG_BASELINE, SCHRIFTZUG_CAP_TOP, SCHRIFTZUG_PNG } from './schriftzug.ts';

// imagescript schreibt Text über Deno.core.encode, das es seit Deno 2 nicht mehr gibt. Ersatz mit TextEncoder.
const deno = Deno as unknown as { core?: { encode?: unknown; decode?: unknown } };
if (!deno.core?.encode) {
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const core = { ...(deno.core ?? {}), encode: (s: string) => encoder.encode(s), decode: (b: Uint8Array) => decoder.decode(b) };
  try {
    Object.defineProperty(Deno, 'core', { value: core, configurable: true });
  } catch {
    // Dann ohne Namen im Rahmen (renderText schlägt fehl, siehe unten)
  }
}

export type Look = { frame: boolean; watermark: boolean };
export const FULL_LOOK: Look = { frame: true, watermark: true };

const W = 1080;
const PAPER = 0xffffffff;
const INK = 0x232326ff;
/** Seitenzahl in Grau wie beim Teilen (MARK in src/lib/sheetImages.ts) */
const PAGE_INK = 0xa1a1a6ff;
/** Schrift wie in der App (Karla, halbfett). Lädt beim ersten Rahmen, danach aus dem Speicher. */
const FONT_URL = 'https://cdn.jsdelivr.net/npm/@expo-google-fonts/karla@0.4.2/600SemiBold/Karla_600SemiBold.ttf';

let fontBytes: Promise<Uint8Array | null> | undefined;
function loadFont() {
  fontBytes ??= fetch(FONT_URL)
    .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error(`font ${res.status}`))))
    .then((buffer) => new Uint8Array(buffer))
    .catch(() => {
      fontBytes = undefined;
      return null;
    });
  return fontBytes;
}

let logo: Promise<Image> | undefined;
const loadLogo = () => (logo ??= Image.decode(decodeBase64(LOGO_PNG)) as Promise<Image>);
let lettering: Promise<Image> | undefined;
const loadLettering = () => (lettering ??= Image.decode(decodeBase64(SCHRIFTZUG_PNG)) as Promise<Image>);

/** Ring um das Profilbild wie beim runden Kater in der App (src/components/icons/katerAvatarSvg.ts) */
const RING_INK = [0x00, 0x00, 0x27];
const RING_SHARE = 92 / 2204;
/** Name: 3,7 % der Bildbreite, Laufweite −0,03 em (Maria, 22.12.2026: „Cat The Cäptn - etwas größer, Buchstabenabstand etwas kleiner“; vorher 3,4 %, ohne Laufweite) */
const NAME_SHARE = 0.037;
const NAME_TRACKING = -0.03;
/** Schriftzug so groß wie bei Namen in 0,034 Bildbreite mal 1,6 (Maria, 22.12.2026: „Etwas größer“, „Größer und vertikal zentrierter gegenüber @“, „Größer“). Seit der Name größer ist, bleibt der Schriftzug gleich groß. */
const MARK_GROW = (1.6 * 0.034) / NAME_SHARE;
/** Schriftzug um 11,25 % seiner Höhe angehoben (Maria, 22.12.2026: „und 2.5% nach oben“, „nochmal höher“, „1,25% höher“), wie in sheetImages.ts */
const MARK_LIFT = 0.1125;
/** Zusätzliche Luft zwischen „@“ und Schriftzug: 2,5 % seiner Breite (Maria, 22.12.2026: „hier 2.5% mehr Space“), wie in sheetImages.ts */
const MARK_GAP = 0.025;
/** Text in vierfacher Größe setzen und verkleinern: imagescript rundet jeden Vorschub auf, in Originalgröße stehen die Buchstaben sonst ~3 % zu weit auseinander (Maria, 22.12.2026: „Buchstaben etwas zusammenrücken“) */
const TEXT_SUPERSAMPLE = 4;

/** Oberkante der Großbuchstaben und Grundlinie in einem Textbild dieser Schrift und Größe (am „H“ gemessen) */
/**
 * Text mit Laufweite: imagescript kennt keine. Jeder Buchstabe wird einzeln gesetzt, an der Stelle, an der er im ganzen
 * Text stünde (Breite des Texts bis zu ihm minus seine eigene Breite, so bleibt die Unterschneidung), und dann um
 * `track` je vorangehenden Buchstaben verschoben. Alle Bilder dieser Schrift und Größe sind gleich hoch.
 */
async function trackedText(font: Uint8Array, size: number, text: string, track: number, ink = INK): Promise<Image> {
  const layout = new TextLayout({ wrapStyle: 'char', maxWidth: 1_000_000 });
  const render = async (t: string) => (await Image.renderText(font, size, t, ink, layout)) as Image;
  const whole = await render(text);
  if (!track) return whole;
  const chars = Array.from(text);
  const out = new Image(Math.max(1, whole.width + track * (chars.length - 1)), whole.height);
  for (let i = 0; i < chars.length; i++) {
    if (!chars[i].trim()) continue;
    const glyph = await render(chars[i]);
    const upTo = i ? await render(chars.slice(0, i + 1).join('')) : glyph;
    out.composite(glyph, upTo.width - glyph.width + track * i, 0);
  }
  return out;
}

async function capLines(font: Uint8Array, size: number, glyph = 'H'): Promise<{ top: number; baseline: number }> {
  const h = (await Image.renderText(font, size, glyph, INK)) as Image;
  let top = -1;
  let bottom = -1;
  for (let y = 1; y <= h.height; y++) {
    for (let x = 1; x <= h.width; x++) {
      if ((h.getPixelAt(x, y) & 0xff) > 127) {
        if (top < 0) top = y - 1;
        bottom = y;
        break;
      }
    }
  }
  return top < 0 ? { top: 0, baseline: h.height } : { top, baseline: bottom };
}

/** Profilbild rund; ohne Bild ein Verlauf in Lila und Rosa mit Initialen wie in der App */
async function avatarFill(d: number, name: string, bytes: Uint8Array | undefined, font: Uint8Array | null): Promise<Image> {
  if (bytes) {
    try {
      const img = (await Image.decode(bytes)) as Image;
      const side = Math.min(img.width, img.height);
      img.crop(Math.round((img.width - side) / 2), Math.round((img.height - side) / 2), side, side);
      img.resize(d, d);
      return img.cropCircle();
    } catch {
      // Initialen
    }
  }
  const from = [0x7e, 0x94, 0xff];
  const to = [0xff, 0xb2, 0xe5];
  const circle = new Image(d, d).fill((x, y) => {
    const t = (x + y) / (2 * d);
    const [r, g, b] = from.map((c, i) => Math.round(c + (to[i] - c) * t));
    return Image.rgbaToColor(r, g, b, 255);
  });
  const initials = name
    .split(/[\s*]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
  if (font && initials) {
    const text = (await Image.renderText(font, Math.round(d * 0.4), initials, 0xffffffff)) as Image;
    circle.composite(text, Math.round((d - text.width) / 2), Math.round((d - text.height) / 2));
  }
  return circle.cropCircle();
}

/**
 * Profilbild rund im Ring wie überall in der App (Maria, 2026-12-22): Bild und Fläche enden in der Mitte des Rings,
 * der Ring ist an beiden Kanten geglättet.
 */
async function avatarImage(d: number, name: string, bytes: Uint8Array | undefined, font: Uint8Array | null): Promise<Image> {
  const stroke = d * RING_SHARE;
  const inner = Math.round(d - stroke);
  const fill = await avatarFill(inner, name, bytes, font);
  const out = new Image(d, d);
  const offset = Math.round((d - inner) / 2);
  out.composite(fill, offset, offset);
  const c = d / 2;
  const outer = d / 2;
  const innerEdge = d / 2 - stroke;
  const [r, g, b] = RING_INK;
  for (let y = 1; y <= d; y++) {
    for (let x = 1; x <= d; x++) {
      const dist = Math.hypot(x - 0.5 - c, y - 0.5 - c);
      const a = Math.max(0, Math.min(1, outer - dist, dist - innerEdge));
      if (a <= 0) continue;
      const under = out.getPixelAt(x, y);
      const ua = (under & 0xff) / 255;
      const oa = a + ua * (1 - a);
      const mix = (ring: number, base: number) => Math.round((ring * a + base * ua * (1 - a)) / oa);
      out.setPixelAt(
        x,
        y,
        Image.rgbaToColor(mix(r, (under >>> 24) & 0xff), mix(g, (under >>> 16) & 0xff), mix(b, (under >>> 8) & 0xff), Math.round(oa * 255)),
      );
    }
  }
  return out;
}

/** Kopfzeile über Fotos kleiner (Maria, 23.12.2026: „Kann der Schriftzug insgesamt kleiner?“, Vorschau mit 75 %: „klasse“), wie in sheetImages.ts */
const PHOTO_HEAD_SCALE = 0.75;

/**
 * Kopfzeile: Profilbild und „Name @ KiezCoins“, rechtsbündig an `right` (Maria, 22.12.2026: erst „zentriert“ versucht,
 * dann „Rechtsbündig“), wie in sheetImages.ts. `scale` verkleinert alles (Videos: 0,75, Maria 2026-12-23).
 */
async function drawHead(
  canvas: Image,
  name: string,
  avatar: Uint8Array | undefined,
  look: Look,
  font: Uint8Array | null,
  box: { top: number; height: number; right: number; maxWidth: number; scale: number },
) {
  const d = Math.round(W * 0.085 * box.scale);
  const top = box.top + Math.round((box.height - d) / 2);
  if (!font) {
    canvas.composite(await avatarImage(d, name, avatar, font), box.right - d, top);
    return;
  }
  const nameSize = Math.round(W * NAME_SHARE * box.scale);
  const nameGap = Math.round(nameSize * 0.6);
  const space = Math.round(nameSize * 0.26);
  const big = nameSize * TEXT_SUPERSAMPLE;
  const bigLines = await capLines(font, big);
  const atLines = await capLines(font, big, '@');
  const cap = (bigLines.baseline - bigLines.top) / TEXT_SUPERSAMPLE;
  // Schriftzug: Großbuchstaben höher als die des Namens
  const mark = look.watermark ? ((await loadLettering()).clone() as Image) : undefined;
  const markScale = (cap * MARK_GROW) / (SCHRIFTZUG_BASELINE - SCHRIFTZUG_CAP_TOP);
  if (mark) {
    const w = Math.round(mark.width * markScale);
    const h = Math.round(mark.height * markScale);
    // in Halbschritten verkleinern, sonst franst der Schriftzug aus (bilineare Skalierung lässt Pixel aus)
    while (mark.width >= w * 2) mark.resize(Math.round(mark.width / 2), Math.round(mark.height / 2));
    mark.resize(w, h);
  }
  const markGap = mark ? space + Math.round(MARK_GAP * mark.width) : 0;
  const markWidth = mark ? markGap + mark.width : 0;
  const maxWidth = box.maxWidth - d - nameGap - markWidth;
  // Zu langer Name: mit „…“ kürzen statt mitten im Buchstaben abschneiden; das „@“ bleibt stehen (23.12.2026)
  const render = async (shown: string) => {
    const t = await trackedText(font, big, mark ? `${shown} @` : shown, Math.round(NAME_TRACKING * big));
    // in Halbschritten verkleinern: ein Sprung um 4 lässt bei bilinearer Skalierung Pixel aus, die Schrift wird dünn
    for (let f = TEXT_SUPERSAMPLE; f > 1; f /= 2) t.resize(Math.max(1, Math.round(t.width / 2)), Math.max(1, Math.round(t.height / 2)));
    return t;
  };
  let text = await render(name);
  for (let chars = Array.from(name), n = chars.length - 1; text.width > maxWidth && n > 0; n--) {
    text = await render(`${chars.slice(0, n).join('').trimEnd()}…`);
  }
  if (text.width > maxWidth) text.crop(0, 0, maxWidth, text.height);
  const left = box.right - (d + nameGap + text.width + markWidth);
  canvas.composite(await avatarImage(d, name, avatar, font), left, top);
  const x = left + d + nameGap;
  // Großbuchstaben des Namens mittig zum Profilbild
  const baseline = Math.round(top + d / 2 + cap / 2);
  canvas.composite(text, x, Math.round(baseline - bigLines.baseline / TEXT_SUPERSAMPLE));
  if (mark) {
    // Schriftzug mittig zum „@“: Mitte seiner Großbuchstaben auf die Mitte des „@“
    const atMiddle = baseline + ((atLines.top + atLines.baseline) / 2 - bigLines.baseline) / TEXT_SUPERSAMPLE;
    const markMiddle = ((SCHRIFTZUG_CAP_TOP + SCHRIFTZUG_BASELINE) / 2) * markScale;
    canvas.composite(mark, x + text.width + markGap, Math.round(atMiddle - markMiddle - MARK_LIFT * mark.height));
  }
}

/**
 * Foto im Rahmen als JPEG. `author.avatar`: Bytes des Profilbilds, falls vorhanden.
 * Maße wie in framePhotoFiles: 1080 breit, Rand 6 %, Foto zwischen 4:3 quer und 4:5 hoch, mittig beschnitten;
 * die ganze Folie ist immer 1080 × 1350 (4:5, Instagram).
 */
export async function framePhoto(
  photoBytes: Uint8Array,
  author: { name: string; avatar?: Uint8Array } | undefined,
  look: Look,
  page?: { index: number; count: number },
): Promise<{ bytes: Uint8Array; width: number; height: number }> {
  const photo = (await Image.decode(photoBytes)) as Image;
  const name = author?.name.trim();
  const paged = !!page && page.count > 1;
  const font = name || paged ? await loadFont() : null;

  const side = Math.round(W * 0.06);
  const inner = W - 2 * side;
  const ratio = Math.min(1.25, Math.max(0.75, photo.height / photo.width));
  const srcW = Math.min(photo.width, photo.height / ratio);
  const srcH = srcW * ratio;
  const headH = name ? Math.round(W * 0.17) : side;
  // Mit Namen steht die Marke oben als „@ KiezCoins“, unten fällt das Logo weg (Maria, 2026-12-22)
  const footLogo = look.watermark && !name;
  const footH = footLogo || paged ? Math.round(W * 0.15) : side;
  // Jede Folie ist genau 4:5 wie eine Instagram-Slide (Maria, 23.12.2026): flachere Folien bekamen in der großen
  // Instagram-Ansicht schwarze Streifen, höhere schneidet Instagram im Feed ab. Der Rest ist Papierfarbe; Kopfzeile
  // und Foto stehen zusammen in der Mitte, die Seitenzahl bleibt unten. Ein hohes Foto wird kleiner und mittig gesetzt.
  const H = Math.round(W * 1.25);
  const ph = Math.min(Math.round(inner * ratio), H - headH - footH);
  const pw = Math.round(ph / ratio);
  const photoLeft = Math.round((W - pw) / 2);
  const shift = Math.floor((H - headH - ph - footH) / 2);
  const photoTop = headH + shift;

  const canvas = new Image(W, H).fill(PAPER);

  // Kopfzeile, Logo und Seitenzahl bündig mit dem Foto, nicht mit dem Rand der Folie; ein hohes Foto ist schmaler
  // (Maria, 23.12.2026: „macht keinen Sinn, wenn die Zeile so weit rechts ist“)
  if (name) await drawHead(canvas, name, author?.avatar, look, font, { top: shift, height: headH, right: photoLeft + pw, maxWidth: pw, scale: PHOTO_HEAD_SCALE });

  photo.crop(Math.round((photo.width - srcW) / 2), Math.round((photo.height - srcH) / 2), Math.round(srcW), Math.round(srcH));
  photo.resize(pw, ph);
  photo.roundCorners(Math.round(W * 0.02));
  canvas.composite(photo, photoLeft, photoTop);

  const bottom = H - Math.round(footH * 0.36);
  if (footLogo) {
    const mark = await loadLogo();
    canvas.composite(mark, photoLeft + pw - mark.width, bottom - mark.height);
  }
  if (paged && font) {
    // Seitenzahl wie beim Teilen: 3 % der Breite, Unterkante des Schriftfelds auf `bottom`
    const size = Math.round(W * 0.03);
    const big = size * TEXT_SUPERSAMPLE;
    const label = await trackedText(font, big, `${page!.index + 1}/${page!.count}`, 0, PAGE_INK);
    for (let f = TEXT_SUPERSAMPLE; f > 1; f /= 2) label.resize(Math.max(1, Math.round(label.width / 2)), Math.max(1, Math.round(label.height / 2)));
    canvas.composite(label, photoLeft, bottom - label.height);
  }

  return { bytes: await canvas.encodeJPEG(90), width: W, height: H };
}

/**
 * Rahmen für ein Video als PNG mit durchsichtigem Fenster (runde Ecken wie bei Fotos). Das Video selbst setzt der
 * Workflow `video-rahmen` mit ffmpeg darunter; hier fehlt dafür die Rechenzeit.
 */
export async function frameVideo(
  vw: number,
  vh: number,
  author: { name: string; avatar?: Uint8Array } | undefined,
  look: Look,
  reel = false,
): Promise<{ png: Uint8Array } & VideoFrame> {
  const name = author?.name.trim();
  const footLogo = look.watermark && !name;
  const size = videoFrameSize(vw, vh, !!name, footLogo, reel);
  const canvas = new Image(size.W, size.H).fill(PAPER);
  if (name) {
    const font = await loadFont();
    await drawHead(canvas, name, author?.avatar, look, font, {
      top: size.top,
      height: size.y - size.top,
      right: size.x + size.w,
      maxWidth: size.w,
      scale: VIDEO_HEAD_SCALE,
    });
  }
  if (footLogo) {
    const mark = (await loadLogo()).clone() as Image;
    mark.resize(Math.round(mark.width * VIDEO_HEAD_SCALE), Math.round(mark.height * VIDEO_HEAD_SCALE));
    const bottom = size.y + size.h + size.foot - Math.round(size.foot * 0.36);
    canvas.composite(mark, size.x + size.w - mark.width, bottom - mark.height);
  }
  // Fenster ausstanzen: innen durchsichtig, an den Ecken weich in die Papierfarbe
  const r = Math.round(W * 0.02);
  for (let y = 0; y < size.h; y++) {
    for (let x = 0; x < size.w; x++) {
      const cx = x < r ? r - x - 0.5 : x >= size.w - r ? x - (size.w - r) + 0.5 : 0;
      const cy = y < r ? r - y - 0.5 : y >= size.h - r ? y - (size.h - r) + 0.5 : 0;
      const a = cx && cy ? Math.max(0, Math.min(1, Math.hypot(cx, cy) - r + 0.5)) : 0;
      canvas.setPixelAt(size.x + x + 1, size.y + y + 1, (PAPER & 0xffffff00) | Math.round(a * 255));
    }
  }
  return { png: await canvas.encode(), ...size };
}
