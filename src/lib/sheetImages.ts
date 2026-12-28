import { Platform } from 'react-native';

import { RICH, SHEET_RATIO, sheetMetrics } from '../components/TextSheets';
import { brandArt } from '@kiezcoins/ui/components/icons/brandArt';
import { tintWordmark } from '@kiezcoins/ui/components/icons/Brand';
import { KATER_RING_INK } from '@kiezcoins/ui/components/icons/katerAvatarSvg';
import { color, font } from '@kiezcoins/ui/theme/tokens';
import { onLookChange } from '@kiezcoins/ui/theme/look';

/**
 * Blätter eines Text-Posts als Bilder (Daria, 07.11.2026: „Slides verschicken, nicht raw Text“). Nur im Browser:
 * Jedes Blatt wird auf ein Canvas gezeichnet, 1080 × 1350 Pixel wie eine Instagram-Slide, mit denselben Maßen wie
 * in der App (sheetMetrics). Alles läuft ohne Warten, damit Safari das Teilen-Menü danach noch öffnen darf.
 */
export const SLIDE_WIDTH = 1080;

type Ctx = CanvasRenderingContext2D;

/** Grau für die Seitenzahl */
const MARK = '#A1A1A6';

/** SVG als Bild vorbereiten, damit das Zeichnen beim Teilen nicht warten muss */
function svgImage(xml: string): HTMLImageElement | null {
  if (Platform.OS !== 'web' || typeof Image === 'undefined') return null;
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;
  return img;
}

/** Wortbildmarke (Daria, 2026-11-15): Schriftzug in der Farbe des Namens, Kater mit dunkler Brille wie in der Marke */
const LOGO = brandArt.wortbildmarke;
/** Je Tinte einmal vorgeladen: beim Start und gleich nach einem Wechsel des Looks, damit sie beim Zeichnen bereitsteht */
const logoImages = new Map<string, HTMLImageElement | null>();
function logoImage() {
  const ink = color.sheet.ink;
  if (!logoImages.has(ink)) {
    logoImages.set(
      ink,
      svgImage(tintWordmark(LOGO.svg, ink).replace(/width="[^"]*" height="[^"]*"/, `width="${LOGO.width * 8}" height="${LOGO.height * 8}"`)),
    );
  }
  return logoImages.get(ink) ?? null;
}
logoImage();
onLookChange(logoImage);

/** Name: 3,7 % der Bildbreite, Laufweite −0,03 em (Maria, 22.12.2026: „Cat The Cäptn - etwas größer, Buchstabenabstand etwas kleiner“; vorher 3,4 %, ohne Laufweite) */
const NAME_SHARE = 0.037;
const NAME_TRACKING = -0.03;
/** Schriftzug so groß wie bei Namen in 0,034 Bildbreite mal 1,6 (Maria, 22.12.2026: „Etwas größer“, „Größer und vertikal zentrierter gegenüber @“, „Größer“). Seit der Name größer ist, bleibt der Schriftzug gleich groß. */
const MARK_GROW = (1.6 * 0.034) / NAME_SHARE;
/** Schriftzug um 11,25 % seiner Höhe angehoben (Maria, 22.12.2026: „und 2.5% nach oben“, „nochmal höher“, „1,25% höher“), wie in weiterposten/rahmen.ts */
const MARK_LIFT = 0.1125;
/** Kopfzeile über Fotos kleiner als auf Textblättern (Maria, 23.12.2026: „Kann der Schriftzug insgesamt kleiner?“, Vorschau mit 75 %: „klasse“), wie in weiterposten/rahmen.ts */
const PHOTO_HEAD_SCALE = 0.75;
/** Zusätzliche Luft zwischen „@“ und Schriftzug: 2,5 % seiner Breite (Maria, 22.12.2026: „hier 2.5% mehr Space“), wie in weiterposten/rahmen.ts */
const MARK_GAP = 0.025;
/**
 * Schriftzug „KiezCoins“ ohne Kater, aus der Wortbildmarke geschnitten: steht als „@ KiezCoins“ hinter dem Namen
 * (Maria, 2026-12-22). Maße in Einheiten der Wortbildmarke: oben Großbuchstaben, unten Grundlinie.
 */
const LETTERING = { x: 22, y: 4, width: 83, height: 19, capTop: 2.03, baseline: 17.9 };
const letteringImages = new Map<string, HTMLImageElement | null>();
function letteringImage() {
  const ink = color.sheet.ink;
  if (!letteringImages.has(ink)) {
    const { x, y, width, height } = LETTERING;
    letteringImages.set(
      ink,
      svgImage(
        tintWordmark(LOGO.svg, ink)
          .replace(/<g clip-path=[\s\S]*?<\/g>/, '')
          .replace(/width="[^"]*" height="[^"]*" viewBox="[^"]*"/, `width="${width * 8}" height="${height * 8}" viewBox="${x} ${y} ${width} ${height}"`),
      ),
    );
  }
  return letteringImages.get(ink) ?? null;
}
letteringImage();
onLookChange(letteringImage);

/** Ring um das Profilbild wie beim runden Kater in der App (katerAvatarSvg.ts): Tinte, Strich 92 auf 2204 */
const RING_SHARE = 92 / 2204;

/** Wer den Post geschrieben hat: oben über dem Titel, Profilbild und Name (Daria, 07.11.2026) */
export type SheetAuthor = { name: string; avatarUri?: string };

/** Profilbild laden, höchstens 3 Sekunden; ohne Bild oder bei Fehlern Initialen */
function loadAvatar(uri?: string): Promise<HTMLImageElement | null> {
  if (!uri || typeof Image === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    // Ohne CORS dürfte das Canvas danach nicht mehr als Bild gespeichert werden
    if (!uri.startsWith('data:') && !uri.startsWith('blob:')) img.crossOrigin = 'anonymous';
    const timer = setTimeout(() => resolve(null), 3000);
    img.onload = () => {
      clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    img.src = uri;
  });
}

/**
 * Profilbild rund im Ring wie überall in der App (Maria, 2026-12-22): Bild und Fläche enden in der Mitte des Rings,
 * sonst schimmert ein Saum außen herum (wie KATER_RING_INSET).
 */
function drawAvatar(ctx: Ctx, img: HTMLImageElement | null, name: string, x: number, y: number, d: number) {
  const stroke = d * RING_SHARE;
  const cx = x + d / 2;
  const cy = y + d / 2;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, d / 2 - stroke / 2, 0, Math.PI * 2);
  ctx.clip();
  if (img) {
    // Quadratisch aus der Mitte zuschneiden
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, x, y, d, d);
  } else {
    const g = ctx.createLinearGradient(x, y, x + d, y + d);
    g.addColorStop(0, '#7E94FF');
    g.addColorStop(1, '#FFB2E5');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, d, d);
    const initials = name
      .split(/[\s*]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join('');
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `600 ${Math.round(d * 0.4)}px "${font.regular}"`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(initials, x + d / 2, y + d / 2);
  }
  ctx.restore();
  ctx.beginPath();
  ctx.arc(cx, cy, d / 2 - stroke / 2, 0, Math.PI * 2);
  ctx.lineWidth = stroke;
  ctx.strokeStyle = KATER_RING_INK;
  ctx.stroke();
}

/** Zeilen umbrechen wie im Blatt: an Leerzeichen, harte Umbrüche bleiben, zu lange Wörter werden geteilt */
function wrap(ctx: Ctx, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width <= maxWidth) {
        line = next;
        continue;
      }
      if (line) lines.push(line);
      line = word;
      // Wort länger als die Zeile, z. B. ein langer Link
      while (ctx.measureText(line).width > maxWidth && line.length > 1) {
        let cut = line.length - 1;
        while (cut > 1 && ctx.measureText(line.slice(0, cut)).width > maxWidth) cut--;
        lines.push(line.slice(0, cut));
        line = line.slice(cut);
      }
    }
    lines.push(line);
  }
  return lines;
}

/** Eine Zeile zeichnen, Links und @Namen farbig wie im Blatt */
function drawLine(ctx: Ctx, line: string, x: number, y: number, align: 'left' | 'center', width: number, size: number) {
  const parts = line.split(RICH);
  const total = ctx.measureText(line).width;
  let cx = align === 'center' ? x + (width - total) / 2 : x;
  parts.forEach((part, i) => {
    if (!part) return;
    const rich = i % 2 === 1;
    ctx.fillStyle = rich ? color.sheet.link : color.sheet.ink;
    ctx.fillText(part, cx, y);
    const w = ctx.measureText(part).width;
    if (rich && !part.startsWith('@')) ctx.fillRect(cx, y + size * 0.42, w, Math.max(2, size * 0.06));
    cx += w;
  });
}

/**
 * Profilbild und Name in einer Zeile ab `top`; gibt die Unterkante zurück. `mark`: dahinter „@“ und der Schriftzug
 * „KiezCoins“, Großbuchstaben so hoch wie die des Namens, auf derselben Grundlinie (Maria, 2026-12-22).
 */
function drawAuthorRow(
  ctx: Ctx,
  name: string,
  avatar: HTMLImageElement | null,
  top: number,
  pad: number,
  innerWidth: number,
  align: 'left' | 'center' | 'right',
  mark: boolean,
  scale = 1,
): number {
  const W = ctx.canvas.width;
  const d = Math.round(SLIDE_WIDTH * 0.085 * scale);
  const nameSize = Math.round(SLIDE_WIDTH * NAME_SHARE * scale);
  ctx.font = `600 ${nameSize}px "${font.regular}"`;
  ctx.letterSpacing = `${NAME_TRACKING * nameSize}px`;
  const gap = Math.round(nameSize * 0.6);
  const cap = ctx.measureText('H').actualBoundingBoxAscent;
  const space = ctx.measureText(' ').width;
  const lettering = letteringImage();
  const withMark = mark && !!lettering?.complete && !!lettering.naturalWidth;
  const unit = (cap * MARK_GROW) / (LETTERING.baseline - LETTERING.capTop);
  const markText = '@';
  const markGap = space + MARK_GAP * LETTERING.width * unit;
  const markWidth = withMark ? space + ctx.measureText(markText).width + markGap + LETTERING.width * unit : 0;
  // Zu langer Name: mit „…“ kürzen statt zusammenzustauchen, wie in weiterposten/rahmen.ts (23.12.2026)
  const room = innerWidth - d - gap - markWidth;
  let shown = name;
  for (let chars = Array.from(name), n = chars.length - 1; ctx.measureText(shown).width > room && n > 0; n--) {
    shown = `${chars.slice(0, n).join('').trimEnd()}…`;
  }
  const nameWidth = Math.min(ctx.measureText(shown).width, room);
  const rowWidth = d + gap + nameWidth + markWidth;
  const x = align === 'center' ? Math.round((W - rowWidth) / 2) : align === 'right' ? Math.round(pad + innerWidth - rowWidth) : pad;
  drawAvatar(ctx, avatar, name, x, top, d);
  ctx.font = `600 ${nameSize}px "${font.regular}"`;
  ctx.fillStyle = color.sheet.ink;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  // Großbuchstaben mittig zum Profilbild
  const baseline = top + d / 2 + cap / 2;
  const nx = x + d + gap;
  ctx.fillText(shown, nx, baseline, nameWidth);
  if (withMark) {
    const ax = nx + nameWidth + space;
    ctx.fillText(markText, ax, baseline);
    const lx = ax + ctx.measureText(markText).width + markGap;
    // Schriftzug mittig zum „@“: Mitte seiner Großbuchstaben auf die Mitte des „@“
    const at = ctx.measureText(markText);
    const atMiddle = baseline + (at.actualBoundingBoxDescent - at.actualBoundingBoxAscent) / 2;
    const markTop = atMiddle - ((LETTERING.capTop + LETTERING.baseline) / 2) * unit - MARK_LIFT * LETTERING.height * unit;
    ctx.drawImage(lettering!, lx, markTop, LETTERING.width * unit, LETTERING.height * unit);
  }
  ctx.letterSpacing = '0px';
  return top + d;
}

/**
 * Unten: Seitenzahl links in Grau, rechts das Logo (Daria, 07.11.2026; seit 2026-11-12 das neue Logo mit Kater und Schriftzug).
 * `bottom` ist die Unterkante. `logo: false` lässt das Logo weg (Wasserzeichen entfernt, Daria, 2026-11-10).
 */
function drawFooter(ctx: Ctx, bottom: number, pad: number, index: number, count: number, logo = true) {
  const W = ctx.canvas.width;
  const markSize = SLIDE_WIDTH * 0.03;
  // So hoch wie vorher der Kater neben „KiezCoins“
  const logoH = Math.round(SLIDE_WIDTH * 0.034 * 1.7);
  const logoImg = logoImage();
  if (logo && logoImg?.complete && logoImg.naturalWidth) {
    const lw = Math.round((logoH * LOGO.width) / LOGO.height);
    ctx.drawImage(logoImg, W - pad - lw, bottom - logoH, lw, logoH);
  }
  if (count > 1) {
    ctx.font = `${markSize}px "${font.regular}"`;
    ctx.fillStyle = MARK;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`${index + 1}/${count}`, pad, bottom);
  }
}

function drawSheet(
  text: string,
  title: string | undefined,
  index: number,
  count: number,
  fontKey: string | undefined,
  author: SheetAuthor | undefined,
  avatar: HTMLImageElement | null,
): HTMLCanvasElement {
  const W = SLIDE_WIDTH;
  const H = Math.round(W * SHEET_RATIO);
  const m = sheetMetrics(W, fontKey);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = color.sheet.paper;
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'left';
  const align = m.body.textAlign === 'center' ? 'center' : 'left';
  let y = m.padY;

  // Oben: Profilbild und Name, der Text rückt dafür etwas nach unten (Daria, 07.11.2026)
  if (author?.name.trim()) {
    const top = Math.round(m.padY * 0.42);
    const bottomOfRow = drawAuthorRow(ctx, author.name.trim(), avatar, top, m.pad, m.innerWidth, align, true);
    y = Math.max(y, bottomOfRow + Math.round(W * 0.06));
  }

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  if (index === 0 && title?.trim()) {
    ctx.font = `${m.title.fontSize}px "${m.title.fontFamily}"`;
    for (const line of wrap(ctx, title.trim(), m.innerWidth)) {
      drawLine(ctx, line, m.pad, y + m.title.lineHeight / 2, align, m.innerWidth, m.title.fontSize);
      y += m.title.lineHeight;
    }
    y += m.titleGap;
  }

  ctx.font = `${m.body.fontSize}px "${m.body.fontFamily}"`;
  for (const line of wrap(ctx, text, m.innerWidth)) {
    drawLine(ctx, line, m.pad, y + m.body.lineHeight / 2, align, m.innerWidth, m.body.fontSize);
    y += m.body.lineHeight;
  }

  // Unten: Seitenzahl links in Grau, Logo rechts (Daria, 07.11.2026). Steht oben „@ KiezCoins“, fällt das Logo weg:
  // zweimal dieselbe Marke ist zu viel (Maria, 2026-12-22).
  drawFooter(ctx, H - Math.round(m.padY * 0.38), m.pad, index, count, !author?.name.trim());
  return canvas;
}

function canvasToFile(canvas: HTMLCanvasElement, name: string, type = 'image/png'): File {
  const data = canvas.toDataURL(type, 0.92);
  const bytes = atob(data.split(',')[1]);
  const buffer = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) buffer[i] = bytes.charCodeAt(i);
  return new File([buffer], name, { type });
}

/** Alle Blätter als PNG-Dateien, oben Profilbild und Name, unten das Logo. `null` außerhalb des Browsers. */
export async function sheetImageFiles(
  pages: string[],
  title?: string,
  fontKey?: string,
  author?: SheetAuthor,
): Promise<File[] | null> {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return null;
  const avatar = await loadAvatar(author?.avatarUri);
  const draw = (img: HTMLImageElement | null) =>
    pages.map((p, i) =>
      canvasToFile(
        drawSheet(p, title, i, pages.length, fontKey, author, img),
        `kiezcoins-${String(i + 1).padStart(2, '0')}.png`,
      ),
    );
  try {
    return draw(avatar);
  } catch {
    // Profilbild ohne Freigabe für Canvas: dann mit Initialen
    return draw(null);
  }
}

/** Bild aus einer Datei laden; `null` bei Fehlern */
function loadBlobImage(blob: Blob): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

/** Wie die Fotos beim Teilen aussehen: mit Rahmen, mit Wasserzeichen (Kater und „KiezCoins“) im Rahmen */
export type PhotoLook = { frame: boolean; watermark: boolean };
export const FULL_LOOK: PhotoLook = { frame: true, watermark: true };

/**
 * Fotos eines Posts zum Teilen in einem weißen Rahmen (Daria, 07.11.2026): oben links Profilbild und Name, unten
 * rechts Kater und „KiezCoins“, links und rechts etwas Rand. Lässt sich ein Foto nicht zeichnen, bleibt es, wie es ist.
 * Ohne Rahmen gehen die Fotos unverändert raus; ohne Wasserzeichen fehlen Kater und „KiezCoins“ unten, der Rand
 * unten wird dann so schmal wie an den Seiten, außer es steht eine Seitenzahl dort (Daria, 2026-11-10).
 */
export async function framePhotoFiles(files: File[], author?: SheetAuthor, look: PhotoLook = FULL_LOOK): Promise<File[]> {
  if (Platform.OS !== 'web' || typeof document === 'undefined' || !look.frame) return files;
  const avatar = await loadAvatar(author?.avatarUri);
  const name = author?.name.trim();
  return Promise.all(
    files.map(async (file, i) => {
      const photo = await loadBlobImage(file);
      if (!photo?.naturalWidth) return file;
      const W = SLIDE_WIDTH;
      const side = Math.round(W * 0.06);
      const inner = W - 2 * side;
      // Seitenverhältnis bleibt zwischen 4:3 quer und 4:5 hoch; was darüber hinausgeht, wird mittig beschnitten
      const ratio = Math.min(1.25, Math.max(0.75, photo.naturalHeight / photo.naturalWidth));
      const srcW = Math.min(photo.naturalWidth, photo.naturalHeight / ratio);
      const srcH = srcW * ratio;
      const headH = name ? Math.round(W * 0.17) : side;
      // Das Logo steht ohne Namen unten, mit Namen als „@ KiezCoins“ oben (Maria, 2026-12-22)
      const footLogo = look.watermark && !name;
      const footH = footLogo || files.length > 1 ? Math.round(W * 0.15) : side;
      // Jede Folie genau 4:5 wie die Textblätter, wie in weiterposten/rahmen.ts (Maria, 23.12.2026: schwarze Streifen
      // auf Instagram). Rest in Papierfarbe, Kopfzeile und Foto zusammen in der Mitte, ein hohes Foto kleiner.
      const H = Math.round(W * SHEET_RATIO);
      const ph = Math.min(Math.round(inner * ratio), H - headH - footH);
      const pw = Math.round(ph / ratio);
      const px = Math.round((W - pw) / 2);
      const shift = Math.floor((H - headH - ph - footH) / 2);
      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = color.sheet.paper;
      ctx.fillRect(0, 0, W, canvas.height);
      if (name) {
        const d = Math.round(W * 0.085 * PHOTO_HEAD_SCALE);
        // Kopfzeile über dem Foto rechtsbündig (Maria, 22.12.2026: erst „zentriert“ versucht, dann „Rechtsbündig“), wie in weiterposten/rahmen.ts.
        // Bündig mit dem Foto, nicht mit dem Rand der Folie (Maria, 23.12.2026: „macht keinen Sinn, wenn die Zeile so weit rechts ist“)
        drawAuthorRow(ctx, name, avatar, shift + Math.round((headH - d) / 2), px, pw, 'right', look.watermark, PHOTO_HEAD_SCALE);
      }
      ctx.save();
      ctx.beginPath();
      const r = Math.round(W * 0.02);
      ctx.roundRect(px, headH + shift, pw, ph, r);
      ctx.clip();
      ctx.drawImage(photo, (photo.naturalWidth - srcW) / 2, (photo.naturalHeight - srcH) / 2, srcW, srcH, px, headH + shift, pw, ph);
      ctx.restore();
      // Seitenzahl und Logo ebenso bündig mit dem Foto
      drawFooter(ctx, canvas.height - Math.round(footH * 0.36), px, i, files.length, footLogo);
      URL.revokeObjectURL(photo.src);
      try {
        return canvasToFile(canvas, `kiezcoins-${String(i + 1).padStart(2, '0')}.jpg`, 'image/jpeg');
      } catch {
        // Profilbild ohne Freigabe fürs Canvas: Foto ohne Rahmen
        return file;
      }
    }),
  );
}

/**
 * Bilder teilen, wahlweise mit Text: über das Teilen-Menü, wenn der Browser Dateien teilen kann, sonst als Download.
 * `false`, wenn beides nicht geht.
 */
export async function shareImageFiles(
  files: File[],
  text?: string,
): Promise<'shared' | 'cancelled' | 'downloaded' | false> {
  const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
  if (typeof nav.share === 'function' && nav.canShare?.({ files })) {
    try {
      await nav.share(text ? { files, text } : { files });
      return 'shared';
    } catch (error) {
      // Nur Schließen durch die Person ist ein Abbruch. Lehnt der Browser ab (Chrome am Mac, 28.12.2026: „Permission
      // denied“), werden die Bilder wie ohne Teilen-Menü heruntergeladen.
      if ((error as Error)?.name === 'AbortError') return 'cancelled';
    }
  }
  try {
    for (const file of files) {
      const url = URL.createObjectURL(file);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    return 'downloaded';
  } catch {
    return false;
  }
}
