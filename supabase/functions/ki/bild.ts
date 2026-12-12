// Bilder für create_post und create_riddle (Daria, 12.12.2026): laden, prüfen und wie die App als JPEG speichern.
// Die reine Logik (Kopf lesen, Drehung in bildkopf.ts, erlaubte Adressen in mcp.ts) ist getestet.
import { Image } from 'https://deno.land/x/imagescript@1.3.0/mod.ts';

import { flattenOnWhite, imageInfo, orientPixels } from './bildkopf.ts';
import { IMAGE_MAX_BYTES, IMAGE_MAX_EDGE, IMAGE_MAX_PIXELS, safeImageUrl, sniffImageType, unreadableImageMessage } from './mcp.ts';

/** Fehler mit einer Meldung für die Person; die KI gibt sie weiter */
export class ImageError extends Error {}

const MAX_REDIRECTS = 3;

/** Bild von einer öffentlichen https-Adresse holen. Jede Weiterleitung wird wie die Adresse selbst geprüft. */
async function download(start: string): Promise<Uint8Array> {
  let url = start;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!safeImageUrl(url)) throw new ImageError('Die Bildadresse muss eine öffentliche https-Adresse sein.');
    const res = await fetch(url, {
      redirect: 'manual',
      signal: AbortSignal.timeout(15_000),
      headers: { Accept: 'image/jpeg, image/png' },
    }).catch(() => {
      throw new ImageError('Das Bild ließ sich nicht laden.');
    });
    if (res.status >= 300 && res.status < 400) {
      const next = res.headers.get('location');
      await res.body?.cancel();
      if (!next) break;
      url = new URL(next, url).href;
      continue;
    }
    if (!res.ok || !res.body) throw new ImageError(`Das Bild ließ sich nicht laden (HTTP ${res.status}).`);
    if (Number(res.headers.get('content-length') ?? 0) > IMAGE_MAX_BYTES) {
      await res.body.cancel();
      throw new ImageError('Das Bild ist größer als 10 MB.');
    }
    // Gestückelt lesen und bei 10 MB abbrechen, auch wenn der Server keine Länge nennt
    const parts: Uint8Array[] = [];
    let size = 0;
    for await (const part of res.body) {
      size += part.length;
      if (size > IMAGE_MAX_BYTES) throw new ImageError('Das Bild ist größer als 10 MB.');
      parts.push(part);
    }
    const bytes = new Uint8Array(size);
    let at = 0;
    for (const part of parts) {
      bytes.set(part, at);
      at += part.length;
    }
    return bytes;
  }
  throw new ImageError('Die Bildadresse leitet zu oft weiter.');
}

/**
 * Wie uploadPhoto in der App: JPEG mit Qualität 85, längste Kante höchstens 2048 px, EXIF-Drehung in den Pixeln,
 * durchsichtige Stellen auf Weiß.
 * Neu kodiert, damit keine Metadaten (etwa der Aufnahmeort) mitgehen.
 */
async function toJpeg(bytes: Uint8Array): Promise<Uint8Array> {
  if (bytes.length > IMAGE_MAX_BYTES) throw new ImageError('Das Bild ist größer als 10 MB.');
  const info = imageInfo(bytes);
  if (!info) throw new ImageError(`Das Bild muss ein JPEG oder PNG sein (erkannt: ${sniffImageType(bytes)}, ${bytes.length} Bytes).`);
  if (info.width * info.height > IMAGE_MAX_PIXELS) throw new ImageError('Das Bild hat zu viele Pixel (höchstens 40 Megapixel).');
  const decoded = await Image.decode(bytes).catch(() => {
    throw new ImageError(unreadableImageMessage(bytes));
  });
  if (!(decoded instanceof Image)) throw new ImageError('Das Bild muss ein JPEG oder PNG sein.');
  let img = decoded;
  if (Math.max(img.width, img.height) > IMAGE_MAX_EDGE) {
    if (img.width >= img.height) img.resize(IMAGE_MAX_EDGE, Image.RESIZE_AUTO);
    else img.resize(Image.RESIZE_AUTO, IMAGE_MAX_EDGE);
  }
  if (info.format === 'png') flattenOnWhite(img.bitmap);
  if (info.orientation > 1) {
    const src = new Uint32Array(img.bitmap.buffer, img.bitmap.byteOffset, img.width * img.height);
    const turned = orientPixels(src, img.width, img.height, info.orientation);
    const out = new Image(turned.width, turned.height);
    new Uint32Array(out.bitmap.buffer, out.bitmap.byteOffset, turned.width * turned.height).set(turned.data);
    img = out;
  }
  return img.encodeJPEG(85);
}

/** Bild aus der Eingabe holen und als JPEG für den Speicher fertig machen */
export async function prepareImage(input: { url: string } | { bytes: Uint8Array }): Promise<Uint8Array> {
  return toJpeg('url' in input ? await download(input.url) : input.bytes);
}
