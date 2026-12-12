// Reine Logik für Bilder der Schnittstelle `ki`: JPEG- und PNG-Kopf, EXIF-Drehung, Durchsicht, Dateiname.
// Ohne Netz und ohne Importe, getestet in tests/kiMcp.test.ts. Eingabe und erlaubte Adressen stehen in mcp.ts,
// das Laden und Umrechnen in bild.ts.

export type ImageInfo = { format: 'jpeg' | 'png'; width: number; height: number; orientation: number };

/** Format, Größe und EXIF-Drehung aus dem Kopf der Datei, ohne sie zu dekodieren. `null`: weder JPEG noch PNG. */
export function imageInfo(b: Uint8Array): ImageInfo | null {
  if (b.length > 24 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) {
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
    return { format: 'png', width: v.getUint32(16), height: v.getUint32(20), orientation: 1 };
  }
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null;
  let width = 0;
  let height = 0;
  let orientation = 1;
  let i = 2;
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) return null;
    const marker = b[i + 1];
    if (marker === 0xff) {
      i++;
      continue;
    }
    if (marker === 0xd9 || marker === 0xda) break;
    const len = (b[i + 2] << 8) | b[i + 3];
    const start = i + 4;
    if (marker === 0xe1 && orientation === 1) orientation = exifOrientation(b.subarray(start, i + 2 + len));
    // SOF0 bis SOF15 außer DHT (C4), JPG (C8) und DAC (CC)
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc && start + 5 <= b.length) {
      height = (b[start + 1] << 8) | b[start + 2];
      width = (b[start + 3] << 8) | b[start + 4];
    }
    i += 2 + len;
  }
  return width && height ? { format: 'jpeg', width, height, orientation } : null;
}

/** Tag 0x0112 aus IFD0 eines APP1-Abschnitts „Exif“. 1, wenn es fehlt. */
function exifOrientation(seg: Uint8Array): number {
  if (seg.length < 14 || String.fromCharCode(...seg.subarray(0, 4)) !== 'Exif') return 1;
  const t = new DataView(seg.buffer, seg.byteOffset + 6, seg.byteLength - 6);
  const little = t.getUint16(0) === 0x4949;
  const ifd = t.getUint32(4, little);
  if (ifd + 2 > t.byteLength) return 1;
  const count = t.getUint16(ifd, little);
  for (let k = 0; k < count; k++) {
    const e = ifd + 2 + k * 12;
    if (e + 12 > t.byteLength) break;
    if (t.getUint16(e, little) === 0x0112) {
      const o = t.getUint16(e + 8, little);
      return o >= 1 && o <= 8 ? o : 1;
    }
  }
  return 1;
}

/**
 * Pixel so drehen und spiegeln, wie die EXIF-Drehung es verlangt (1 bis 8). Ein Pixel ist ein Uint32 (RGBA).
 * Bei 5 bis 8 tauschen Breite und Höhe.
 */
export function orientPixels(src: Uint32Array, w: number, h: number, o: number): { data: Uint32Array; width: number; height: number } {
  if (o < 2 || o > 8) return { data: src, width: w, height: h };
  const swap = o >= 5;
  const W = swap ? h : w;
  const H = swap ? w : h;
  const out = new Uint32Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let sx: number;
      let sy: number;
      switch (o) {
        case 2: sx = w - 1 - x; sy = y; break;
        case 3: sx = w - 1 - x; sy = h - 1 - y; break;
        case 4: sx = x; sy = h - 1 - y; break;
        case 5: sx = y; sy = x; break;
        case 6: sx = y; sy = h - 1 - x; break;
        case 7: sx = w - 1 - y; sy = h - 1 - x; break;
        default: sx = w - 1 - y; sy = x; break; // 8
      }
      out[y * W + x] = src[sy * w + sx];
    }
  }
  return { data: out, width: W, height: H };
}

/** Durchsichtige Stellen (PNG) auf Weiß legen, denn JPEG kennt keine Durchsicht. Bitmap als RGBA, in place. */
export function flattenOnWhite(rgba: Uint8Array | Uint8ClampedArray): void {
  for (let i = 0; i < rgba.length; i += 4) {
    const a = rgba[i + 3];
    if (a === 255) continue;
    for (let c = 0; c < 3; c++) rgba[i + c] = Math.round((rgba[i + c] * a + 255 * (255 - a)) / 255);
    rgba[i + 3] = 255;
  }
}

/** Dateiname wie newPhotoPath in src/data/photoPaths.ts: `<user-id>/<datei>`, privat mit `p_` */
export const newPhotoPath = (userId: string, isPrivate: boolean, now = Date.now()) =>
  `${userId}/${isPrivate ? 'p_' : ''}${now}-${Math.random().toString(36).slice(2, 8)}.jpg`;

