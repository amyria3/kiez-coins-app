// Protokoll des MCP-Servers `ki` (Daria, 2026-11-29: „ich möchte, dass das meine KI machen kann“) und die Beschreibung
// seiner Werkzeuge. Ohne Netz und ohne Deno-Importe, damit tests/kiMcp.test.ts es mit Node prüfen kann.
// Protokoll: Model Context Protocol über Streamable HTTP, nur JSON-Antworten (kein SSE-Strom). Doku zur Prüfung:
// Documentation, kiez-coins/offen/2026-11-29_offen_ki-schnittstelle.md.
// Umfang (Maria Arkadieff, 12.12.2026): alles, was die App beim Posten kann, außer Coins. Hier stehen auch die
// Prüfung der Eingaben; Bilder in bildkopf.ts und bild.ts, Ausführung in index.ts.

// ---------------------------------------------------------------------------
// Eingaben prüfen. Jede Grenze folgt der App oder der Datenbank; die Datenbank prüft danach noch einmal
// (Bedingungen, RLS, publish_challenge). Eine Datei ohne Importe, weil Node in den Tests keine Endung .ts auflöst.
// ---------------------------------------------------------------------------

/** Plattformen, die `weiterposten` kennt (wie LIVE_PLATFORMS in src/data/crosspost.ts) */
export const PLATFORMS = ['bluesky', 'mastodon', 'instagram', 'facebook', 'linkedin', 'telegram'] as const;
export type Platform = (typeof PLATFORMS)[number];

/** Laufzeit eines Bild- oder Text-Posts, wie im Schaufenster (src/app/schaufenster/[id]/post.tsx) */
export const POST_DAYS = 30;
/** Zeiträume einer Challenge wie in der App (src/app/challenge/create/step-2.tsx) */
export const CHALLENGE_DAYS = [1, 3, 7, 30] as const;

/** Grenzen wie src/data/riddle.ts und RiddleFields */
export const RIDDLE_QUESTION_MAX = 300;
export const RIDDLE_ANSWER_MAX = 200;
export const RIDDLE_ANSWERS_MAX = 20;
export const RIDDLE_REWARD_MAX = 500;

/** Blätter: 10 je Post, bis zu 5 Posts (src/data/textParts.ts), höchstens 8000 Zeichen je Post (Datenbank) */
export const PAGES_PER_POST = 10;
export const MAX_SHEETS = 50;
export const SHEET_CHARS = 2000;
export const POST_CHARS = 8000;

/** Schriften der Blätter wie SHEET_FONTS in src/data/sheetFonts.ts */
export const SHEET_FONTS = ['inter', 'redaction', 'rubik', 'barriecito', 'nothing', 'playwrite', 'mono'] as const;

/** Sticker wie src/data/stickerPlacement.ts */
export const STICKERS_MAX = 12;
const STICKER_MIN = 0.1;
const STICKER_MAX = 0.6;
const STICKER_START = 0.3;

/** Höchstzahl Teilnehmende einer We-Challenge ohne Coins: so viele, wie eine Gruppe Mitglieder haben kann */
export const PEOPLE_MAX = 27;
/** Erklärtext einer Me-Challenge (BEFORE_AFTER_TEXT_MAX) */
export const ME_TEXT_MAX = 240;

/** Höchstzahl Posts bei list_posts */
export const LIST_MAX = 20;

export type Err = { error: string };
export const isErr = (v: unknown): v is Err => !!v && typeof v === 'object' && 'error' in v;

export const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const clip = (s: string, max: number) => (s.length > max ? s.slice(0, max - 1).trimEnd() + '…' : s);
const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const round = (v: number, digits = 3) => Math.round(v * 10 ** digits) / 10 ** digits;
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
export const given = (v: unknown) => v !== undefined && v !== null && v !== '';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: string) => UUID.test(v);

/** ID eines Posts, auch als Link app.kiezcoins.de/challenge/<id> */
export function parsePostId(v: unknown): string | Err {
  const id = str(v).split('/').pop()?.split('?')[0] ?? '';
  return UUID.test(id) ? id.toLowerCase() : { error: 'Die ID des Posts fehlt oder stimmt nicht. Sie steht in list_posts.' };
}

// ---------------------------------------------------------------------------
// Publikum: wohin ein Post geht, wie die Reiter der App (Überall, Kiez, Privat), Gruppen und Schaufenster
// ---------------------------------------------------------------------------

export const AUDIENCES = ['ueberall', 'kiez', 'privat', 'gruppe', 'schaufenster'] as const;
export type AudienceKind = (typeof AUDIENCES)[number];
export type Audience = {
  kind: AudienceKind;
  groupId: string | null;
  showcaseId: string | null;
  /** Schaufenster-Post auch im Feed der Gruppe (S10) */
  inGroup: boolean;
  /** „Sehr privat“: kein Teilen, Fotos nur privat (Migration 20261116000200) */
  veryPrivate: boolean;
};

const AUDIENCE_NAMES: Record<AudienceKind, string> = {
  ueberall: 'Überall',
  kiez: 'Kiez',
  privat: 'Privat',
  gruppe: 'eine Gruppe',
  schaufenster: 'ein Schaufenster',
};

export function parseAudience(args: Record<string, unknown>, allowed: readonly AudienceKind[], what: string): Audience | Err {
  const kind = (str(args.publikum) || 'ueberall') as AudienceKind;
  if (!AUDIENCES.includes(kind)) return { error: `Unbekanntes Publikum: ${str(args.publikum)}.` };
  if (!allowed.includes(kind)) return { error: `${what} geht nicht in ${AUDIENCE_NAMES[kind]}.` };
  const groupId = str(args.gruppe_id).toLowerCase();
  const showcaseId = str(args.schaufenster_id).toLowerCase();
  if (kind === 'gruppe' && !UUID.test(groupId)) return { error: 'Für eine Gruppe fehlt gruppe_id (aus list_audiences).' };
  if (kind === 'schaufenster' && !UUID.test(showcaseId)) return { error: 'Für ein Schaufenster fehlt schaufenster_id (aus list_audiences).' };
  if (kind !== 'gruppe' && groupId) return { error: 'gruppe_id gilt nur mit publikum "gruppe".' };
  if (kind !== 'schaufenster' && showcaseId) return { error: 'schaufenster_id gilt nur mit publikum "schaufenster".' };
  if (kind !== 'schaufenster' && args.auch_in_gruppe === true) return { error: 'auch_in_gruppe gilt nur für Schaufenster.' };
  const veryPrivate = args.sehr_privat === true;
  // Im Schaufenster gibt es „Sehr privat“ nicht: Dort zeigt die Stufe des Schaufensters, wer den Post sieht
  if (veryPrivate && kind === 'schaufenster') return { error: '„Sehr privat“ gibt es im Schaufenster nicht.' };
  return {
    kind,
    groupId: kind === 'gruppe' ? groupId : null,
    showcaseId: kind === 'schaufenster' ? showcaseId : null,
    inGroup: kind === 'schaufenster' && args.auch_in_gruppe === true,
    veryPrivate,
  };
}

/** Fotos in den privaten Speicher: Privat, Gruppe, sehr privat (isPrivateAudience); Rätsel immer */
export const privatePhotos = (a: Audience) => a.kind === 'privat' || a.kind === 'gruppe' || a.veryPrivate;

/** Weiterposten nur aus öffentlichen Posts: Überall, Kiez, Schaufenster, nicht sehr privat */
export const canCrosspost = (a: Audience) => (a.kind === 'ueberall' || a.kind === 'kiez' || a.kind === 'schaufenster') && !a.veryPrivate;

function parsePlatforms(value: unknown): Platform[] | Err {
  const raw = Array.isArray(value) ? value : [];
  const unknown = raw.filter((p) => !(PLATFORMS as readonly unknown[]).includes(p));
  if (unknown.length) return { error: `Unbekannte Plattform: ${unknown.join(', ')}.` };
  return [...new Set(raw as Platform[])];
}

export type Look = { frame: boolean; watermark: boolean };

/** Rahmen und Logo beim Weiterposten (Edge Function weiterposten, parseLook). Ohne Angabe wie in der App eingestellt. */
function parseLook(args: Record<string, unknown>): Look | undefined {
  if (args.weiterposten_rahmen === undefined && args.weiterposten_logo === undefined) return undefined;
  return { frame: args.weiterposten_rahmen !== false, watermark: args.weiterposten_logo !== false };
}

/** Weiterposten samt Rahmen; prüft, ob es zu Publikum und Entwurf passt */
function parseCrosspost(args: Record<string, unknown>, audience: Audience | null, draft: boolean) {
  const platforms = parsePlatforms(args.weiterposten);
  if (isErr(platforms)) return platforms;
  if (platforms.length && draft) return { error: 'Entwürfe gehen nicht weiter. Erst veröffentlichen, dann weiterposten.' };
  if (platforms.length && audience && !canCrosspost(audience)) {
    return { error: 'Weiterposten geht nur aus Überall, Kiez oder einem Schaufenster, nicht aus Privat, Gruppen oder „sehr privat“.' };
  }
  return { platforms, look: parseLook(args) };
}

// ---------------------------------------------------------------------------
// Gestaltung: Blätter, Schrift, Sticker, Text auf dem Foto
// ---------------------------------------------------------------------------

/** Schrift, Größe und Ausrichtung als Wert für `sheet_font` (formatSheetStyle in der App). `null`: Standard. */
export function parseSheetStyle(v: unknown): string | null | Err {
  const o = obj(v);
  if (!given(o.schrift) && !given(o.groesse) && !given(o.ausrichtung)) return null;
  const font = str(o.schrift) || 'inter';
  if (!(SHEET_FONTS as readonly string[]).includes(font)) return { error: `Unbekannte Schrift: ${font}. Möglich: ${SHEET_FONTS.join(', ')}.` };
  const size = num(o.groesse, 1);
  if (size < 0.9 || size > 1.3) return { error: 'Die Schriftgröße liegt zwischen 0.9 und 1.3.' };
  const alignIn = str(o.ausrichtung) || 'links';
  if (alignIn !== 'links' && alignIn !== 'mittig') return { error: 'Die Ausrichtung ist "links" oder "mittig".' };
  const align = alignIn === 'mittig' ? 'center' : 'left';
  const s = Math.round(size * 100) / 100;
  if (s === 1 && align === 'left') return font === 'inter' ? null : font;
  return `${font}|${s.toFixed(2)}|${align}`;
}

/** Sticker, wie die Person sie angibt. `ref`: ID oder Pfad aus list_stickers; index.ts macht daraus den Pfad. */
export type StickerSpec = { ref: string; x: number; y: number; s: number; r: number };

export function parseStickers(v: unknown): StickerSpec[] | null | Err {
  if (v === undefined || v === null) return null;
  if (!Array.isArray(v)) return { error: 'sticker ist eine Liste.' };
  if (!v.length) return null;
  if (v.length > STICKERS_MAX) return { error: `Höchstens ${STICKERS_MAX} Sticker.` };
  const out: StickerSpec[] = [];
  for (const item of v) {
    const o = obj(item);
    const ref = str(o.sticker);
    if (!ref) return { error: 'Jeder Sticker braucht "sticker" (ID oder Pfad aus list_stickers).' };
    const x = num(o.x, 0.5);
    const y = num(o.y, 0.5);
    const s = num(o.groesse, STICKER_START);
    const r = num(o.drehung, 0);
    if (x < 0 || x > 1 || y < 0 || y > 1) return { error: 'x und y eines Stickers liegen zwischen 0 und 1 (Mitte als Anteil der Fläche).' };
    if (s < STICKER_MIN || s > STICKER_MAX) return { error: `Die Größe eines Stickers liegt zwischen ${STICKER_MIN} und ${STICKER_MAX}.` };
    if (r < -180 || r > 180) return { error: 'Die Drehung eines Stickers liegt zwischen -180 und 180 Grad.' };
    out.push({ ref, x: round(x), y: round(y), s: round(s), r: round(r, 1) });
  }
  return out;
}

export type PhotoText = { text: string; x: number; y: number };

/** Text auf dem Foto, höchstens 80 Zeichen (photoTextFields in der App) */
export function parsePhotoText(v: unknown): PhotoText | null | Err {
  if (v === undefined || v === null) return null;
  const o = obj(v);
  const text = str(o.text);
  if (!text) return null;
  if (text.length > 80) return { error: 'Der Text auf dem Foto hat höchstens 80 Zeichen.' };
  const x = num(o.x, 0.5);
  const y = num(o.y, 0.5);
  if (x < 0 || x > 1 || y < 0 || y > 1) return { error: 'x und y des Textes auf dem Foto liegen zwischen 0 und 1.' };
  return { text, x: round(x), y: round(y) };
}

/** Blätter aus `blaetter` oder einem einzelnen Text. Leere Blätter am Ende fallen weg (cleanPages). */
export function parsePages(single: unknown, sheets: unknown, maxSheets: number, label: string): string[] | null | Err {
  const one = str(single);
  if (sheets !== undefined && sheets !== null) {
    if (one) return { error: `Gib ${label} entweder als einen Text oder als blaetter an, nicht beides.` };
    if (!Array.isArray(sheets) || sheets.some((p) => typeof p !== 'string')) return { error: 'blaetter ist eine Liste von Texten.' };
    const all = (sheets as string[]).map((p) => p.replace(/\s+$/, ''));
    while (all.length > 1 && !all[all.length - 1].trim()) all.pop();
    if (!all.join('').trim()) return null;
    if (all.length > maxSheets) return { error: `Höchstens ${maxSheets} Blätter.` };
    if (all.some((p) => p.length > SHEET_CHARS)) return { error: `Ein Blatt hat höchstens ${SHEET_CHARS} Zeichen.` };
    for (let i = 0; i < all.length; i += PAGES_PER_POST) {
      if (all.slice(i, i + PAGES_PER_POST).join('').length > POST_CHARS) {
        return { error: `Je 10 Blätter (ein Post) höchstens ${POST_CHARS} Zeichen.` };
      }
    }
    return all;
  }
  if (!one) return null;
  if (one.length > SHEET_CHARS) return { error: `Ein Blatt hat höchstens ${SHEET_CHARS} Zeichen. Längere Texte als blaetter angeben.` };
  return [one];
}

/** Blätter auf Posts zu je 10 verteilen (splitParts in src/data/textParts.ts) */
export function splitParts(pages: string[]): string[][] {
  const parts: string[][] = [];
  for (let i = 0; i < pages.length; i += PAGES_PER_POST) parts.push(pages.slice(i, i + PAGES_PER_POST));
  return parts.length ? parts : [['']];
}

function parseExtraImages(v: unknown): ImageInput[] | Err {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) return { error: 'weitere_bilder ist eine Liste.' };
  if (v.length > 2) return { error: 'Höchstens 2 weitere Bilder.' };
  const out: ImageInput[] = [];
  for (const item of v) {
    const image = parseImageInput(obj(item));
    if (!image) return { error: 'Jedes weitere Bild braucht bild_url oder bild_base64.' };
    if (isErr(image)) return image;
    out.push(image);
  }
  return out;
}

const parseLocation = (v: unknown): string | null | Err => {
  const location = str(v);
  if (location.length > 120) return { error: 'Der Ort ist länger als 120 Zeichen.' };
  return location || null;
};

// ---------------------------------------------------------------------------
// create_post: Text- oder Bild-Post
// ---------------------------------------------------------------------------

export type PostInput = {
  audience: Audience;
  /** Text-Post: alle Blätter, mehr als 10 werden mehrere Posts. Bild-Post: leer. */
  pages: string[];
  sheetFont: string | null;
  image: ImageInput | null;
  extras: ImageInput[];
  photoText: PhotoText | null;
  stickers: StickerSpec[] | null;
  title: string;
  body: string;
  location: string | null;
  draft: boolean;
  /** Geplant veröffentlichen (ISO-Zeitpunkt); dann ist draft true und die Plattformen gehen mit dem Zeitpunkt weiter */
  at: string | null;
  platforms: Platform[];
  look: Look | undefined;
};

/** Prüft die Eingabe von create_post. Gibt die bereinigte Eingabe oder eine Fehlermeldung auf Deutsch zurück. */
export function parsePostInput(args: Record<string, unknown>): PostInput | Err {
  const audience = parseAudience(args, AUDIENCES, 'Ein Post');
  if (isErr(audience)) return audience;
  const image = parseImageInput(args);
  if (isErr(image)) return image;
  const extras = parseExtraImages(args.weitere_bilder);
  if (isErr(extras)) return extras;
  const photoText = parsePhotoText(args.text_auf_bild);
  if (isErr(photoText)) return photoText;
  const stickers = parseStickers(args.sticker);
  if (isErr(stickers)) return stickers;
  const style = obj(args.gestaltung);
  const sheetFont = parseSheetStyle(style);
  if (isErr(sheetFont)) return sheetFont;
  const title = str(args.titel);
  if (title.length > 60) return { error: 'Der Titel ist länger als 60 Zeichen.' };
  const ownBody = str(args.beschreibung);
  const location = parseLocation(args.ort);
  if (isErr(location)) return location;
  const at = args.um === undefined ? null : parseWhen(args.um);
  if (isErr(at)) return at;
  // Geplant heißt: als Entwurf speichern, der Zeitplaner veröffentlicht ihn
  const draft = args.entwurf === true || at !== null;
  const showcase = audience.kind === 'schaufenster';
  // Entwürfe wie in der App nur in Überall, Kiez und Privat; Gruppen und Schaufenster posten gleich
  if (draft && (audience.kind === 'gruppe' || showcase)) {
    return { error: at ? 'Planen geht nur in Überall, Kiez und Privat.' : 'Entwürfe gibt es nur in Überall, Kiez und Privat.' };
  }
  const cross = parseCrosspost(args, audience, draft && !at);
  if (isErr(cross)) return cross;

  if (image) {
    if (args.blaetter !== undefined) return { error: 'Ein Bild-Post hat keine Blätter. Der Text steht als text unter dem Bild.' };
    if (sheetFont) return { error: 'Schrift gibt es nur bei Text-Posts.' };
    const text = str(args.text);
    // Bild-Post wie „Nur ein Bild“: Text unter dem Bild, höchstens 500 Zeichen (Datenbank)
    if (text.length > 500) return { error: 'Der Text unter dem Bild ist länger als 500 Zeichen.' };
    if (ownBody) return { error: 'Bei einem Bild-Post steht der Text unter dem Bild. Gib ihn als text an, ohne beschreibung.' };
    // Wie die Formulare: Text auf dem Foto und Sticker in Überall, Kiez und Privat; weitere Fotos nicht im Schaufenster
    const extrasOk = !showcase;
    const decorOk = audience.kind === 'ueberall' || audience.kind === 'kiez' || audience.kind === 'privat';
    if (extras.length && !extrasOk) return { error: 'Im Schaufenster hat ein Post ein Bild, keine weiteren.' };
    if (photoText && !decorOk) return { error: 'Text auf dem Foto gibt es in Überall, Kiez und Privat.' };
    if (stickers && !decorOk) return { error: 'Sticker gibt es in Überall, Kiez und Privat.' };
    return { audience, pages: [], sheetFont: null, image, extras, photoText, stickers, title, body: text, location, draft, at, ...cross };
  }

  if (showcase) return { error: 'Ein Post im Schaufenster braucht ein Bild.' };
  if (extras.length || photoText || stickers) return { error: 'Weitere Bilder, Text auf dem Foto und Sticker gibt es nur bei Bild-Posts.' };
  const pages = parsePages(args.text, args.blaetter, MAX_SHEETS, 'den Text');
  if (isErr(pages)) return pages;
  if (!pages) return { error: 'Der Post braucht einen Text, Blätter oder ein Bild.' };
  if (ownBody.length > 500) return { error: 'Die Beschreibung ist länger als 500 Zeichen.' };
  // Entwurf eines langen Textes: Die App verteilt ihn erst beim Veröffentlichen; hier gleich veröffentlichen oder kürzen
  if (draft && pages.length > PAGES_PER_POST) {
    return { error: at ? 'Geplante Posts haben höchstens 10 Blätter.' : 'Entwürfe haben höchstens 10 Blätter. Längere Texte gleich veröffentlichen.' };
  }
  return { audience, pages, sheetFont, image: null, extras: [], photoText: null, stickers: null, title, body: ownBody, location, draft, at, ...cross };
}

// ---------------------------------------------------------------------------
// create_riddle (Daria, 10.12.2026; Belohnung 12.12.2026, PR #961; Gestaltung und Bild an der Frage, PR #963)
// ---------------------------------------------------------------------------

export type RiddleInput = {
  audience: Audience;
  question: string;
  /** Lösung zuerst, dann Varianten, ohne Doppelte */
  answers: string[];
  questionFont: string | null;
  questionStickers: StickerSpec[] | null;
  questionImage: ImageInput | null;
  /** Belohnung: Bild mit Text darunter, oder Blätter */
  image: ImageInput | null;
  rewardText: string;
  rewardPages: string[] | null;
  rewardFont: string | null;
  rewardStickers: StickerSpec[] | null;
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

/** Prüft die Eingabe von create_riddle. Privat gibt es kein Rätsel: Dort kann niemand raten. */
export function parseRiddleInput(args: Record<string, unknown>): RiddleInput | Err {
  const audience = parseAudience(args, ['ueberall', 'kiez', 'gruppe', 'schaufenster'], 'Ein Rätsel');
  if (isErr(audience)) return audience;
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

  // Frage: Blatt mit Schrift oder Bild, Sticker auf dem einen oder dem anderen
  const q = obj(args.frage_gestaltung);
  const questionImage = parseImageInput(obj(args.frage_bild));
  if (isErr(questionImage)) return questionImage;
  const questionFont = parseSheetStyle(q);
  if (isErr(questionFont)) return questionFont;
  if (questionImage && questionFont) return { error: 'Mit Bild an der Frage gibt es keine Schrift; die Frage steht unter dem Bild.' };
  const questionStickers = parseStickers(q.sticker);
  if (isErr(questionStickers)) return questionStickers;

  // Belohnung: Bild mit Text darunter, oder Text auf Blättern
  const image = parseImageInput(args);
  if (isErr(image)) return image;
  const r = obj(args.belohnung_gestaltung);
  const rewardStickers = parseStickers(r.sticker);
  if (isErr(rewardStickers)) return rewardStickers;
  const rewardFont = parseSheetStyle(r);
  if (isErr(rewardFont)) return rewardFont;
  let rewardText = '';
  let rewardPages: string[] | null = null;
  if (image) {
    if (args.belohnung_blaetter !== undefined) return { error: 'Mit Bild steht der Text der Belohnung darunter; Blätter gibt es nur ohne Bild.' };
    if (rewardFont) return { error: 'Schrift gibt es nur bei einer Belohnung ohne Bild.' };
    rewardText = str(args.belohnung_text);
    if (rewardText.length > RIDDLE_REWARD_MAX) return { error: `Der Text unter dem Bild hat höchstens ${RIDDLE_REWARD_MAX} Zeichen.` };
  } else {
    const pages = parsePages(args.belohnung_text, args.belohnung_blaetter, PAGES_PER_POST, 'die Belohnung');
    if (isErr(pages)) return pages;
    if (!pages) return { error: 'Die Belohnung braucht ein Bild, einen Text oder beides.' };
    rewardPages = pages;
  }
  const location = parseLocation(args.ort);
  if (isErr(location)) return location;
  const draft = args.entwurf === true;
  if (draft && (audience.kind === 'gruppe' || audience.kind === 'schaufenster')) return { error: 'Entwürfe gibt es nur in Überall und Kiez.' };
  return {
    audience,
    question,
    answers,
    questionFont,
    questionStickers,
    questionImage,
    image,
    rewardText,
    rewardPages,
    rewardFont,
    rewardStickers,
    location,
    draft,
  };
}

// ---------------------------------------------------------------------------
// create_challenge: We-Challenge (ohne Coins, Maria Arkadieff 12.12.2026) und Me-Challenge (Vorher-Nachher)
// ---------------------------------------------------------------------------

export type ChallengeInput =
  | {
      kind: 'we';
      audience: Audience;
      title: string;
      text: string;
      image: ImageInput | null;
      edensteine: number | null;
      people: number;
      joinMode: 'open' | 'approval';
      days: number;
      location: string | null;
      draft: boolean;
      platforms: Platform[];
      look: Look | undefined;
    }
  | { kind: 'me'; audience: Audience; title: string; text: string; image: ImageInput | null };

export function parseChallengeInput(args: Record<string, unknown>): ChallengeInput | Err {
  const kind = str(args.art);
  if (args.coins !== undefined || args.betrag !== undefined) return { error: 'Coins gehen nur in der App.' };
  const title = str(args.titel);
  if (!title) return { error: 'Die Challenge braucht einen Titel.' };
  if (title.length > 60) return { error: 'Der Titel ist länger als 60 Zeichen.' };
  const image = parseImageInput(args);
  if (isErr(image)) return image;

  if (kind === 'me') {
    const audience = parseAudience(args, ['ueberall', 'kiez', 'privat', 'gruppe'], 'Eine Me-Challenge');
    if (isErr(audience)) return audience;
    const text = str(args.text);
    if (text.length > ME_TEXT_MAX) return { error: `Der Text zum Vorher hat höchstens ${ME_TEXT_MAX} Zeichen.` };
    for (const key of ['edensteine', 'personen', 'beitreten', 'frist_tage', 'entwurf', 'weiterposten']) {
      if (args[key] !== undefined) return { error: `${key} gibt es bei einer Me-Challenge nicht.` };
    }
    return { kind: 'me', audience, title, text, image };
  }
  if (kind !== 'we') return { error: 'art ist "we" (We-Challenge) oder "me" (Me-Challenge mit Vorher und Nachher).' };

  // Privat gibt es keine We-Challenge: Sie braucht andere, die sie annehmen (Daria, 27.10.2026)
  const audience = parseAudience(args, ['ueberall', 'kiez', 'gruppe'], 'Eine We-Challenge');
  if (isErr(audience)) return audience;
  const text = str(args.text);
  if (text.length > 500) return { error: 'Der Text ist länger als 500 Zeichen.' };
  const group = audience.kind === 'gruppe';
  if (!group && !image) return { error: 'Eine We-Challenge im Kiez braucht ein Bild: Zeige, wo geholfen werden soll.' };
  const steine = args.edensteine;
  const edensteine = steine === undefined || steine === null ? null : Math.floor(num(steine, 0));
  if (edensteine !== null && (edensteine < 1 || edensteine > 10)) return { error: 'Edensteine: 1 bis 10.' };
  if (group && edensteine === null) return { error: 'Eine Aufgabe in der Gruppe braucht Edensteine (1 bis 10).' };
  const people = Math.floor(num(args.personen, 1));
  if (people < 1 || people > PEOPLE_MAX) return { error: `personen: 1 bis ${PEOPLE_MAX}.` };
  const join = str(args.beitreten) || 'offen';
  if (join !== 'offen' && join !== 'anfrage') return { error: 'beitreten ist "offen" oder "anfrage".' };
  const days = Math.floor(num(args.frist_tage, 7));
  if (!(CHALLENGE_DAYS as readonly number[]).includes(days)) return { error: `frist_tage ist ${CHALLENGE_DAYS.join(', ')}.` };
  const location = parseLocation(args.ort);
  if (isErr(location)) return location;
  const draft = args.entwurf === true;
  if (draft && group) return { error: 'Aufgaben in Gruppen gibt es nicht als Entwurf.' };
  const cross = parseCrosspost(args, audience, draft);
  if (isErr(cross)) return cross;
  return {
    kind: 'we',
    audience,
    title,
    text,
    image,
    edensteine,
    people,
    joinMode: join === 'anfrage' ? 'approval' : 'open',
    days,
    location,
    draft,
    ...cross,
  };
}

// ---------------------------------------------------------------------------
// Vorhandene Posts: weiterposten, veröffentlichen, löschen, auflisten
// ---------------------------------------------------------------------------

/** Prüft die Eingabe von crosspost_post. Die ID darf auch als Link kommen. */
export function parseCrosspostInput(args: Record<string, unknown>): { id: string; platforms: Platform[]; look: Look | undefined } | Err {
  const id = parsePostId(args.post_id);
  if (isErr(id)) return id;
  const cross = parseCrosspost(args, null, false);
  if (isErr(cross)) return cross;
  if (!cross.platforms.length) return { error: 'Sag, wohin der Post weitergehen soll.' };
  return { id, ...cross };
}

/** Prüft die Eingabe von publish_draft */
export function parsePublishInput(
  args: Record<string, unknown>,
  now = new Date(),
): { id: string; days: number | null; at: string | null; platforms: Platform[]; look: Look | undefined } | Err {
  const id = parsePostId(args.post_id);
  if (isErr(id)) return id;
  const days = args.frist_tage === undefined ? null : Math.floor(num(args.frist_tage, 0));
  if (days !== null && !(CHALLENGE_DAYS as readonly number[]).includes(days)) return { error: `frist_tage ist ${CHALLENGE_DAYS.join(', ')}.` };
  // Planen: Der Zeitplaner setzt die Frist beim Veröffentlichen selbst (7 Tage bei We-Challenges)
  if (args.um !== undefined && days !== null) return { error: 'Geplante We-Challenges laufen 7 Tage. frist_tage gilt nur beim sofortigen Veröffentlichen.' };
  const at = args.um === undefined ? null : parseWhen(args.um, now);
  if (isErr(at)) return at;
  const cross = parseCrosspost(args, null, false);
  if (isErr(cross)) return cross;
  return { id, days, at, ...cross };
}

/** Plattformen für delete_crosspost: ohne Angabe alle */
export function parseUncrosspostInput(args: Record<string, unknown>): { id: string; platforms: Platform[] | null } | Err {
  const id = parsePostId(args.post_id);
  if (isErr(id)) return id;
  const platforms = parsePlatforms(args.plattformen);
  if (isErr(platforms)) return platforms;
  return { id, platforms: platforms.length ? platforms : null };
}

// ---------------------------------------------------------------------------
// Bearbeiten und Nachher (Maria Arkadieff, 12.12.2026: „1 bis 3“)
// ---------------------------------------------------------------------------

export type EditInput = {
  id: string;
  title: string | null;
  /** Bild-Post: Text unter dem Bild; We-Challenge: Beschreibung; Text-Post: Begleittext (beschreibung) */
  body: string | null;
  /** Nur Text-Posts: neue Blätter */
  pages: string[] | null;
  sheetFont: string | null;
  location: string | null;
  audience: 'ueberall' | 'kiez' | 'privat' | null;
};

/**
 * Prüft die Eingabe von edit_post. Was fehlt, bleibt. Welche Felder zur Art des Posts passen, prüft index.ts,
 * sobald der Post geladen ist.
 */
export function parseEditInput(args: Record<string, unknown>): EditInput | Err {
  const id = parsePostId(args.post_id);
  if (isErr(id)) return id;
  if (args.coins !== undefined || args.betrag !== undefined) return { error: 'Coins gehen nur in der App.' };
  const title = args.titel === undefined ? null : str(args.titel);
  if (title !== null && title.length > 60) return { error: 'Der Titel ist länger als 60 Zeichen.' };
  const body = args.beschreibung === undefined ? null : str(args.beschreibung);
  if (body !== null && body.length > 500) return { error: 'Der Text ist länger als 500 Zeichen.' };
  const pages = parsePages(args.text, args.blaetter, PAGES_PER_POST, 'den Text');
  if (isErr(pages)) return pages;
  if (pages === null && (args.text !== undefined || args.blaetter !== undefined)) return { error: 'Die Blätter dürfen nicht leer sein.' };
  const sheetFont = parseSheetStyle(args.gestaltung);
  if (isErr(sheetFont)) return sheetFont;
  // Zurück auf die Standardschrift: inter ausdrücklich, denn set_challenge_pages behält sonst die alte
  const font = sheetFont ?? (args.gestaltung !== undefined ? 'inter' : null);
  if (font && !pages) return { error: 'Schrift nur zusammen mit den Blättern (text oder blaetter).' };
  const location = args.ort === undefined ? null : parseLocation(args.ort);
  if (isErr(location)) return location;
  if (args.ort !== undefined && !location) return { error: 'Der Ort darf nicht leer sein.' };
  const kind = args.publikum === undefined ? null : str(args.publikum);
  if (kind !== null && kind !== 'ueberall' && kind !== 'kiez' && kind !== 'privat') {
    return { error: 'publikum ändern geht zwischen ueberall, kiez und privat. Gruppen und Schaufenster bleiben, wie sie sind.' };
  }
  const audience = kind as EditInput['audience'];
  if (title === null && body === null && !pages && location === null && audience === null) return { error: 'Sag, was sich ändern soll.' };
  return { id, title, body, pages, sheetFont: font, location, audience };
}

/** Prüft die Eingabe von add_after: Nachher einer eigenen Me-Challenge, Bild und/oder Text */
export function parseAfterInput(args: Record<string, unknown>): { id: string; text: string; image: ImageInput | null } | Err {
  const id = parsePostId(args.post_id);
  if (isErr(id)) return id;
  const image = parseImageInput(args);
  if (isErr(image)) return image;
  const text = str(args.text);
  if (text.length > ME_TEXT_MAX) return { error: `Der Text zum Nachher hat höchstens ${ME_TEXT_MAX} Zeichen.` };
  if (!image && !text) return { error: 'Das Nachher braucht ein Bild, einen Text oder beides.' };
  return { id, text, image };
}

/** Rückmeldung zu einem Rätsel aus seinen Kommentaren: Lösende („✓ Gelöst!“) und falsche Versuche (übrige) */
export function riddleStats(comments: { riddle_solved: boolean | null }[]) {
  const solved = comments.filter((c) => c.riddle_solved).length;
  return { geloest: solved, versuche: comments.length - solved };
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

/** Art eines Posts für list_posts, in den Worten der App */
export function postKind(r: { type: string; riddle_question?: string | null; image_path?: string | null; pages?: unknown }) {
  if (r.riddle_question) return 'rätsel';
  if (r.type === 'before_after') return 'me-challenge';
  if (r.type === 'individual') return 'we-challenge';
  if (Array.isArray(r.pages)) return 'text';
  return 'bild';
}

/** Publikum eines Posts für list_posts */
export function postAudience(r: { visibility?: string | null; local_only?: boolean | null; group_id?: string | null; showcase_id?: string | null; very_private?: boolean | null }) {
  const base = r.showcase_id ? 'schaufenster' : r.group_id ? 'gruppe' : r.visibility === 'private' ? 'privat' : r.local_only ? 'kiez' : 'ueberall';
  return r.very_private ? `${base}, sehr privat` : base;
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

/**
 * `post`: Foto aus einem eigenen Post (auch Entwurf) übernehmen, `nr` 1 = erstes Bild (Maria Arkadieff, 12.12.2026,
 * Fehlerbericht): Base64 muss die KI Zeichen für Zeichen in den Aufruf schreiben und verschreibt sich bei langen Bildern.
 * So lädt sie das Foto in der App hoch, und die KI verweist nur noch darauf.
 */
export type ImageInput = { url: string } | { bytes: Uint8Array } | { post: string; nr: number };

/** Erkannter Dateityp aus den ersten Bytes, für Fehlermeldungen */
export function sniffImageType(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return 'JPEG';
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'PNG';
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return 'GIF';
  if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[8] === 0x57 && bytes[9] === 0x45) return 'WebP';
  return 'unbekannt';
}

/** Fehlt das Ende eines JPEG (FF D9) oder PNG (IEND)? Dann ist das Base64 abgeschnitten. */
export function looksTruncated(bytes: Uint8Array): boolean {
  const n = bytes.length;
  const type = sniffImageType(bytes);
  if (type === 'JPEG') {
    // Nach FF D9 dürfen ein paar Füllbytes folgen
    for (let i = n - 2; i >= Math.max(0, n - 32); i--) if (bytes[i] === 0xff && bytes[i + 1] === 0xd9) return false;
    return true;
  }
  if (type === 'PNG') return !(n >= 8 && bytes[n - 8] === 0x49 && bytes[n - 7] === 0x45 && bytes[n - 6] === 0x4e && bytes[n - 5] === 0x44);
  return false;
}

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

/** Liest bild_aus_post, bild_url oder bild_base64. `null`: kein Bild. */
export function parseImageInput(args: Record<string, unknown>): ImageInput | null | { error: string } {
  const url = str(args.bild_url);
  const b64 = str(args.bild_base64);
  const fromPost = str(args.bild_aus_post);
  if ([url, b64, fromPost].filter(Boolean).length > 1) {
    return { error: 'Gib das Bild nur auf einem Weg an: bild_aus_post, bild_url oder bild_base64.' };
  }
  if (fromPost) {
    const id = parsePostId(fromPost);
    if (isErr(id)) return { error: 'bild_aus_post braucht die ID eines eigenen Posts aus list_posts.' };
    const nr = args.bild_nr === undefined ? 1 : Number(args.bild_nr);
    if (!Number.isInteger(nr) || nr < 1 || nr > 20) return { error: 'bild_nr ist die Nummer des Bildes im Post, ab 1.' };
    return { post: id, nr };
  }
  if (url) return safeImageUrl(url) ? { url } : { error: 'Die Bildadresse muss eine öffentliche https-Adresse sein.' };
  if (!b64) return null;
  // Auch URL-sicheres Base64 (- und _) und fehlendes = am Ende
  const clean = b64.replace(/^data:[^,]*;base64,/i, '').replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  if (clean.length > Math.ceil(IMAGE_MAX_BYTES / 3) * 4) return { error: 'Das Bild ist größer als 10 MB.' };
  const bad = clean.replace(/=+$/, '').search(/[^A-Za-z0-9+/]/);
  const tail = clean.replace(/=+$/, '').length % 4;
  if (bad >= 0 || tail === 1) {
    const where = bad >= 0
      ? `ungültiges Zeichen „${clean[bad]}“ an Stelle ${bad + 1}`
      : 'die Länge geht nicht auf (ein Zeichen zu viel oder zu wenig)';
    return {
      error:
        `bild_base64 ist kein gültiges Base64: ${clean.length} Zeichen angekommen, ${where}. ` +
        'Lange Bilder verschreiben sich beim Abschreiben leicht: besser das Foto in der App als Entwurf hochladen und mit bild_aus_post verweisen.',
    };
  }
  let bytes: Uint8Array;
  try {
    bytes = Uint8Array.from(atob(clean), (c) => c.charCodeAt(0));
  } catch {
    return { error: `bild_base64 ist kein gültiges Base64 (${clean.length} Zeichen angekommen).` };
  }
  return bytes.length ? { bytes } : { error: 'bild_base64 ist leer.' };
}

/** Meldung, wenn ein Bild sich nicht dekodieren lässt: Größe, Typ, abgeschnitten? */
export function unreadableImageMessage(bytes: Uint8Array): string {
  const type = sniffImageType(bytes);
  const cut = looksTruncated(bytes) ? ', das Ende fehlt (abgeschnitten)' : ', vermutlich unterwegs verfälscht';
  return (
    `Das Bild ließ sich nicht lesen (${bytes.length} Bytes, erkannt: ${type}${type === 'JPEG' || type === 'PNG' ? cut : ''}). ` +
    'Bei bild_base64 besser das Foto in der App als Entwurf hochladen und mit bild_aus_post verweisen.'
  );
}

/**
 * Punkt eines Ortes aus der Antwort von Nominatim (wie lookupAddress in src/data/location.ts), auf rund 100 m
 * gerundet wie roundCoords. Ohne Punkt erschiene ein Kiez-Post in jedem Kiez-Feed, egal wie weit weg
 * (src/data/nearby.ts: „Challenges ohne Punkt zählen immer zum Kiez“). `null`: nichts gefunden.
 */
export function coordsFromNominatim(answer: unknown): { lat: number; lng: number } | null {
  const hit = Array.isArray(answer) ? (answer[0] as { lat?: unknown; lon?: unknown } | undefined) : undefined;
  const lat = Number(hit?.lat);
  const lng = Number(hit?.lon);
  if (!hit || hit.lat === undefined || hit.lon === undefined || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat: Math.round(lat * 1000) / 1000, lng: Math.round(lng * 1000) / 1000 };
}

// ---------------------------------------------------------------------------
// Routine und Schaufenster: Aufgaben, Termine, Stapel (Maria Arkadieff, 21.12.2026: „Termine und To-dos in die
// Schnittstelle“). Gleiche Grenzen und Regeln wie ReminderForm, stacks.ts und schaufenster/[id]/termin.tsx.
// ---------------------------------------------------------------------------

/**
 * Zeitzone für Tage und Uhrzeiten. Die App rechnet mit der Uhr des Geräts; der Server kennt sie nicht und nimmt Berlin,
 * wie `weiterposten` und `kalender`.
 */
export const ZONE = 'Europe/Berlin';

/** Grenzen wie die Datenbank (reminders, reminder_stacks, showcase_events) und die Formulare der App */
export const TODO_WANT_MAX = 60;
export const TODO_TEXT_MAX = 500;
export const TODO_PLACE_MAX = 200;
export const TODO_PHONE_MAX = 40;
export const TODO_LINK_MAX = 500;
export const STACK_NAME_MAX = 40;
export const EVENT_TITLE_MAX = 80;
export const EVENT_PLACE_MAX = 160;
export const EVENT_TEXT_MAX = 1000;
/** „bis“ ohne Uhrzeit: Die Frist endet mit dem Tag (END_OF_DAY in reminderDates.ts) */
export const END_OF_DAY = '23:59';
/** Höchstzahl Termine bei list_events */
export const EVENTS_MAX = 50;

const TIME_RE = /^([01]?\d|2[0-3]):([0-5]\d)$/;

/** Uhrzeit wie im Formular: „9:00“, „09:00“, auch „9.00“ oder „9:00 Uhr“ → „09:00“. `null`: keine Uhrzeit. */
export function parseTime(v: unknown): string | null {
  const m = str(v).replace(/\s*uhr$/i, '').replace('.', ':').match(TIME_RE);
  return m ? `${m[1].padStart(2, '0')}:${m[2]}` : null;
}

/** Tag „JJJJ-MM-TT“ eines Zeitpunkts in der Zeitzone */
export const zoneDate = (at: Date, zone = ZONE) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);

/** Uhrzeit „HH:MM“ eines Zeitpunkts in der Zeitzone */
export const zoneTime = (at: Date, zone = ZONE) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(at);

/** Tag „JJJJ-MM-TT“ plus n Tage */
export function shiftDay(day: string, n: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** 1 = Montag … 7 = Sonntag */
export function isoWeekdayOf(day: string): number {
  const d = new Date(`${day}T12:00:00Z`).getUTCDay();
  return d === 0 ? 7 : d;
}

/** Erster Buchstabe groß, wie capitalize in reminderDates.ts (Termine stehen ohne „Ich will“) */
export const capitalizeFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** „2026-12-24“ → „24.12.2026“ */
export const germanDay = (day: string) => `${day.slice(8, 10)}.${day.slice(5, 7)}.${day.slice(0, 4)}`;

/** Ortszeit (Tag und Uhrzeit) → Zeitpunkt. Der Versatz wird an der Stelle selbst gemessen, so stimmt die Sommerzeit. */
export function zonedToUtc(day: string, time: string, zone = ZONE): Date {
  const [y, m, d] = day.split('-').map(Number);
  const [h, min] = time.split(':').map(Number);
  const wall = Date.UTC(y, m - 1, d, h, min);
  let guess = wall;
  for (let i = 0; i < 2; i++) {
    const at = new Date(guess);
    const [sd, st] = [zoneDate(at, zone), zoneTime(at, zone)];
    const shown = Date.UTC(Number(sd.slice(0, 4)), Number(sd.slice(5, 7)) - 1, Number(sd.slice(8, 10)), Number(st.slice(0, 2)), Number(st.slice(3, 5)));
    guess += wall - shown;
  }
  return new Date(guess);
}

/** Planen: frühestens 2 Minuten, spätestens 60 Tage voraus (wie schedule_challenge in der Datenbank) */
export const SCHEDULE_MIN_MS = 2 * 60_000;
export const SCHEDULE_MAX_DAYS = 60;
const ISO_AT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/i;

/**
 * Zeitpunkt zum Veröffentlichen (Parameter `um`): „24.12. 18:00“, „morgen 9:00“, „2026-12-24 18:00“ in deutscher Zeit
 * oder ISO 8601 mit Zeitzone. Gibt den Zeitpunkt als ISO-Text zurück.
 */
export function parseWhen(v: unknown, now = new Date()): string | Err {
  const raw = str(v);
  if (!raw) return { error: 'um braucht Tag und Uhrzeit, etwa „24.12. 18:00“.' };
  let at: Date;
  if (ISO_AT.test(raw)) at = new Date(raw);
  else {
    const m = raw.match(/^(.+?)[\s,T]+(?:um\s+)?(\d{1,2}[:.]\d{2}(?:\s*uhr)?)$/i);
    const time = m ? parseTime(m[2]) : null;
    if (!m || !time) return { error: `Den Zeitpunkt verstehe ich nicht: „${raw}“. Bitte so: 24.12. 18:00 oder morgen 9:00.` };
    const day = parseDay(m[1].trim(), now);
    if (isErr(day)) return day;
    at = zonedToUtc(day, time);
  }
  if (Number.isNaN(at.getTime())) return { error: `Den Zeitpunkt verstehe ich nicht: „${raw}“.` };
  if (at.getTime() < now.getTime() + SCHEDULE_MIN_MS) return { error: 'Der Zeitpunkt muss mindestens 2 Minuten in der Zukunft liegen.' };
  if (at.getTime() > now.getTime() + SCHEDULE_MAX_DAYS * 86_400_000) return { error: `Planen geht höchstens ${SCHEDULE_MAX_DAYS} Tage voraus.` };
  return at.toISOString();
}

/** Zeitpunkt in deutscher Zeit, „24.12.2026, 18:00“ */
export const germanAt = (iso: string) => `${germanDay(zoneDate(new Date(iso)))}, ${zoneTime(new Date(iso))}`;

const DATE_DE = /^(\d{1,2})[.,/](\d{1,2})(?:[.,/](\d{4}|\d{2}))?\.?$/;

/**
 * Tag wie im Formular (parseDate): „24.12.“, „24.12.2026“, „24.12.26“, dazu „2026-12-24“, „heute“, „morgen“,
 * „übermorgen“. Ohne Jahr der nächste solche Tag. Vergangene Tage gehen nicht, wie in der App.
 */
export function parseDay(v: unknown, now = new Date()): string | Err {
  const raw = str(v);
  const s = raw.toLowerCase();
  if (!s) return { error: 'Das Datum fehlt.' };
  const today = zoneDate(now);
  if (s === 'heute') return today;
  if (s === 'morgen') return shiftDay(today, 1);
  if (s === 'übermorgen' || s === 'uebermorgen') return shiftDay(today, 2);
  const valid = (y: number, mo: number, d: number) => {
    const c = new Date(Date.UTC(y, mo - 1, d));
    return c.getUTCFullYear() === y && c.getUTCMonth() === mo - 1 && c.getUTCDate() === d ? c.toISOString().slice(0, 10) : null;
  };
  let day: string | null = null;
  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  const de = s.match(DATE_DE);
  if (iso) day = valid(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  else if (de?.[3]) day = valid(de[3].length === 2 ? 2000 + Number(de[3]) : Number(de[3]), Number(de[2]), Number(de[1]));
  else if (de) {
    // Ohne Jahr: dieses Jahr, sonst ein späteres (29.02. bis zum nächsten Schaltjahr)
    const year = Number(today.slice(0, 4));
    for (let y = year; y <= year + 4 && !day; y++) {
      const c = valid(y, Number(de[2]), Number(de[1]));
      if (c && c >= today) day = c;
    }
  }
  if (!day) return { error: `Das Datum verstehe ich nicht: „${raw}“. Bitte so: 24.12., 24.12.2026 oder 2026-12-24.` };
  if (day < today) return { error: `Der ${germanDay(day)} ist schon vorbei.` };
  return day;
}

const WEEKDAY_NAMES = ['mo', 'di', 'mi', 'do', 'fr', 'sa', 'so'];
/** Wochentag als Zahl 1 = Montag … 7 = Sonntag, auch „Mo“ oder „Montag“. `null`: keiner. */
export function parseWeekday(v: unknown): number | null {
  const n = typeof v === 'number' ? v : /^\d$/.test(str(v)) ? Number(str(v)) : NaN;
  if (Number.isInteger(n)) return n >= 1 && n <= 7 ? n : null;
  const i = WEEKDAY_NAMES.indexOf(str(v).toLowerCase().slice(0, 2));
  return i >= 0 ? i + 1 : null;
}
const DAY_SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

/** ID (UUID) einer Aufgabe, eines Stapels oder Termins */
export function parseId(v: unknown, what: string): string | Err {
  const id = str(v).toLowerCase();
  return UUID.test(id) ? id : { error: `Die ID ${what} fehlt oder stimmt nicht.` };
}

/** Link wie normalizeLink in der App; nur Webseite, Mail und Telefon (safeUrl) */
function parseLink(v: string): string | Err {
  if (!v) return '';
  const url = /^[a-z][a-z0-9+.-]*:/i.test(v) ? v : `https://${v}`;
  if (!/^(https?:\/\/|mailto:|tel:)/i.test(url)) return { error: 'Der Link muss eine Webseite, eine Mail- oder Telefonadresse sein.' };
  return url.length > TODO_LINK_MAX ? { error: `Der Link hat höchstens ${TODO_LINK_MAX} Zeichen.` } : url;
}

/** Arten wie die Reiter im Formular: Einmalig (mit Tag oder „Irgendwann“), x-mal pro Woche, feste Tage */
export const TODO_KINDS = ['einmal', 'ohne_datum', 'pro_woche', 'feste_tage'] as const;
export type TodoKind = (typeof TODO_KINDS)[number];

/** Spalten einer Zeile in `reminders`, wie createReminder und replaceReminder sie schreiben */
export type TodoRow = {
  want: string;
  description: string | null;
  per_week: number | null;
  preferred_day: number | null;
  weekdays: number[] | null;
  on_date: string | null;
  at_time: string | null;
  until_time: string | null;
  required: boolean;
  place: string | null;
  phone: string | null;
  link: string | null;
};
export type TodoRecord = TodoRow & { stack_id: string | null };
/** Stapel: `undefined` bleibt, `null` nimmt die Aufgabe herunter, sonst ein vorhandener oder ein neuer */
export type StackChoice = { id: string } | { name: string } | null | undefined;
export type TodoInput = { row: TodoRow; stack: StackChoice };

export const todoKindOf = (r: Pick<TodoRow, 'per_week' | 'weekdays' | 'on_date'>): TodoKind =>
  r.on_date ? 'einmal' : r.per_week ? 'pro_woche' : r.weekdays?.length ? 'feste_tage' : 'ohne_datum';

/** Termin heißt in der App: einmalig mit „um“, ohne „bis“ (kindOf in reminderDates.ts) */
export const isAppointment = (r: Pick<TodoRow, 'on_date' | 'at_time' | 'until_time'>) => !!r.on_date && !!r.at_time && !r.until_time;

/** Name eines Stapels: 1 bis 40 Zeichen */
export function parseStackName(v: unknown): string | Err {
  const name = str(v);
  if (!name) return { error: 'Der Stapel braucht einen Namen.' };
  return name.length > STACK_NAME_MAX ? { error: `Der Name eines Stapels hat höchstens ${STACK_NAME_MAX} Zeichen.` } : name;
}

/**
 * Prüft create_todo und edit_todo wie das Formular „Neue Erinnerung“. Beim Ändern (`existing`) bleibt, was fehlt; wechselt
 * die Art, gelten nur noch die Zeitfelder der neuen Art (wie replaceReminder, Constraint `reminders_art`).
 */
export function parseTodoInput(args: Record<string, unknown>, existing: TodoRecord | null, now = new Date()): TodoInput | Err {
  // Ohne art: aus datum, tage oder mal erkannt, sonst wie bisher bzw. ohne Datum
  const hinted: TodoKind | null = given(args.datum) ? 'einmal' : given(args.tage) ? 'feste_tage' : given(args.mal) ? 'pro_woche' : null;
  const kind = (str(args.art) || hinted || (existing ? todoKindOf(existing) : 'ohne_datum')) as TodoKind;
  if (!TODO_KINDS.includes(kind)) return { error: `art ist ${TODO_KINDS.join(', ')}.` };
  const same = !!existing && todoKindOf(existing) === kind;

  // Felder, die nicht zur Art passen, lieber melden als still verwerfen
  const foreign: Record<TodoKind, string[]> = {
    einmal: ['mal', 'lieblingstag', 'tage'],
    ohne_datum: ['datum', 'um', 'bis', 'pflicht', 'mal', 'lieblingstag', 'tage'],
    pro_woche: ['datum', 'um', 'bis', 'pflicht', 'tage'],
    feste_tage: ['datum', 'pflicht', 'mal', 'lieblingstag'],
  };
  const wrong = foreign[kind].filter((k) => given(args[k]));
  if (wrong.length) return { error: `${wrong.join(', ')} ${wrong.length === 1 ? 'passt' : 'passen'} nicht zu art "${kind}".` };

  const want = (args.was !== undefined ? str(args.was) : existing?.want ?? '').replace(/^ich will\s+/i, '').trim();
  if (!want) return { error: 'Schreib in was, was ansteht, z. B. „joggen gehen“.' };
  if (want.length > TODO_WANT_MAX) return { error: `was hat höchstens ${TODO_WANT_MAX} Zeichen.` };
  const text = (key: string, old: string | null | undefined, max: number, label: string): string | null | Err => {
    const v = args[key] !== undefined ? str(args[key]) : (old ?? '');
    return v.length > max ? { error: `${label} hat höchstens ${max} Zeichen.` } : v || null;
  };
  const description = text('beschreibung', existing?.description, TODO_TEXT_MAX, 'beschreibung');
  if (isErr(description)) return description;
  const place = text('ort', existing?.place, TODO_PLACE_MAX, 'ort');
  if (isErr(place)) return place;
  const phone = text('telefon', existing?.phone, TODO_PHONE_MAX, 'telefon');
  if (isErr(phone)) return phone;
  const link = parseLink(args.link !== undefined ? str(args.link) : (existing?.link ?? ''));
  if (isErr(link)) return link;

  // Uhrzeiten: angegeben, sonst bei gleicher Art die alten
  const timeOf = (key: 'um' | 'bis', old: string | null | undefined): string | null | Err => {
    const v = args[key] !== undefined ? args[key] : same ? old?.slice(0, 5) : undefined;
    if (!given(v)) return null;
    return parseTime(v) ?? { error: `${key} ist eine Uhrzeit, z. B. ${key === 'um' ? '9:00' : '18:00'}.` };
  };
  const at = timeOf('um', existing?.at_time);
  if (isErr(at)) return at;
  const until = timeOf('bis', existing?.until_time);
  if (isErr(until)) return until;

  const row: TodoRow = {
    want,
    description,
    per_week: null,
    preferred_day: null,
    weekdays: null,
    on_date: null,
    at_time: null,
    until_time: null,
    required: true,
    place,
    phone,
    link: link || null,
  };
  if (kind === 'einmal') {
    let day: string;
    if (given(args.datum)) {
      const d = parseDay(args.datum, now);
      if (isErr(d)) return d;
      day = d;
    } else if (same && existing?.on_date) day = existing.on_date;
    else return { error: 'Für art "einmal" fehlt datum, z. B. 24.12. oder morgen.' };
    row.on_date = day;
    row.at_time = at;
    row.until_time = until;
    row.required = args.pflicht !== undefined ? args.pflicht !== false : same ? existing!.required !== false : true;
  } else if (kind === 'pro_woche') {
    const times = args.mal !== undefined ? Number(args.mal) : same ? existing!.per_week : 1;
    if (!Number.isInteger(times) || times! < 1 || times! > 7) return { error: 'mal ist eine Zahl von 1 bis 7.' };
    row.per_week = times;
    const fav = args.lieblingstag !== undefined ? args.lieblingstag : same ? existing!.preferred_day : null;
    if (given(fav)) {
      const d = parseWeekday(fav);
      if (!d) return { error: 'lieblingstag ist ein Wochentag, 1 = Montag bis 7 = Sonntag.' };
      row.preferred_day = d;
    }
  } else if (kind === 'feste_tage') {
    const raw = args.tage !== undefined ? args.tage : same ? existing!.weekdays : null;
    const list = Array.isArray(raw) ? raw.map(parseWeekday) : [];
    if (!list.length) return { error: 'Für art "feste_tage" fehlt tage, z. B. [1, 3] für Montag und Mittwoch.' };
    if (list.some((d) => d === null)) return { error: 'tage sind Wochentage, 1 = Montag bis 7 = Sonntag.' };
    row.weekdays = [...new Set(list as number[])].sort((a, b) => a - b);
    row.at_time = at;
    row.until_time = until;
  }

  // Stapel nur bei einmaligen (Formular: Stapel nur bei „Einmalig“)
  const once = kind === 'einmal' || kind === 'ohne_datum';
  if (given(args.stapel_id) && given(args.neuer_stapel)) return { error: 'Entweder stapel_id oder neuer_stapel.' };
  let stack: StackChoice;
  if (given(args.neuer_stapel)) {
    const name = parseStackName(args.neuer_stapel);
    if (isErr(name)) return name;
    stack = { name };
  } else if (args.stapel_id === null || (args.stapel_id !== undefined && ['', 'keiner'].includes(str(args.stapel_id).toLowerCase()))) {
    stack = null;
  } else if (args.stapel_id !== undefined) {
    const id = parseId(args.stapel_id, 'des Stapels (list_todos)');
    if (isErr(id)) return id;
    stack = { id };
  }
  if (stack && !once) return { error: 'Stapel gibt es nur für einmalige Aufgaben und Termine (art "einmal" oder "ohne_datum").' };
  if (!once && existing?.stack_id) stack = null;
  return { row, stack };
}

/** Wann, in Worten: „Termin am 24.12.2026 um 19:00“, „3× pro Woche, am liebsten Mo“, „Mo, Mi von 7:00 bis 8:00“ */
export function todoWhen(r: Pick<TodoRow, 'per_week' | 'preferred_day' | 'weekdays' | 'on_date' | 'at_time' | 'until_time' | 'required'>): string {
  const t = (x: string) => x.slice(0, 5);
  const times =
    r.at_time && r.until_time
      ? ` von ${t(r.at_time)} bis ${t(r.until_time)}`
      : r.at_time
        ? ` um ${t(r.at_time)}`
        : r.until_time
          ? t(r.until_time) === END_OF_DAY
            ? ' bis Tagesende'
            : ` bis ${t(r.until_time)}`
          : '';
  if (r.on_date) return `${isAppointment(r) ? 'Termin' : 'Aufgabe'} am ${germanDay(r.on_date)}${times}${r.required === false ? ', optional' : ''}`;
  if (r.per_week) return `${r.per_week}× pro Woche${r.preferred_day ? `, am liebsten ${DAY_SHORT[r.preferred_day - 1]}` : ''}`;
  if (r.weekdays?.length) return `${r.weekdays.map((d) => DAY_SHORT[d - 1]).join(', ')}${times}`;
  return 'ohne Datum';
}

/** Wie eine Aufgabe endet (ReminderEnd): wie die Knöpfe an der Karte, „endgueltig“ löscht ganz */
export const TODO_ENDS = { loeschen: 'deleted', abbrechen: 'cancelled', absagen: 'cancelled', aufgeben: 'given_up', endgueltig: null } as const;
export type TodoEnd = keyof typeof TODO_ENDS;

export function parseTodoEnd(args: Record<string, unknown>): { id: string; how: TodoEnd } | Err {
  const id = parseId(args.aufgabe_id, 'der Aufgabe (list_todos)');
  if (isErr(id)) return id;
  const how = (str(args.wie) || 'loeschen') as TodoEnd;
  if (!(how in TODO_ENDS)) return { error: `wie ist ${Object.keys(TODO_ENDS).join(', ')}.` };
  return { id, how };
}

/** Zeile in `showcase_events`, soweit das Formular sie füllt */
export type EventRecord = { title: string; body: string | null; location: string | null; starts_at: string; ends_at: string | null };
export type EventInput = { fields: EventRecord; image: ImageInput | null; platforms: Platform[]; look: Look | undefined };

/**
 * Prüft create_event und edit_event wie das Formular „Termin erstellen“: Titel Pflicht, Datum und Beginn Pflicht, Ende
 * frei; liegt das Ende vor dem Beginn, geht der Termin über Mitternacht. Beim Ändern bleibt, was fehlt.
 */
export function parseEventInput(args: Record<string, unknown>, existing: EventRecord | null, now = new Date()): EventInput | Err {
  const title = args.titel !== undefined ? str(args.titel) : existing?.title ?? '';
  if (!title) return { error: 'Der Termin braucht einen titel.' };
  if (title.length > EVENT_TITLE_MAX) return { error: `titel hat höchstens ${EVENT_TITLE_MAX} Zeichen.` };
  const body = args.text !== undefined ? str(args.text) : existing?.body ?? '';
  if (body.length > EVENT_TEXT_MAX) return { error: `text hat höchstens ${EVENT_TEXT_MAX} Zeichen.` };
  const location = args.ort !== undefined ? str(args.ort) : existing?.location ?? '';
  if (location.length > EVENT_PLACE_MAX) return { error: `ort hat höchstens ${EVENT_PLACE_MAX} Zeichen.` };

  const oldStart = existing ? new Date(existing.starts_at) : null;
  let day: string;
  if (given(args.datum)) {
    const d = parseDay(args.datum, now);
    if (isErr(d)) return d;
    day = d;
  } else if (oldStart) day = zoneDate(oldStart);
  else return { error: 'Für den Termin fehlt datum, z. B. 24.12. oder morgen.' };
  const fromRaw = args.beginn !== undefined ? args.beginn : oldStart ? zoneTime(oldStart) : '';
  const from = parseTime(fromRaw);
  if (!from) return { error: given(fromRaw) ? 'beginn ist eine Uhrzeit, z. B. 19:00.' : 'Für den Termin fehlt beginn, z. B. 19:00.' };
  const untilRaw = args.ende !== undefined ? args.ende : existing?.ends_at ? zoneTime(new Date(existing.ends_at)) : '';
  const until = given(untilRaw) ? parseTime(untilRaw) : null;
  if (given(untilRaw) && !until) return { error: 'ende ist eine Uhrzeit, z. B. 22:00.' };

  const start = zonedToUtc(day, from);
  let end = until ? zonedToUtc(day, until) : null;
  if (end && end <= start) end = zonedToUtc(shiftDay(day, 1), until!);

  const image = parseImageInput(args);
  if (isErr(image)) return image;
  const platforms = parsePlatforms(args.weiterposten);
  if (isErr(platforms)) return platforms;
  return {
    fields: { title, body: body || null, location: location || null, starts_at: start.toISOString(), ends_at: end ? end.toISOString() : null },
    image,
    platforms,
    look: parseLook(args),
  };
}

/** Beginn und Ende in Worten, Berliner Zeit: „24.12.2026, 19:00 bis 22:00“ */
export function eventWhen(e: Pick<EventRecord, 'starts_at' | 'ends_at'>): string {
  const start = new Date(e.starts_at);
  const end = e.ends_at ? new Date(e.ends_at) : null;
  const day = zoneDate(start);
  const tail = !end ? '' : zoneDate(end) === day ? ` bis ${zoneTime(end)}` : ` bis ${germanDay(zoneDate(end))}, ${zoneTime(end)}`;
  return `${germanDay(day)}, ${zoneTime(start)}${tail}`;
}

/** Protokollversionen, die der Server versteht. Die neueste steht vorn. */
export const PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];

export type JsonRpcRequest = { jsonrpc: '2.0'; id?: string | number | null; method: string; params?: Record<string, unknown> };
export type ToolResult = { content: { type: 'text'; text: string }[]; isError?: boolean; structuredContent?: Record<string, unknown> };
export type ToolHandler = (args: Record<string, unknown>) => Promise<ToolResult>;

// ---------------------------------------------------------------------------
// Bausteine der Eingabeschemas
// ---------------------------------------------------------------------------

const BILD_URL = {
  type: 'string',
  description: 'Bild als https-Adresse, die ohne Anmeldung lädt. JPEG oder PNG, höchstens 10 MB. Nicht zusammen mit bild_base64.',
};
const BILD_BASE64 = {
  type: 'string',
  description:
    'Bild als Base64, auch als data:-URL. JPEG oder PNG, höchstens 10 MB. Nur für kleine Bilder: lange Zeichenketten ' +
    'verschreiben sich beim Abschreiben, dann lieber bild_aus_post. Nicht zusammen mit bild_url.',
};
const BILD_AUS_POST = {
  type: 'string',
  description:
    'Zuverlässigster Weg: ID eines eigenen Posts mit Foto (auch eines Entwurfs, siehe list_posts, Feld bilder). Das Foto wird ' +
    'kopiert, der Post bleibt unverändert. Die Person lädt das Foto dafür in der App hoch und speichert den Post als Entwurf. ' +
    'Nicht zusammen mit bild_url oder bild_base64.',
};
const BILD_NR = { type: 'integer', minimum: 1, description: 'Welches Bild des Posts aus bild_aus_post, ab 1. Standard 1.' };
const BILD = (description: string) => ({
  type: 'object',
  description,
  properties: { bild_aus_post: BILD_AUS_POST, bild_nr: BILD_NR, bild_url: BILD_URL, bild_base64: BILD_BASE64 },
  additionalProperties: false,
});

const PUBLIKUM = {
  publikum: {
    type: 'string',
    enum: [...AUDIENCES],
    description:
      'Wohin: ueberall (Standard, alle), kiez (nur im Umkreis von 5 km), privat (nur Du), gruppe (gruppe_id), ' +
      'schaufenster (schaufenster_id). IDs aus list_audiences.',
  },
  gruppe_id: { type: 'string', description: 'ID der Gruppe, nur mit publikum "gruppe".' },
  schaufenster_id: { type: 'string', description: 'ID des Schaufensters, nur mit publikum "schaufenster".' },
  auch_in_gruppe: { type: 'boolean', description: 'Schaufenster-Post auch im Feed der Gruppe des Schaufensters zeigen.' },
  sehr_privat: { type: 'boolean', description: '„Sehr privat“: kein Teilen, kein Weiterposten, Fotos nur im privaten Speicher.' },
};

const SCHRIFT = {
  schrift: { type: 'string', enum: [...SHEET_FONTS], description: 'Schrift des Blatts. Standard inter.' },
  groesse: { type: 'number', minimum: 0.9, maximum: 1.3, description: 'Schriftgröße, 0.9 bis 1.3. Standard 1.' },
  ausrichtung: { type: 'string', enum: ['links', 'mittig'], description: 'Standard links.' },
};

const STICKER = {
  type: 'array',
  maxItems: STICKERS_MAX,
  description: `Eigene Sticker (list_stickers), höchstens ${STICKERS_MAX}.`,
  items: {
    type: 'object',
    properties: {
      sticker: { type: 'string', description: 'ID oder Pfad aus list_stickers.' },
      x: { type: 'number', minimum: 0, maximum: 1, description: 'Mitte waagrecht als Anteil der Fläche. Standard 0.5.' },
      y: { type: 'number', minimum: 0, maximum: 1, description: 'Mitte senkrecht als Anteil der Fläche. Standard 0.5.' },
      groesse: { type: 'number', minimum: 0.1, maximum: 0.6, description: 'Seitenlänge als Anteil der kürzeren Seite. Standard 0.3.' },
      drehung: { type: 'number', minimum: -180, maximum: 180, description: 'Drehung in Grad. Standard 0.' },
    },
    required: ['sticker'],
    additionalProperties: false,
  },
};

const WEITERPOSTEN = {
  weiterposten: {
    type: 'array',
    items: { type: 'string', enum: [...PLATFORMS] },
    description: 'Plattformen zum Weiterposten, nur verbundene (list_platforms). Nicht bei Entwürfen, Privat, Gruppen und „sehr privat“.',
  },
  weiterposten_rahmen: { type: 'boolean', description: 'Beim Weiterposten mit Rahmen. Ohne Angabe wie in der App.' },
  weiterposten_logo: { type: 'boolean', description: 'Beim Weiterposten mit KiezCoins-Logo. Ohne Angabe wie in der App.' },
};

const ORT = { type: 'string', description: 'Ort, höchstens 120 Zeichen. Ohne Angabe der Kiez der Person (im Schaufenster dessen Adresse).' };
const ENTWURF = { type: 'boolean', description: 'true: nur als Entwurf speichern (publish_draft veröffentlicht). Nicht in Gruppen und Schaufenstern.' };
const UM = {
  type: 'string',
  description:
    'Geplant veröffentlichen statt sofort: Tag und Uhrzeit in deutscher Zeit („24.12. 18:00“, „morgen 9:00“) oder ISO 8601 ' +
    'mit Zeitzone. 2 Minuten bis 60 Tage voraus. Bis dahin ist es ein Entwurf; weiterposten geht zum selben Zeitpunkt mit.',
};
const POST_ID = { type: 'string', description: 'ID des Posts (UUID) oder Link app.kiezcoins.de/challenge/<id>.' };

const BLAETTER = (max: number) => ({
  type: 'array',
  items: { type: 'string' },
  maxItems: max,
  description:
    `Text auf mehreren Blättern, höchstens ${max}, je höchstens 2000 Zeichen.` +
    (max > 10 ? ' Mehr als 10 Blätter werden mehrere Posts („Teil 1 von 3“).' : ''),
});

const TODO_ID = { type: 'string', description: 'ID der Aufgabe oder des Termins aus list_todos.' };
const STACK_ID = { type: 'string', description: 'ID des Stapels aus list_todos.' };
const STACK_NAME = { type: 'string', description: `Name des Stapels, höchstens ${STACK_NAME_MAX} Zeichen.` };
const EVENT_ID = { type: 'string', description: 'ID des Termins aus list_events.' };
const DATUM = { type: 'string', description: 'Tag: 24.12., 24.12.2026, 2026-12-24, heute, morgen oder übermorgen. Nicht in der Vergangenheit.' };
const WOCHENTAG = { type: 'integer', minimum: 1, maximum: 7, description: '1 = Montag … 7 = Sonntag.' };

/** Felder von create_todo und edit_todo, wie das Formular „Neue Erinnerung“ */
const TODO_FIELDS = {
  was: { type: 'string', description: `Was ansteht, ergänzt „Ich will …“, z. B. „joggen gehen“. Höchstens ${TODO_WANT_MAX} Zeichen.` },
  beschreibung: { type: 'string', description: `Optional, höchstens ${TODO_TEXT_MAX} Zeichen.` },
  art: { type: 'string', enum: [...TODO_KINDS] },
  datum: { ...DATUM, description: `Nur einmal. ${DATUM.description}` },
  um: { type: 'string', description: 'Uhrzeit wie 9:00. Nur einmal und feste_tage. Mit um ohne bis ist es ein Termin.' },
  bis: { type: 'string', description: 'Uhrzeit wie 18:00: Frist, mit um ein Zeitraum. 23:59 = bis Tagesende. Nur einmal und feste_tage.' },
  pflicht: { type: 'boolean', description: 'Nur einmal: Pflicht (Standard) oder optional.' },
  mal: { type: 'integer', minimum: 1, maximum: 7, description: 'Nur pro_woche: wie oft. Standard 1.' },
  lieblingstag: { ...WOCHENTAG, description: `Nur pro_woche, optional: am liebsten an diesem Tag. ${WOCHENTAG.description}` },
  tage: { type: 'array', items: WOCHENTAG, minItems: 1, maxItems: 7, description: 'Nur feste_tage: Wochentage, 1 = Montag … 7 = Sonntag.' },
  ort: { type: 'string', description: `Optional, höchstens ${TODO_PLACE_MAX} Zeichen.` },
  telefon: { type: 'string', description: `Optional, höchstens ${TODO_PHONE_MAX} Zeichen.` },
  link: { type: 'string', description: 'Optional: Webseite, Mail- oder Telefonadresse.' },
  stapel_id: { type: 'string', description: 'Nur einmal und ohne_datum: auf diesen Stapel (list_todos).' },
  neuer_stapel: { type: 'string', description: `Nur einmal und ohne_datum: neuen Stapel mit diesem Namen anlegen und sie darauflegen (höchstens ${STACK_NAME_MAX} Zeichen).` },
};

/** Felder von create_event und edit_event, wie das Formular „Termin erstellen“ */
const EVENT_FIELDS = {
  titel: { type: 'string', description: `Höchstens ${EVENT_TITLE_MAX} Zeichen.` },
  datum: DATUM,
  beginn: { type: 'string', description: 'Uhrzeit wie 19:00.' },
  ende: { type: 'string', description: 'Optional, Uhrzeit wie 22:00. Vor dem Beginn: Der Termin geht über Mitternacht.' },
  ort: { type: 'string', description: `Optional, höchstens ${EVENT_PLACE_MAX} Zeichen.` },
  text: { type: 'string', description: `Optional, höchstens ${EVENT_TEXT_MAX} Zeichen.` },
  bild_aus_post: BILD_AUS_POST,
  bild_nr: BILD_NR,
  bild_url: BILD_URL,
  bild_base64: BILD_BASE64,
};

const READ = { readOnlyHint: true, openWorldHint: false };
const WRITE = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true };

export const TOOLS = [
  {
    name: 'list_platforms',
    title: 'Verbundene Plattformen',
    description:
      'Listet die Plattformen, die die Person in KiezCoins unter Funktionen › Weiterposten verbunden hat. ' +
      'Nur diese gehen im Feld weiterposten.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: READ,
  },
  {
    name: 'list_audiences',
    title: 'Gruppen und Schaufenster',
    description:
      'Listet die Gruppen der Person und die Schaufenster, in denen sie posten darf, mit ID. Die IDs braucht das Feld ' +
      'publikum ("gruppe" mit gruppe_id, "schaufenster" mit schaufenster_id). Nennt auch, welche Funktionen an sind.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: READ,
  },
  {
    name: 'list_stickers',
    title: 'Eigene Sticker',
    description:
      'Listet die eigenen Sticker der Person nach Kollektion, mit ID und einem Link zum Ansehen (1 Stunde gültig). ' +
      'Sticker kommen auf Bild-Posts und auf Rätsel.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: READ,
  },
  {
    name: 'create_post',
    title: 'Post anlegen',
    description:
      'Legt in KiezCoins einen Post der angemeldeten Person an, sofort oder als Entwurf, und postet ihn auf Wunsch weiter. ' +
      'Ohne Bild ein Text-Post (text oder blaetter, mit gestaltung), mit Bild ein Bild-Post (text steht darunter, dazu ' +
      'weitere_bilder, text_auf_bild, sticker). Frag vor dem Aufruf, wohin der Post geht, ob er sofort erscheinen soll ' +
      'und wohin er weitergeht, und zeig Text und Bild vorher.',
    inputSchema: {
      type: 'object',
      properties: {
        ...PUBLIKUM,
        text: {
          type: 'string',
          description: 'Ohne Bild: Text auf einem Blatt, höchstens 2000 Zeichen. Mit Bild: Text unter dem Bild, höchstens 500 Zeichen.',
        },
        blaetter: BLAETTER(MAX_SHEETS),
        gestaltung: { type: 'object', description: 'Nur Text-Posts: Schrift der Blätter.', properties: SCHRIFT, additionalProperties: false },
        bild_aus_post: BILD_AUS_POST,
        bild_nr: BILD_NR,
        bild_url: BILD_URL,
        bild_base64: BILD_BASE64,
        weitere_bilder: { type: 'array', maxItems: 2, items: BILD('Weiteres Bild.'), description: 'Bis zu 2 weitere Bilder, nicht im Schaufenster.' },
        text_auf_bild: {
          type: 'object',
          description: 'Text auf dem Foto, höchstens 80 Zeichen. Nur Überall, Kiez, Privat.',
          properties: {
            text: { type: 'string' },
            x: { type: 'number', minimum: 0, maximum: 1, description: 'Mitte waagrecht, Standard 0.5.' },
            y: { type: 'number', minimum: 0, maximum: 1, description: 'Mitte senkrecht, Standard 0.5.' },
          },
          required: ['text'],
          additionalProperties: false,
        },
        sticker: { ...STICKER, description: `${STICKER.description} Auf dem Foto, nur Überall, Kiez, Privat.` },
        titel: { type: 'string', description: 'Optionaler Titel, höchstens 60 Zeichen.' },
        beschreibung: {
          type: 'string',
          description: 'Nur Text-Posts: optionaler Begleittext unter den Blättern, höchstens 500 Zeichen.',
        },
        ort: ORT,
        entwurf: ENTWURF,
        um: { ...UM, description: `${UM.description} Nicht in Gruppen und Schaufenstern.` },
        ...WEITERPOSTEN,
      },
      additionalProperties: false,
    },
    annotations: WRITE,
  },
  {
    name: 'create_riddle',
    title: 'Rätsel anlegen',
    description:
      'Legt ein Rätsel an. Alle sehen die Frage (als gestaltetes Blatt oder mit Bild); wer die Lösung als Kommentar ' +
      'schreibt, bekommt die Belohnung: ein Bild mit Text darunter, oder ohne Bild Text auf Blättern. Die Belohnung sehen ' +
      'nur Lösende und die Person selbst. Nicht in Privat, kein Weiterposten. Frag vorher, wohin und ob sofort, und zeig ' +
      'Frage, Lösung und Belohnung.',
    inputSchema: {
      type: 'object',
      properties: {
        ...PUBLIKUM,
        publikum: { ...PUBLIKUM.publikum, enum: ['ueberall', 'kiez', 'gruppe', 'schaufenster'] },
        frage: { type: 'string', description: `Frage, für alle sichtbar, höchstens ${RIDDLE_QUESTION_MAX} Zeichen.` },
        frage_bild: BILD('Bild an der Frage, für alle sichtbar; die Frage steht darunter.'),
        frage_gestaltung: {
          type: 'object',
          description: 'Schrift des Frage-Blatts (nicht mit frage_bild) und Sticker auf Blatt oder Bild.',
          properties: { ...SCHRIFT, sticker: STICKER },
          additionalProperties: false,
        },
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
        bild_aus_post: { ...BILD_AUS_POST, description: `Bild der Belohnung. ${BILD_AUS_POST.description}` },
        bild_nr: BILD_NR,
        bild_url: { ...BILD_URL, description: `Bild der Belohnung. ${BILD_URL.description}` },
        bild_base64: { ...BILD_BASE64, description: `Bild der Belohnung. ${BILD_BASE64.description}` },
        belohnung_text: {
          type: 'string',
          description: `Mit Bild: Text darunter, höchstens ${RIDDLE_REWARD_MAX} Zeichen. Ohne Bild: Text auf einem Blatt.`,
        },
        belohnung_blaetter: BLAETTER(10),
        belohnung_gestaltung: {
          type: 'object',
          description: 'Schrift der Belohnungsblätter (nicht mit Bild) und Sticker auf Bild oder erstem Blatt.',
          properties: { ...SCHRIFT, sticker: STICKER },
          additionalProperties: false,
        },
        ort: ORT,
        entwurf: { ...ENTWURF, description: 'true: nur als Entwurf speichern. Nur Überall und Kiez.' },
      },
      required: ['frage', 'loesung'],
      additionalProperties: false,
    },
    annotations: { ...WRITE, openWorldHint: false },
  },
  {
    name: 'create_challenge',
    title: 'Challenge anlegen',
    description:
      'Legt eine Challenge an, ohne Coins (Coins nur in der App). art "we": We-Challenge, andere nehmen sie an; im Kiez ' +
      'mit Bild, in Gruppen mit Edensteinen. art "me": Me-Challenge, erscheint mit Titel, Vorher-Text und Vorher-Bild, ' +
      'das Nachher fügt die Person in der App hinzu. Frag vorher, wohin und ob sofort, und zeig alles.',
    inputSchema: {
      type: 'object',
      properties: {
        art: { type: 'string', enum: ['we', 'me'] },
        ...PUBLIKUM,
        publikum: { ...PUBLIKUM.publikum, description: 'we: ueberall, kiez, gruppe. me: ueberall, kiez, privat, gruppe.' },
        titel: { type: 'string', description: 'Titel, Pflicht, höchstens 60 Zeichen.' },
        text: { type: 'string', description: 'we: Beschreibung, höchstens 500 Zeichen. me: Text zum Vorher, höchstens 240.' },
        bild_aus_post: BILD_AUS_POST,
        bild_nr: BILD_NR,
        bild_url: BILD_URL,
        bild_base64: BILD_BASE64,
        edensteine: { type: 'integer', minimum: 1, maximum: 10, description: 'Nur we. In Gruppen Pflicht, im Kiez freiwillig.' },
        personen: { type: 'integer', minimum: 1, maximum: PEOPLE_MAX, description: 'Nur we: wie viele mitmachen können. Standard 1.' },
        beitreten: { type: 'string', enum: ['offen', 'anfrage'], description: 'Nur we: offen oder auf Anfrage. Standard offen.' },
        frist_tage: { type: 'integer', enum: [...CHALLENGE_DAYS], description: 'Nur we: Zeitraum in Tagen. Standard 7.' },
        ort: ORT,
        entwurf: { ...ENTWURF, description: 'Nur we, nicht in Gruppen.' },
        ...WEITERPOSTEN,
      },
      required: ['art', 'titel'],
      additionalProperties: false,
    },
    annotations: WRITE,
  },
  {
    name: 'list_posts',
    title: 'Eigene Posts',
    description:
      'Listet die neuesten eigenen Posts mit ID, Art, Publikum, Status, Anfang des Textes und wohin sie weitergepostet ' +
      'sind. Bei Rätseln dazu, wie viele gelöst haben und wie viele falsche Versuche es gab.',
    inputSchema: {
      type: 'object',
      properties: { anzahl: { type: 'integer', minimum: 1, maximum: LIST_MAX, description: `Wie viele Posts, höchstens ${LIST_MAX}. Standard 10.` } },
      additionalProperties: false,
    },
    annotations: READ,
  },
  {
    name: 'publish_draft',
    title: 'Entwurf veröffentlichen',
    description:
      'Veröffentlicht einen eigenen Entwurf und postet ihn auf Wunsch weiter, sofort oder mit um zu einem Zeitpunkt. ' +
      'Planung zurücknehmen: unschedule_draft. Frag vorher nach.',
    inputSchema: {
      type: 'object',
      properties: {
        post_id: POST_ID,
        um: UM,
        frist_tage: { type: 'integer', enum: [...CHALLENGE_DAYS], description: 'Nur We-Challenges, nur sofort: Zeitraum. Standard 7.' },
        ...WEITERPOSTEN,
      },
      required: ['post_id'],
      additionalProperties: false,
    },
    annotations: WRITE,
  },
  {
    name: 'unschedule_draft',
    title: 'Planung zurücknehmen',
    description: 'Nimmt den geplanten Zeitpunkt eines eigenen Entwurfs zurück. Der Entwurf bleibt.',
    inputSchema: { type: 'object', properties: { post_id: POST_ID }, required: ['post_id'], additionalProperties: false },
    annotations: WRITE,
  },
  {
    name: 'edit_post',
    title: 'Post bearbeiten',
    description:
      'Ändert einen eigenen veröffentlichten Post wie der Stift in der App: Titel, Text, Blätter und Schrift, Ort, und bei ' +
      'Posts ohne Bild das Publikum zwischen Überall, Kiez und Privat. Was fehlt, bleibt. Nicht bei Rätseln, ' +
      'Me-Challenges, Posts mit Coins und angenommenen Challenges. Zeig die Änderung vorher.',
    inputSchema: {
      type: 'object',
      properties: {
        post_id: POST_ID,
        titel: { type: 'string', description: 'Neuer Titel, höchstens 60 Zeichen. Leer entfernt ihn.' },
        beschreibung: {
          type: 'string',
          description: 'Bild-Post: Text unter dem Bild. Text-Post: Begleittext. We-Challenge: Beschreibung. Höchstens 500 Zeichen.',
        },
        text: { type: 'string', description: 'Nur Text-Posts: neuer Text auf einem Blatt, höchstens 2000 Zeichen.' },
        blaetter: BLAETTER(10),
        gestaltung: { type: 'object', description: 'Nur mit text oder blaetter: Schrift der Blätter.', properties: SCHRIFT, additionalProperties: false },
        ort: { type: 'string', description: 'Neuer Ort, höchstens 120 Zeichen.' },
        publikum: { type: 'string', enum: ['ueberall', 'kiez', 'privat'], description: 'Nur Posts ohne Bild, Gruppe und Schaufenster.' },
      },
      required: ['post_id'],
      additionalProperties: false,
    },
    annotations: { ...WRITE, idempotentHint: true },
  },
  {
    name: 'add_after',
    title: 'Nachher hinzufügen',
    description:
      'Fügt einer eigenen Me-Challenge das Nachher hinzu (Bild und/oder Text) und postet es, wie „Posten“ in der App. ' +
      'Danach ist die Me-Challenge fertig. Zeig Bild und Text vorher.',
    inputSchema: {
      type: 'object',
      properties: {
        post_id: POST_ID,
        bild_aus_post: BILD_AUS_POST,
        bild_nr: BILD_NR,
        bild_url: BILD_URL,
        bild_base64: BILD_BASE64,
        text: { type: 'string', description: `Text zum Nachher, höchstens ${ME_TEXT_MAX} Zeichen.` },
      },
      required: ['post_id'],
      additionalProperties: false,
    },
    annotations: WRITE,
  },
  {
    name: 'crosspost_post',
    title: 'Post weiterposten',
    description:
      'Postet einen veröffentlichten eigenen Post auf verbundene Plattformen weiter (list_platforms). Jede Plattform ' +
      'höchstens einmal pro Post. Frag vorher, wohin: Er erscheint dort öffentlich.',
    inputSchema: {
      type: 'object',
      properties: {
        post_id: POST_ID,
        ...WEITERPOSTEN,
        weiterposten: { ...WEITERPOSTEN.weiterposten, minItems: 1, description: 'Plattformen, nur verbundene.' },
      },
      required: ['post_id', 'weiterposten'],
      additionalProperties: false,
    },
    annotations: { ...WRITE, idempotentHint: true },
  },
  {
    name: 'delete_crosspost',
    title: 'Weiterposten zurücknehmen',
    description: 'Löscht die Weiterposts eines eigenen Posts auf den Plattformen wieder. Der Post in KiezCoins bleibt. Frag vorher nach.',
    inputSchema: {
      type: 'object',
      properties: {
        post_id: POST_ID,
        plattformen: { type: 'array', items: { type: 'string', enum: [...PLATFORMS] }, description: 'Ohne Angabe alle.' },
      },
      required: ['post_id'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: true },
  },
  {
    name: 'delete_post',
    title: 'Post löschen',
    description:
      'Löscht einen eigenen Post wie in der App, auch seine Weiterposts. Gelöschte Posts stellt die Person in KiezCoins ' +
      'wieder her; Entwürfe sind danach weg. Frag vorher ausdrücklich nach.',
    inputSchema: { type: 'object', properties: { post_id: POST_ID }, required: ['post_id'], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: true },
  },  {
    name: 'list_todos',
    title: 'Aufgaben und Termine',
    description:
      'Listet die offenen Aufgaben und Termine der Person aus Routine (Erinnerungen, To-dos) mit ID, Art, Zeit, Stapel ' +
      'und ob sie heute erledigt sind, dazu ihre Stapel. Zeiten in Berliner Zeit. Nur die Person selbst sieht sie.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: READ,
  },
  {
    name: 'create_todo',
    title: 'Aufgabe oder Termin anlegen',
    description:
      'Legt in Routine eine Aufgabe oder einen Termin an, wie „Neue Erinnerung“ in der App. art "einmal": an einem Tag ' +
      '(mit um ohne bis ist es ein Termin; bis allein ist eine Frist, bis 23:59 = bis Tagesende). "ohne_datum": To-do ' +
      'ohne Tag, gern auf einem Stapel. "pro_woche": x-mal pro Woche. "feste_tage": an Wochentagen, mit um und/oder bis. ' +
      'Ohne art wird sie aus datum, tage oder mal erkannt, sonst ohne Datum. Zeiten in Berliner Zeit. Zeig sie vorher.',
    inputSchema: { type: 'object', properties: TODO_FIELDS, required: ['was'], additionalProperties: false },
    annotations: { ...WRITE, openWorldHint: false },
  },
  {
    name: 'edit_todo',
    title: 'Aufgabe oder Termin ändern',
    description:
      'Ändert eine offene Aufgabe oder einen Termin (list_todos), wie „Bearbeiten“ in der App. Was fehlt, bleibt. Wechselt ' +
      'art, gelten nur die Zeitangaben der neuen Art. Auf einen Stapel legen: stapel_id; herunternehmen: stapel_id "". ' +
      'Zeig die Änderung vorher.',
    inputSchema: {
      type: 'object',
      properties: { aufgabe_id: TODO_ID, ...TODO_FIELDS, stapel_id: { ...TODO_FIELDS.stapel_id, description: 'Stapel aus list_todos; "" nimmt sie vom Stapel.' } },
      required: ['aufgabe_id'],
      additionalProperties: false,
    },
    annotations: { ...WRITE, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'check_todo',
    title: 'Aufgabe abhaken',
    description:
      'Hakt eine Aufgabe oder einen Termin für heute ab, wie der Haken in der App; mit rueckgaengig: true nimmt es den Haken ' +
      'von heute zurück. Einmalige an einem späteren Tag lassen sich erst an ihrem Tag abhaken.',
    inputSchema: {
      type: 'object',
      properties: { aufgabe_id: TODO_ID, rueckgaengig: { type: 'boolean', description: 'Haken von heute zurücknehmen.' } },
      required: ['aufgabe_id'],
      additionalProperties: false,
    },
    annotations: { ...WRITE, openWorldHint: false },
  },
  {
    name: 'delete_todo',
    title: 'Aufgabe beenden oder löschen',
    description:
      'Nimmt eine Aufgabe oder einen Termin aus der Liste, wie die Knöpfe an der Karte. wie "loeschen" (Standard): zählt ' +
      'nicht, Erledigtes bleibt im Kalender. "abbrechen" bzw. bei Terminen "absagen": zählt als abgebrochen bzw. abgesagt. ' +
      '"aufgeben": zählt als aufgegeben. Diese drei lassen sich in der App aus dem Papierkorb zurückholen. "endgueltig": ' +
      'verschwindet ganz, auch aus Kalender und Statistik, nicht rückgängig. Frag vorher ausdrücklich nach.',
    inputSchema: {
      type: 'object',
      properties: { aufgabe_id: TODO_ID, wie: { type: 'string', enum: Object.keys(TODO_ENDS), description: 'Standard loeschen.' } },
      required: ['aufgabe_id'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'create_stack',
    title: 'Stapel anlegen',
    description: 'Legt einen Stapel für einmalige Aufgaben an, z. B. „Umzug“. Aufgaben kommen mit stapel_id in create_todo oder edit_todo darauf.',
    inputSchema: { type: 'object', properties: { name: STACK_NAME }, required: ['name'], additionalProperties: false },
    annotations: { ...WRITE, openWorldHint: false },
  },
  {
    name: 'rename_stack',
    title: 'Stapel umbenennen',
    description: 'Gibt einem eigenen Stapel einen neuen Namen.',
    inputSchema: { type: 'object', properties: { stapel_id: STACK_ID, name: STACK_NAME }, required: ['stapel_id', 'name'], additionalProperties: false },
    annotations: { ...WRITE, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'delete_stack',
    title: 'Stapel löschen',
    description: 'Löscht einen Stapel. Seine Aufgaben bleiben als einzelne Karten. Frag vorher nach.',
    inputSchema: { type: 'object', properties: { stapel_id: STACK_ID }, required: ['stapel_id'], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'list_events',
    title: 'Termine im Schaufenster',
    description:
      `Listet die Termine der Schaufenster, in denen die Person posten darf (oder eines Schaufensters), ab heute, höchstens ${EVENTS_MAX}. ` +
      'Mit ID, Zeit in Berliner Zeit, Ort und ob abgesagt.',
    inputSchema: {
      type: 'object',
      properties: {
        schaufenster_id: { type: 'string', description: 'Nur dieses Schaufenster (list_audiences). Ohne Angabe alle.' },
        vergangene: { type: 'boolean', description: 'Auch vergangene Termine, neueste zuerst.' },
      },
      additionalProperties: false,
    },
    annotations: READ,
  },
  {
    name: 'create_event',
    title: 'Termin im Schaufenster anlegen',
    description:
      'Legt im Schaufenster einen Termin an, wie „Termin erstellen“ in der App, und postet ihn auf Wunsch weiter (aus ' +
      'exklusiven Schaufenstern nur nach Telegram). Alle, die das Schaufenster sehen, sehen ihn. Zeiten in Berliner Zeit. ' +
      'Frag vorher, in welches Schaufenster und wohin weiter, und zeig alles.',
    inputSchema: {
      type: 'object',
      properties: {
        schaufenster_id: { type: 'string', description: 'Schaufenster aus list_audiences.' },
        ...EVENT_FIELDS,
        ...WEITERPOSTEN,
      },
      required: ['schaufenster_id', 'titel', 'datum', 'beginn'],
      additionalProperties: false,
    },
    annotations: WRITE,
  },
  {
    name: 'edit_event',
    title: 'Termin im Schaufenster ändern',
    description:
      'Ändert einen Termin im Schaufenster (list_events). Was fehlt, bleibt; ende "" entfernt das Ende, ein neues Bild ' +
      'ersetzt das alte. Wer ihn gespeichert hat, sieht die Änderung. Zeig sie vorher.',
    inputSchema: {
      type: 'object',
      properties: { termin_id: EVENT_ID, ...EVENT_FIELDS },
      required: ['termin_id'],
      additionalProperties: false,
    },
    annotations: { ...WRITE, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'cancel_event',
    title: 'Termin absagen',
    description: 'Sagt einen Termin im Schaufenster ab. Er bleibt sichtbar, als abgesagt markiert. Frag vorher nach.',
    inputSchema: { type: 'object', properties: { termin_id: EVENT_ID }, required: ['termin_id'], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'delete_event',
    title: 'Termin löschen',
    description:
      'Löscht einen Termin im Schaufenster ganz; auch gespeicherte Kopien in Routine verschwinden. Nicht rückgängig. ' +
      'Frag vorher ausdrücklich nach.',
    inputSchema: { type: 'object', properties: { termin_id: EVENT_ID }, required: ['termin_id'], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  },
];

export const INSTRUCTIONS =
  'KiezCoins ist eine Nachbarschafts-App. Dieser Server legt im Namen der angemeldeten Person Posts, Rätsel und ' +
  'Challenges an (ohne Coins), bearbeitet sie, veröffentlicht Entwürfe, postet weiter und löscht. Er führt auch ihre ' +
  'Aufgaben und Termine in Routine samt Stapeln und die Termine ihrer Schaufenster. Frag vor jedem Anlegen, wohin es geht ' +
  'und ob es sofort erscheinen soll, und zeig Text und Bild vorher. Frag vor dem Weiterposten, wohin, und vor jedem ' +
  'Löschen ausdrücklich. Bilder am besten mit bild_aus_post: Die Person lädt das Foto in der App als Entwurf hoch, ' +
  'Du verweist auf diesen Post. Base64 nur für kleine Bilder.';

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

/**
 * Höchstens so viele Nachrichten in einer JSON-RPC-Liste (Prüfung der Schnittstelle, 22.12.2026). Seit Protokoll
 * 2025-06-18 schicken Clients keine Listen mehr; ältere schicken wenige. Ohne Grenze startete eine einzige Anfrage
 * beliebig viele Posts, Bild-Downloads und Ortssuchen auf einmal.
 */
export const BATCH_MAX = 10;

/**
 * Beantwortet eine JSON-RPC-Liste der Reihe nach, nicht gleichzeitig, damit Bilder und Ortssuchen nicht parallel laufen.
 * Leer oder zu lang: ein einzelner Fehler (JSON-RPC 2.0, Abschnitt 6).
 */
export async function handleBatch(msgs: unknown[], tools: Record<string, ToolHandler>): Promise<unknown | unknown[]> {
  if (!msgs.length) return rpcError(null, -32600, 'Invalid Request');
  if (msgs.length > BATCH_MAX) return rpcError(null, -32600, `Invalid Request: at most ${BATCH_MAX} messages per batch`);
  const answers: unknown[] = [];
  for (const m of msgs) {
    const a = await handleRpc(m, tools);
    if (a !== null) answers.push(a);
  }
  return answers;
}
