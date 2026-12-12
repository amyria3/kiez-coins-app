// Reine Logik des MCP-Servers `ki` (Daria, 2026-11-29: „ich möchte, dass das meine KI machen kann“).
// Ohne Netz und ohne Deno-Importe, damit tests/kiMcp.test.ts sie mit Node prüfen kann.
// Protokoll: Model Context Protocol über Streamable HTTP, nur JSON-Antworten (kein SSE-Strom). Doku zur Prüfung:
// Documentation, kiez-coins/offen/2026-11-29_offen_ki-schnittstelle.md.

/** Plattformen, die `weiterposten` kennt (wie LIVE_PLATFORMS in src/data/crosspost.ts) */
export const PLATFORMS = ['bluesky', 'mastodon', 'instagram', 'facebook', 'linkedin', 'telegram'] as const;
export type Platform = (typeof PLATFORMS)[number];

/** Protokollversionen, die der Server versteht. Die neueste steht vorn. */
export const PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];

/** Laufzeit eines Posts aus der KI, wie bei Posts im Schaufenster (src/app/schaufenster/[id]/post.tsx) */
export const POST_DAYS = 30;

export type JsonRpcRequest = { jsonrpc: '2.0'; id?: string | number | null; method: string; params?: Record<string, unknown> };
export type ToolResult = { content: { type: 'text'; text: string }[]; isError?: boolean; structuredContent?: Record<string, unknown> };
export type ToolHandler = (args: Record<string, unknown>) => Promise<ToolResult>;

/** Grenzen wie src/data/riddle.ts und RiddleFields (RIDDLE_REWARD_MAX) */
export const RIDDLE_QUESTION_MAX = 300;
export const RIDDLE_ANSWER_MAX = 200;
export const RIDDLE_ANSWERS_MAX = 20;
export const RIDDLE_REWARD_MAX = 500;

/** Bild bei create_post und create_riddle (Daria, 12.12.2026) */
const BILD_URL_HINT =
  'Bild als https-Adresse, die ohne Anmeldung lädt. JPEG oder PNG, höchstens 10 MB. Nicht zusammen mit bild_base64.';
const BILD_BASE64_HINT =
  'Bild als Base64, auch als data:-URL. JPEG oder PNG, höchstens 10 MB. Nicht zusammen mit bild_url.';

/** Höchstzahl Posts bei list_posts */
export const LIST_MAX = 20;

export const TOOLS = [
  {
    name: 'list_platforms',
    title: 'Verbundene Plattformen',
    description:
      'Listet die Plattformen, die die Person in KiezCoins unter Funktionen › Weiterposten verbunden hat. ' +
      'Nur diese Plattformen gehen bei create_post im Feld weiterposten.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'create_post',
    title: 'Post anlegen',
    description:
      'Legt in KiezCoins einen Post der angemeldeten Person an, sofort im Feed oder als Entwurf, und postet ihn auf ' +
      'Wunsch auf verbundene Plattformen weiter. Ohne Bild ein Text-Post (Text auf einem Blatt), mit bild_url oder ' +
      'bild_base64 ein Bild-Post (Text steht unter dem Bild). Frag vor dem Aufruf nach, ob der Post sofort erscheinen ' +
      'soll und wohin er weitergeht, und zeig Text und Bild vorher.',
    inputSchema: {
      type: 'object',
      properties: {
        text: {
          type: 'string',
          description:
            'Ohne Bild: Text auf dem Text-Blatt, höchstens 2000 Zeichen, Pflicht. Mit Bild: Text unter dem Bild, höchstens 500 Zeichen, freiwillig.',
        },
        bild_url: { type: 'string', description: BILD_URL_HINT },
        bild_base64: { type: 'string', description: BILD_BASE64_HINT },
        titel: { type: 'string', description: 'Optionaler Titel, höchstens 60 Zeichen.' },
        beschreibung: {
          type: 'string',
          description:
            'Nur ohne Bild: optionaler Begleittext unter dem Text-Blatt, höchstens 500 Zeichen. Ohne Angabe geht beim Weiterposten der Text selbst weiter.',
        },
        ort: { type: 'string', description: 'Ort, höchstens 120 Zeichen. Ohne Angabe der Kiez der Person.' },
        entwurf: { type: 'boolean', description: 'true: nur als Entwurf speichern, nicht im Feed. Standard false.' },
        weiterposten: {
          type: 'array',
          items: { type: 'string', enum: [...PLATFORMS] },
          description: 'Plattformen zum Weiterposten, nur verbundene (list_platforms). Nicht bei Entwürfen.',
        },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
  },
  {
    name: 'create_riddle',
    title: 'Rätsel anlegen',
    description:
      'Legt in KiezCoins ein Rätsel der angemeldeten Person an. Im Feed sehen alle nur die Frage; wer die Lösung als ' +
      'Kommentar schreibt, bekommt die Belohnung: ein Bild mit Text darunter, oder ohne Bild ein Text auf einem Blatt. ' +
      'Die Belohnung sehen nur Lösende und die Person selbst. Rätsel gehen nicht auf andere Plattformen weiter. ' +
      'Frag vor dem Aufruf nach, ob das Rätsel sofort erscheinen soll, und zeig Frage, Lösung und Belohnung vorher.',
    inputSchema: {
      type: 'object',
      properties: {
        frage: { type: 'string', description: `Frage, für alle sichtbar, höchstens ${RIDDLE_QUESTION_MAX} Zeichen.` },
        loesung: {
          type: 'string',
          description:
            `Lösung, höchstens ${RIDDLE_ANSWER_MAX} Zeichen. Groß und klein, Umlaute (ä = ae), Akzente, Satzzeichen und ` +
            'Leerzeichen zählen beim Vergleich nicht.',
        },
        varianten: {
          type: 'array',
          items: { type: 'string' },
          maxItems: RIDDLE_ANSWERS_MAX - 1,
          description: 'Weitere richtige Antworten, etwa andere Schreibweisen oder Satzstellungen. Freiwillig.',
        },
        belohnung_text: {
          type: 'string',
          description: `Text der Belohnung, höchstens ${RIDDLE_REWARD_MAX} Zeichen. Mit Bild steht er darunter, ohne Bild auf einem Blatt.`,
        },
        bild_url: { type: 'string', description: `Bild der Belohnung. ${BILD_URL_HINT}` },
        bild_base64: { type: 'string', description: `Bild der Belohnung. ${BILD_BASE64_HINT}` },
        ort: { type: 'string', description: 'Ort, höchstens 120 Zeichen. Ohne Angabe der Kiez der Person.' },
        entwurf: { type: 'boolean', description: 'true: nur als Entwurf speichern, nicht im Feed. Standard false.' },
      },
      required: ['frage', 'loesung'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  },
  {
    name: 'list_posts',
    title: 'Eigene Posts',
    description:
      'Listet die neuesten eigenen Posts der Person in KiezCoins, mit ID, Titel, Anfang des Textes, Status und wohin ' +
      'sie schon weitergepostet sind. Die ID braucht crosspost_post.',
    inputSchema: {
      type: 'object',
      properties: { anzahl: { type: 'integer', minimum: 1, maximum: LIST_MAX, description: `Wie viele Posts, höchstens ${LIST_MAX}. Standard 10.` } },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'crosspost_post',
    title: 'Post weiterposten',
    description:
      'Postet einen vorhandenen, veröffentlichten eigenen Post auf verbundene Plattformen weiter (list_platforms). ' +
      'Die ID kommt aus list_posts oder aus dem Link app.kiezcoins.de/challenge/<id>. Jede Plattform höchstens einmal ' +
      'pro Post. Frag vorher, wohin der Post geht: Er erscheint dort öffentlich.',
    inputSchema: {
      type: 'object',
      properties: {
        post_id: { type: 'string', description: 'ID des Posts (UUID).' },
        weiterposten: { type: 'array', items: { type: 'string', enum: [...PLATFORMS] }, minItems: 1, description: 'Plattformen, nur verbundene.' },
      },
      required: ['post_id', 'weiterposten'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  },
];

export const INSTRUCTIONS =
  'KiezCoins ist eine Nachbarschafts-App. Dieser Server legt Posts im Namen der angemeldeten Person an und postet sie ' +
  'weiter, auch schon vorhandene, und legt Rätsel an. Frag vor jedem Post und jedem Rätsel nach, ob er sofort ' +
  'erscheinen soll, und zeig der Person Text und Bild vorher. Frag vor dem Weiterposten, wohin.';

export type PostInput = {
  text: string;
  /** Mit Bild: Bild-Post, `text` ist dann leer und der Text steht in `body` */
  image: ImageInput | null;
  title: string;
  body: string;
  location: string | null;
  draft: boolean;
  platforms: Platform[];
};

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const clip = (s: string, max: number) => (s.length > max ? s.slice(0, max - 1).trimEnd() + '…' : s);

/** Prüft die Eingabe von create_post. Gibt die bereinigte Eingabe oder eine Fehlermeldung auf Deutsch zurück. */
export function parsePostInput(args: Record<string, unknown>): PostInput | { error: string } {
  const image = parseImageInput(args);
  if (image && 'error' in image) return image;
  const text = str(args.text);
  const ownBody = str(args.beschreibung);
  if (image) {
    // Bild-Post wie „Nur ein Bild“ in der App: Text unter dem Bild, höchstens 500 Zeichen (TagTextField)
    if (text.length > 500) return { error: 'Der Text unter dem Bild ist länger als 500 Zeichen.' };
    if (ownBody) return { error: 'Bei einem Bild-Post steht der Text unter dem Bild. Gib ihn als text an, ohne beschreibung.' };
  } else {
    if (!text) return { error: 'Der Post braucht einen Text oder ein Bild.' };
    if (text.length > 2000) return { error: 'Der Text ist länger als 2000 Zeichen.' };
    if (ownBody.length > 500) return { error: 'Die Beschreibung ist länger als 500 Zeichen.' };
  }
  const title = str(args.titel);
  if (title.length > 60) return { error: 'Der Titel ist länger als 60 Zeichen.' };
  const location = parseLocation(args.ort);
  if (typeof location === 'object' && location) return location;
  const draft = args.entwurf === true;
  const platforms = parsePlatforms(args.weiterposten);
  if ('error' in platforms) return platforms;
  if (draft && platforms.length) return { error: 'Entwürfe gehen nicht weiter. Erst veröffentlichen, dann weiterposten.' };
  // Ohne Beschreibung nimmt `weiterposten` den Text der Blätter; die App zeigt die Beschreibung unter dem Text-Blatt
  if (image) return { text: '', image, title, body: text, location, draft, platforms };
  return { text, image: null, title, body: ownBody, location, draft, platforms };
}

const parseLocation = (v: unknown): string | null | { error: string } => {
  const location = str(v);
  if (location.length > 120) return { error: 'Der Ort ist länger als 120 Zeichen.' };
  return location || null;
};

// ---------------------------------------------------------------------------
// Rätsel (Daria, 10.12.2026, Migration 20261210000100; Belohnung 12.12.2026, PR #961). Dieselbe Form wie das Formular
// der App: Zeile in `challenges` als Entwurf mit Frage und Lösungen, Belohnung mit Bild = Foto im privaten Speicher und
// Text als `body`, ohne Bild = Text auf einem Blatt (`pages`). publish_challenge zieht beides in `riddles` um.
// ---------------------------------------------------------------------------

export type RiddleInput = {
  question: string;
  /** Lösung zuerst, dann Varianten, ohne Doppelte */
  answers: string[];
  rewardText: string;
  image: ImageInput | null;
  location: string | null;
  draft: boolean;
};

/**
 * Wie riddle_normalize in der Datenbank und normalizeGuess in src/data/riddle.ts. Nur, um eine Lösung ohne Buchstaben
 * oder Ziffern gleich abzuweisen; entschieden wird beim Raten auf dem Server.
 */
const RIDDLE_FROM = 'àáâãåāăąçćčďđèéêëēėęěğìíîïīįıłñńňòóôõøōőœřśšşťùúûůūűųýÿźżž';
const RIDDLE_TO = 'aaaaaaaacccddeeeeeeeegiiiiiiilnnnoooooooorssstuuuuuuuyyzzz';
const RIDDLE_MAP = new Map([...RIDDLE_FROM].map((c, i) => [c, RIDDLE_TO[i]]));
export function normalizeGuess(value: string): string {
  const lower = value.normalize('NFC').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');
  return [...lower].map((c) => RIDDLE_MAP.get(c) ?? c).join('').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

/** Prüft die Eingabe von create_riddle */
export function parseRiddleInput(args: Record<string, unknown>): RiddleInput | { error: string } {
  const question = str(args.frage);
  if (!question) return { error: 'Das Rätsel braucht eine Frage.' };
  if (question.length > RIDDLE_QUESTION_MAX) return { error: `Die Frage ist länger als ${RIDDLE_QUESTION_MAX} Zeichen.` };
  const answer = str(args.loesung);
  if (!normalizeGuess(answer)) return { error: 'Das Rätsel braucht eine Lösung mit Buchstaben oder Ziffern.' };
  const raw = [answer, ...(Array.isArray(args.varianten) ? args.varianten.map(str) : [])].filter(Boolean);
  if (raw.some((a) => a.length > RIDDLE_ANSWER_MAX)) return { error: `Lösung und Varianten haben höchstens ${RIDDLE_ANSWER_MAX} Zeichen.` };
  const seen = new Set<string>();
  const answers = raw.filter((a) => {
    const n = normalizeGuess(a);
    if (!n || seen.has(n)) return false;
    seen.add(n);
    return true;
  });
  if (answers.length > RIDDLE_ANSWERS_MAX) return { error: `Höchstens ${RIDDLE_ANSWERS_MAX - 1} Varianten.` };
  const image = parseImageInput(args);
  if (image && 'error' in image) return image;
  const rewardText = str(args.belohnung_text);
  if (rewardText.length > RIDDLE_REWARD_MAX) return { error: `Der Text der Belohnung ist länger als ${RIDDLE_REWARD_MAX} Zeichen.` };
  if (!image && !rewardText) return { error: 'Die Belohnung braucht ein Bild, einen Text oder beides.' };
  const location = parseLocation(args.ort);
  if (typeof location === 'object' && location) return location;
  return { question, answers, rewardText, image, location, draft: args.entwurf === true };
}

// ---------------------------------------------------------------------------
// Bilder (Daria, 12.12.2026). Wie in der App (src/data/remote/write.ts, uploadPhoto): immer JPEG, längste Kante höchstens
// 2048 px. Neu kodieren entfernt alle Metadaten (Ort aus EXIF), die Drehung aus EXIF wird vorher in die Pixel übernommen.
// ---------------------------------------------------------------------------

export const IMAGE_MAX_BYTES = 10 * 1024 * 1024;
/** Längste Kante wie MAX_EDGE in der App */
export const IMAGE_MAX_EDGE = 2048;
/** Mehr Pixel dekodiert die Function nicht (Speicher) */
export const IMAGE_MAX_PIXELS = 40_000_000;

export type ImageInput = { url: string } | { bytes: Uint8Array };

/**
 * Nur öffentliche https-Adressen: keine IP-Adressen, kein localhost und keine internen Namen, damit die Function nichts
 * aus einem internen Netz holt. Gilt auch für jede Weiterleitung (index.ts).
 */
export function safeImageUrl(value: string): URL | null {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443')) return null;
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  if (!host.includes('.') || host.startsWith('[') || /^[\d.]+$/.test(host) || /^0x/i.test(host)) return null;
  if (host === 'localhost' || /\.(localhost|local|internal|lan|home|arpa)$/.test(host)) return null;
  return url;
}

/** Liest bild_url oder bild_base64. `null`: kein Bild. */
export function parseImageInput(args: Record<string, unknown>): ImageInput | null | { error: string } {
  const url = str(args.bild_url);
  const b64 = str(args.bild_base64);
  if (url && b64) return { error: 'Gib das Bild entweder als bild_url oder als bild_base64 an, nicht beides.' };
  if (url) return safeImageUrl(url) ? { url } : { error: 'Die Bildadresse muss eine öffentliche https-Adresse sein.' };
  if (!b64) return null;
  const clean = b64.replace(/^data:[^,]*;base64,/i, '').replace(/\s+/g, '');
  if (clean.length > Math.ceil(IMAGE_MAX_BYTES / 3) * 4) return { error: 'Das Bild ist größer als 10 MB.' };
  let bytes: Uint8Array;
  try {
    bytes = Uint8Array.from(atob(clean), (c) => c.charCodeAt(0));
  } catch {
    return { error: 'bild_base64 ist kein gültiges Base64.' };
  }
  return bytes.length ? { bytes } : { error: 'bild_base64 ist leer.' };
}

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

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Liest Plattformen aus `weiterposten`: nur bekannte, ohne Doppelte */
function parsePlatforms(value: unknown): Platform[] | { error: string } {
  const raw = Array.isArray(value) ? value : [];
  const unknown = raw.filter((p) => !(PLATFORMS as readonly unknown[]).includes(p));
  if (unknown.length) return { error: `Unbekannte Plattform: ${unknown.join(', ')}.` };
  return [...new Set(raw as Platform[])];
}

/** Prüft die Eingabe von crosspost_post. Die ID darf auch als Link kommen. */
export function parseCrosspostInput(args: Record<string, unknown>): { id: string; platforms: Platform[] } | { error: string } {
  const id = str(args.post_id).split('/').pop()?.split('?')[0] ?? '';
  if (!UUID.test(id)) return { error: 'Die ID des Posts fehlt oder stimmt nicht. Sie steht in list_posts.' };
  const platforms = parsePlatforms(args.weiterposten);
  if ('error' in platforms) return platforms;
  if (!platforms.length) return { error: 'Sag, wohin der Post weitergehen soll.' };
  return { id: id.toLowerCase(), platforms };
}

/** Anzahl für list_posts: 1 bis LIST_MAX, Standard 10 */
export const parseListCount = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(LIST_MAX, Math.max(1, Math.floor(v))) : 10);

/** Kurzer Text eines Posts für list_posts: Frage eines Rätsels, sonst Beschreibung, sonst Anfang des Text-Blatts */
export const postPreview = (body: string | null, pages: unknown, riddleQuestion?: string | null) =>
  clip(
    (riddleQuestion ?? '').trim() ||
      (body ?? '').trim() ||
      (Array.isArray(pages) && typeof pages[0] === 'string' ? pages[0].trim() : ''),
    120,
  );

/** Antwort eines Werkzeugs als Text, optional mit Daten */
export const toolText = (text: string, data?: Record<string, unknown>, isError = false): ToolResult => ({
  content: [{ type: 'text', text }],
  ...(data ? { structuredContent: data } : {}),
  ...(isError ? { isError: true } : {}),
});

/** Metadaten der geschützten Ressource (RFC 9728), auf die der 401 verweist */
export function protectedResource(resource: string, supabaseUrl: string) {
  return {
    resource,
    authorization_servers: [`${supabaseUrl}/auth/v1`],
    bearer_methods_supported: ['header'],
    resource_name: 'KiezCoins',
    resource_documentation: 'https://kiezcoins.de',
  };
}

/** Kopfzeile für 401: zeigt MCP-Clients den Weg zur Anmeldung */
export const authenticateHeader = (metadataUrl: string) => `Bearer resource_metadata="${metadataUrl}"`;

const rpcResult = (id: JsonRpcRequest['id'], result: unknown) => ({ jsonrpc: '2.0', id: id ?? null, result });
const rpcError = (id: JsonRpcRequest['id'], code: number, message: string) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });

/**
 * Beantwortet eine JSON-RPC-Nachricht. Benachrichtigungen (ohne id) bekommen `null`: Der Server antwortet dann
 * mit 202 ohne Inhalt.
 */
export async function handleRpc(msg: unknown, tools: Record<string, ToolHandler>): Promise<unknown | null> {
  if (!msg || typeof msg !== 'object' || (msg as JsonRpcRequest).jsonrpc !== '2.0' || typeof (msg as JsonRpcRequest).method !== 'string') {
    return rpcError(null, -32600, 'Invalid Request');
  }
  const req = msg as JsonRpcRequest;
  const isNotification = req.id === undefined;
  if (isNotification) return null;
  switch (req.method) {
    case 'initialize': {
      const asked = typeof req.params?.protocolVersion === 'string' ? (req.params.protocolVersion as string) : '';
      return rpcResult(req.id, {
        protocolVersion: PROTOCOL_VERSIONS.includes(asked) ? asked : PROTOCOL_VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'kiezcoins', title: 'KiezCoins', version: '0.1.0' },
        instructions: INSTRUCTIONS,
      });
    }
    case 'ping':
      return rpcResult(req.id, {});
    case 'tools/list':
      return rpcResult(req.id, { tools: TOOLS });
    case 'tools/call': {
      const name = typeof req.params?.name === 'string' ? (req.params.name as string) : '';
      const handler = tools[name];
      if (!handler) return rpcError(req.id, -32602, `Unknown tool: ${name}`);
      const args = req.params?.arguments && typeof req.params.arguments === 'object' ? (req.params.arguments as Record<string, unknown>) : {};
      try {
        return rpcResult(req.id, await handler(args));
      } catch (e) {
        return rpcResult(req.id, toolText(`Fehler: ${(e as Error).message || 'unbekannt'}`, undefined, true));
      }
    }
    default:
      return rpcError(req.id, -32601, `Method not found: ${req.method}`);
  }
}
