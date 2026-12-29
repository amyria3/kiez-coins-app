import { localRest, matches, type LocalDb, type Row } from '../localRest';

/**
 * Speichern ohne Netz (Maria, 29.12.2026: „wann immer keine Verbindung und daher Datenbank nicht bespielbar,
 * speichern“). Sitzt als `fetch` im Supabase-Client (supabase.ts), darum brauchen die Datenfunktionen keine eigene
 * Logik dafür. Ohne React Native, darum in tests/offline.test.ts geprüft; Speicher und Netz kommen von außen (index.ts).
 *
 * - Lesen: Jede Antwort auf eine Tabelle aus `TABLES` landet im Spiegel dieser Person auf dem Gerät. Ist der Server
 *   nicht zu erreichen, beantwortet localRest.ts dieselbe Anfrage aus dem Spiegel: Man sieht den letzten Stand.
 * - Schreiben: Kommt die Eingabe nicht an (kein Netz, Server antwortet nicht oder mit 5xx), steht sie in der
 *   Warteschlange und sofort im Spiegel, die App meldet Erfolg. Nachgesendet wird der Reihe nach, sobald der Server
 *   wieder antwortet. Neue Zeilen bekommen ihre id schon hier, darum entsteht beim Nachsenden nichts doppelt
 *   (eine schon angekommene Zeile meldet der Server als 23505, das zählt als angekommen).
 * - Lehnt der Server eine nachgesendete Eingabe ab, erfährt die Person es (`rejected`). Wurde dieselbe Zeile
 *   inzwischen anderswo geändert, wird nichts überschrieben, die Person wählt (`conflict`).
 * - Nur Tabellen aus `TABLES`; alles andere (Funktionen der Datenbank, Coins, Gruppen) wartet wie bisher auf Netz.
 */

export type TableConf = {
  /** Schlüssel, an dem der Spiegel eine Zeile wiedererkennt */
  key: string[];
  /** Eingaben ohne Netz annehmen; sonst nur den letzten Stand zeigen */
  write: boolean;
  /** Spalten mit Zeitpunkt „jetzt“ als Standard in der Datenbank */
  now?: string[];
  /** Spalten, die die Datenbank mit der eigenen id füllt (Standard `user_id`) */
  me?: string[];
  /**
   * Nur neue Zeilen ohne Netz annehmen, Lesen geht wie bisher ans Netz (Feed: Den letzten Stand hält KiezCoins schon
   * selbst, src/data/startCache.ts). Eine neue Zeile kommt vorn in passende gespeicherte Antworten.
   */
  answers?: boolean;
  /** Nur solche neuen Zeilen ohne Netz annehmen; die übrigen warten wie bisher auf Netz */
  queueIf?: (row: Row) => boolean;
  /**
   * Nebenbei-Schreiben, das nicht warten soll, weil die App es beim nächsten Mal ohnehin wieder schickt (gelesen
   * markieren, Zeitzone). Es zählte sonst als wartende Änderung, die die Person nie gemacht hat (Probe 29.12.2026).
   */
  quiet?: (method: string, body: Row | null) => boolean;
  /** Löschen ohne Netz annehmen (Tabellen mit `answers`, z. B. ein Herz zurücknehmen) */
  deletes?: boolean;
  /** So sieht eine ohne Netz angelegte Zeile aus, bis der Server sie hat (Tabellen mit `answers`) */
  local?: (row: Row, user: string, at: string) => Row;
};

const ID = ['id'];
/**
 * Eigene, private Tabellen von Routine und Kalender (29.12.2026). Posts, Nachrichten und Weiteres kommen dazu, wenn
 * ihr Lesen ohne eingebettete Tabellen auskommt oder hier eigens behandelt wird.
 */
export const TABLES: Record<string, TableConf> = {
  reminders: { key: ID, write: true, now: ['created_at'] },
  reminder_done: { key: ID, write: true, now: ['done_at'] },
  reminder_skipped: { key: ID, write: true, now: ['created_at'] },
  reminder_postponed: { key: ID, write: true, now: ['created_at'] },
  reminder_stacks: { key: ID, write: true, now: ['created_at'] },
  habit_breaks: { key: ID, write: true, now: ['created_at'] },
  routine_moods: { key: ['user_id', 'day'], write: true, now: ['created_at'] },
  routine_resets: { key: ID, write: true, now: ['created_at'] },
  routine_day: { key: ['user_id'], write: true, now: ['updated_at'] },
  entry_notes: { key: ID, write: true, now: ['updated_at'] },
  travel_times: { key: ID, write: true, now: ['updated_at'] },
  travel_home: { key: ['user_id'], write: true, now: ['updated_at'] },
  routine_calendars: { key: ID, write: false },
  // Nachrichten (29.12.2026): schreiben ohne Netz; ob die Person sie bekommen darf, prüft der Server beim Nachsenden
  messages: { key: ID, write: true, now: ['created_at'], me: ['sender_id'], quiet: (m, b) => m === 'PATCH' && onlyKeys(b, ['read_at']) },
  friendships: { key: ['requester_id', 'addressee_id'], write: false },
  profiles: { key: ID, write: false },
  // Gemeinsame Kalender: Lesen mit eingebetteten Tabellen, darum über den Antwortspeicher (`urls`); Schreiben per RPC
  group_entries: { key: ID, write: false },
  groups: { key: ID, write: false },
  group_calendar_prefs: { key: ['group_id'], write: false },
  event_saves: { key: ['user_id', 'event_id'], write: false },
  // Neue Posts ohne Netz (29.12.2026), nur ohne Coins, Edensteine und Rätsel (die prüft der Server beim Anlegen), nicht
  // als Entwurf und nicht im Schaufenster.
  challenges: {
    key: ID,
    write: true,
    answers: true,
    queueIf: (r) =>
      !r.bounty_amount && !r.edensteine && !r.showcase_id && (r.status === undefined || r.status === 'open') && !Object.keys(r).some((k) => k.startsWith('riddle_')),
    local: (r, user, at) => ({
      author_id: user,
      type: 'individual',
      status: 'open',
      visibility: 'public',
      created_at: at,
      comments: [],
      showcase: null,
      ...r,
    }),
  },
  // Herzen und Kommentare (29.12.2026). „Gelöst!“ unter einem Rätsel prüft der Server, das wartet auf Netz.
  likes: { key: ['challenge_id', 'user_id'], write: true, answers: true, deletes: true },
  comment_likes: { key: ['comment_id', 'user_id'], write: true, answers: true, deletes: true },
  comments: { key: ID, write: true, answers: true, queueIf: (r) => !r.riddle_solved },
  // Übrige eigene Eingaben (29.12.2026): Einstellungen, Nachricht an den Support, Meldung einer Person
  profile_settings: { key: ['user_id'], write: true, quiet: (m, b) => m === 'PATCH' && onlyKeys(b, ['time_zone']) },
  support_requests: { key: ID, write: true, answers: true },
  user_reports: { key: ID, write: true, answers: true },
};

/**
 * Funktionen der Datenbank, die ohne Netz warten dürfen: Sie setzen nur einen Zustand, zweimal gesendet ist wie einmal.
 * `apply` zeigt die Wirkung gleich in den gespeicherten Antworten. Anlegen eines gemeinsamen Eintrags (`save_group_entry`
 * ohne `p_id`) gehört nicht dazu: Ohne feste id könnte er beim Nachsenden doppelt entstehen.
 */
export type RpcConf = {
  queue: (args: Row) => boolean;
  apply?: (rows: Row[], args: Row, user: string) => Row[];
  table?: string;
  result?: (args: Row) => unknown;
  /**
   * Anlegen ohne feste id: Die Zeile bekommt hier eine vorläufige id (`temp`), später Wartendes verweist auf sie und
   * wird nach dem Anlegen auf die echte id umgeschrieben. Kam ein früherer Versuch womöglich doch an (Zeitüberschreitung),
   * sucht `match` vor dem Senden nach der Zeile, damit sie nicht doppelt entsteht.
   */
  create?: { row: (args: Row, user: string, id: string, at: string) => Row; match: (args: Row, user: string) => Record<string, string> };
};
export const RPCS: Record<string, RpcConf> = {
  answer_group_entry: {
    queue: () => true,
    table: 'group_entries',
    apply: (rows, a, user) =>
      rows.map((r) =>
        r.id !== a.p_id
          ? r
          : {
              ...r,
              group_entry_people: [
                ...((r.group_entry_people as Row[] | undefined) ?? []).filter((p) => p.user_id !== user),
                { user_id: user, answer: a.p_answer, profiles: ((r.group_entry_people as Row[] | undefined) ?? []).find((p) => p.user_id === user)?.profiles ?? null },
              ],
            },
      ),
  },
  set_group_entry_done: {
    queue: () => true,
    table: 'group_entries',
    apply: (rows, a) =>
      rows.map((r) => {
        if (r.id !== a.p_id) return r;
        const done = ((r.group_entry_done as Row[] | undefined) ?? []).filter((d) => d.day !== a.p_day);
        return { ...r, group_entry_done: a.p_done ? [...done, { day: a.p_day, profiles: null }] : done };
      }),
  },
  delete_group_entry: { queue: () => true, table: 'group_entries', apply: (rows, a) => rows.filter((r) => r.id !== a.p_id) },
  save_group_entry: {
    queue: (a) => !!a.p_id,
    create: {
      row: (a, user, id, at) => ({
        ...(a.p_entry as Row),
        id,
        group_id: a.p_group,
        created_by: user,
        created_at: at,
        groups: null,
        creator: null,
        group_entry_people: ((a.p_people as string[] | null) ?? []).map((u) => ({ user_id: u, answer: null, profiles: null })),
        group_entry_done: [],
      }),
      match: (a, user) => ({ group_id: String(a.p_group), created_by: user, want: String((a.p_entry as Row)?.want ?? '').trim() }),
    },
    table: 'group_entries',
    result: (a) => a.p_id,
    apply: (rows, a) => rows.map((r) => (r.id === a.p_id ? { ...r, ...(a.p_entry as Row) } : r)),
  },
};
/** Lesende Funktionen der Datenbank: letzte Antwort je Aufruf bleibt ohne Netz stehen */
export const CACHED_RPCS = new Set(['calendar_busy']);

/** Lesende Aufrufe von Edge Functions, deren letzte Antwort ohne Netz stehen bleibt (Termine aus Google und Co.) */
export const CACHED_FUNCTIONS: Record<string, (body: unknown) => boolean> = {
  kalender: (body) => (body as { action?: string } | null)?.action === 'events',
};

/**
 * Edge Functions, die ohne Netz warten dürfen, mit der Antwort, die die App bis dahin bekommt. Weiterposten eines
 * Posts läuft so erst nach dem Post selbst (gleiche Warteschlange, der Reihe nach).
 */
export const QUEUED_FUNCTIONS: Record<string, { queue: (body: unknown) => boolean; result: unknown }> = {
  weiterposten: { queue: (body) => (body as { action?: string } | null)?.action === 'post', result: { results: {} } },
};

/** Speicher für Fotos, die ohne Netz hochgeladen werden sollen (öffentlich und privat, photos.ts) */
export const UPLOAD_BUCKETS = new Set(['photos', 'photos-private']);

/** Nicht mehr Zeilen je Tabelle und Person im Spiegel, nicht mehr Eingaben in der Warteschlange */
export const MAX_ROWS = 4000;
export const MAX_QUEUE = 500;

export type Queued = {
  id: string;
  user: string;
  method: string;
  url: string;
  table: string;
  body?: string;
  headers: Record<string, string>;
  at: string;
  /** Bei Änderungen: Werte der geänderten Spalten vor der Änderung, je Zeile (Schlüssel als Text) */
  base?: Record<string, Row>;
  /** Vorläufige id einer ohne Netz angelegten Zeile (RpcConf.create) */
  temp?: string;
  /** Ein Versuch lief in die Zeitüberschreitung oder brach ab: vielleicht ist es schon angekommen */
  tried?: boolean;
  /** Hochladen: Name der Datei im Dateispeicher (Deps.files) statt `body` */
  file?: string;
};

export type OfflineEvent =
  | { type: 'queued'; user: string; pending: number }
  /** Die Zahl der wartenden Eingaben hat sich geändert (auch nach Senden, Ablehnen, Abmelden) */
  | { type: 'pending'; user: string; pending: number }
  | { type: 'synced'; user: string; sent: number }
  | { type: 'rejected'; user: string; item: Queued; label: string; error: unknown }
  | { type: 'conflict'; user: string; item: Queued; label: string; keepMine: () => Promise<void>; keepTheirs: () => Promise<void> };

export type Storage = {
  get: (key: string) => Promise<string | null>;
  set: (key: string, value: string) => Promise<void>;
  remove: (key: string) => Promise<void>;
  keys: () => Promise<readonly string[]>;
};

/** Dateien auf dem Gerät (Fotos, die noch hochgeladen werden). `put` gibt eine Adresse zurück, unter der das Bild zu sehen ist. */
export type Files = {
  put: (name: string, bytes: Uint8Array) => Promise<string>;
  get: (name: string) => Promise<Uint8Array | null>;
  uri: (name: string) => Promise<string | null>;
  remove: (name: string) => Promise<void>;
  /** Alle Dateien, deren Name so beginnt */
  removeAll: (prefix: string) => Promise<void>;
};

export type Deps = {
  fetch: (request: Request) => Promise<Response>;
  storage: Storage;
  /** Ohne Dateispeicher warten Fotos nicht, das Hochladen schlägt ohne Netz fehl wie bisher */
  files?: Files;
  /** Gültiger Zugangsschlüssel der angemeldeten Person; `null` ohne Sitzung */
  token: () => Promise<{ user: string; token: string } | null>;
  emit: (event: OfflineEvent) => void;
  now?: () => Date;
  /** Wie lange eine Anfrage dauern darf, bevor sie als nicht angekommen gilt */
  timeoutMs?: number;
};

// ---------- Hilfen ----------

/** Echte UUID v4 (die Spalten sind vom Typ uuid). Hermes hat kein `crypto.randomUUID`. */
export function uuid4(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string; getRandomValues?: (a: Uint8Array) => Uint8Array } }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  const b = new Uint8Array(16);
  if (c?.getRandomValues) c.getRandomValues(b);
  else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Person hinter dem Zugangsschlüssel (`sub` im JWT); ohne Anmeldung `null` */
export function userOfAuth(authorization: string | null): string | null {
  const jwt = authorization?.replace(/^Bearer\s+/i, '');
  const part = jwt?.split('.')[1];
  if (!part) return null;
  try {
    const payload = JSON.parse(base64UrlDecode(part)) as { sub?: string; role?: string };
    return payload.role === 'authenticated' && payload.sub ? payload.sub : null;
  } catch {
    return null;
  }
}

function base64UrlDecode(s: string): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const clean = s.replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '');
  const bytes: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const ch of clean) {
    const v = chars.indexOf(ch);
    if (v < 0) throw new Error('base64');
    buffer = (buffer << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >> bits) & 0xff);
    }
  }
  return decodeURIComponent(bytes.map((x) => `%${x.toString(16).padStart(2, '0')}`).join(''));
}

/**
 * Antwort, nach der man es später noch einmal versuchen darf: Server überlastet oder nicht da (5xx, 408, 429), oder
 * der Zugangsschlüssel ist abgelaufen (nach langer Zeit ohne Netz). Alles andere ist eine Antwort des Servers.
 */
export function retryable(status: number, code?: string): boolean {
  if (status === 0 || status === 408 || status === 429 || status >= 500) return true;
  return status === 401 && (code === 'PGRST301' || code === 'PGRST303' || code === undefined);
}

/** Tabelle oder Funktion hinter der Adresse */
export function routeOf(
  url: string,
): { kind: 'rest'; table: string } | { kind: 'rpc'; name: string } | { kind: 'fn'; name: string } | { kind: 'upload'; bucket: string; path: string } | null {
  const path = new URL(url).pathname;
  const upload = /^\/storage\/v1\/object\/([a-z0-9_-]+)\/(.+)$/.exec(path);
  if (upload) return UPLOAD_BUCKETS.has(upload[1]) ? { kind: 'upload', bucket: upload[1], path: decodeURIComponent(upload[2]) } : null;
  const rpc = /^\/rest\/v1\/rpc\/([a-z_]+)$/.exec(path);
  if (rpc) return { kind: 'rpc', name: rpc[1] };
  const rest = /^\/rest\/v1\/([a-z_]+)$/.exec(path);
  if (rest) return { kind: 'rest', table: rest[1] };
  const fn = /^\/functions\/v1\/([a-z0-9_-]+)$/.exec(path);
  return fn ? { kind: 'fn', name: fn[1] } : null;
}

/** Betrifft die Adresse den Spiegel? Alles andere (Anmeldung, Dateien, übrige Tabellen) geht unverändert ans Netz. */
export function handles(url: string): boolean {
  const route = routeOf(url);
  if (!route) return false;
  if (route.kind === 'rest') return !!TABLES[route.table];
  if (route.kind === 'rpc') return !!RPCS[route.name] || CACHED_RPCS.has(route.name);
  if (route.kind === 'upload') return true;
  return !!CACHED_FUNCTIONS[route.name] || !!QUEUED_FUNCTIONS[route.name];
}

/**
 * Antwort „kein Netz“ für Leseanfragen. supabase-js wiederholt Lesen nach einem Netzfehler dreimal mit Pausen von 1, 2
 * und 4 Sekunden; ohne Netz wartete jede Seite so 7 Sekunden, bevor sie zeigt, was sie hat (Probe 29.12.2026). 504
 * wiederholt es nicht. Die Meldung enthält „Network“, damit `errorText` und die Prüfungen in der App „Keine
 * Verbindung“ erkennen wie bisher.
 */
export const offlineResponse = () =>
  new Response(JSON.stringify({ code: 'OFFLINE', message: 'TypeError: Network request failed', details: null, hint: null }), {
    status: 504,
    headers: { 'content-type': 'application/json' },
  });

/** `select` ohne Umbenennen und ohne eingebettete Tabellen: Nur solche Antworten passen in den Spiegel */
const plainSelect = (select: string | null) => !select || /^[a-z0-9_,*\s]+$/i.test(select);

const keyText = (row: Row, key: string[]) => key.map((k) => String(row[k] ?? '')).join('|');

/** Gleicher Wert, auch wenn die Datenbank „08:00:00“ schreibt und die App „08:00“, oder Zeitpunkte anders notiert */
export function sameValue(a: unknown, b: unknown): boolean {
  const norm = (v: unknown): unknown => {
    if (v === undefined) return null;
    if (typeof v === 'string') {
      if (/^\d\d:\d\d(:00)?$/.test(v)) return v.slice(0, 5);
      if (/^\d{4}-\d\d-\d\dT/.test(v)) {
        const ms = Date.parse(v);
        return Number.isNaN(ms) ? v : ms;
      }
    }
    return v;
  };
  return JSON.stringify(norm(a), (_k, v) => norm(v)) === JSON.stringify(norm(b), (_k, v) => norm(v));
}

// ---------- Speicher je Person ----------

const PREFIX = 'offline:';
const mirrorKey = (user: string, table: string) => `${PREFIX}${user}:t:${table}`;
const queueKey = (user: string) => `${PREFIX}${user}:queue`;
/** Liste der gespeicherten Antworten; jede Antwort unter eigenem Schlüssel (große Antworten, Android-Grenze je Eintrag) */
const fnKey = (user: string) => `${PREFIX}${user}:fn`;
const answerKey = (user: string, key: string) => `${PREFIX}${user}:a:${hash(key)}`;

/** Kurzer, fester Name für eine Adresse (FNV-1a, zweimal mit anderem Start: Zusammenstöße praktisch ausgeschlossen) */
function hash(text: string): string {
  let a = 0x811c9dc5;
  let b = 0x01000193 ^ 0x5bd1e995;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193);
    b = Math.imul(b ^ c, 0x5bd1e995);
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}
const ANSWER = '\u0000a:';
const GONE = '\u0000r:';

type Space = {
  tables: Map<string, Row[]>;
  /** Tabellen, die schon einmal geladen wurden: nur diese beantwortet der Spiegel */
  seen: Set<string>;
  queue: Queued[];
  /** Letzte Antworten auf Funktionen und auf Lesen mit eingebetteten Tabellen, je Adresse (und Inhalt) */
  fn: Record<string, string>;
};

/** So viele gespeicherte Antworten je Person; die ältesten fallen heraus */
const MAX_ANSWERS = 120;

export class Offline {
  private spaces = new Map<string, Promise<Space>>();
  private dirty = new Map<string, Set<string>>();
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private flushing = new Map<string, Promise<void>>();
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private backoff = 5_000;
  /** Schon einem ohne Netz Angelegten zugeordnete ids, damit zwei gleiche Einträge nicht dieselbe Zeile bekommen */
  private claimed = new Set<string>();
  /** Fotos, die noch hochgeladen werden: Pfad im Speicher → Adresse der Datei auf dem Gerät */
  private localFiles = new Map<string, string>();

  constructor(private deps: Deps) {}

  private now() {
    return this.deps.now?.() ?? new Date();
  }

  private space(user: string): Promise<Space> {
    let s = this.spaces.get(user);
    if (!s) {
      s = this.loadSpace(user);
      this.spaces.set(user, s);
    }
    return s;
  }

  private async loadSpace(user: string): Promise<Space> {
    const { storage } = this.deps;
    const space: Space = { tables: new Map(), seen: new Set(), queue: [], fn: {} };
    const read = async <T>(key: string, fallback: T): Promise<T> => {
      try {
        const raw = await storage.get(key);
        return raw ? (JSON.parse(raw) as T) : fallback;
      } catch {
        return fallback;
      }
    };
    await Promise.all(
      Object.keys(TABLES).map(async (table) => {
        const rows = await read<Row[] | null>(mirrorKey(user, table), null);
        if (rows) {
          space.tables.set(table, rows);
          space.seen.add(table);
        }
      }),
    );
    space.queue = await read<Queued[]>(queueKey(user), []);
    const index = await read<string[] | Record<string, string>>(fnKey(user), []);
    if (Array.isArray(index)) {
      const texts = await Promise.all(index.map((k) => storage.get(answerKey(user, k)).catch(() => null)));
      index.forEach((k, i) => {
        if (texts[i] !== null && texts[i] !== undefined) space.fn[k] = texts[i] as string;
      });
    } else {
      // Ältere Fassung (29.12.2026): alle Antworten in einem Eintrag. Einmal aufteilen.
      for (const [k, text] of Object.entries(index)) this.setAnswer(space, user, k, text);
    }
    if (this.deps.files) {
      for (const item of space.queue) {
        if (!item.file) continue;
        const uri = await this.deps.files.uri(item.file).catch(() => null);
        const route = routeOf(item.url);
        if (uri && route?.kind === 'upload') this.localFiles.set(route.path, uri);
      }
    }
    return space;
  }

  /** Spiegel später gesammelt schreiben, die Warteschlange sofort */
  private markDirty(user: string, table: string) {
    const set = this.dirty.get(user) ?? new Set<string>();
    set.add(table);
    this.dirty.set(user, set);
    this.saveTimer ??= unref(setTimeout(() => {
      this.saveTimer = null;
      void this.saveDirty();
    }, 400));
  }

  private async saveDirty() {
    const all = [...this.dirty];
    this.dirty.clear();
    for (const [user, tables] of all) {
      const space = await this.space(user);
      if ([...tables].some((t) => t.startsWith('\u0000'))) {
        await this.deps.storage.set(fnKey(user), JSON.stringify(Object.keys(space.fn))).catch(() => undefined);
      }
      for (const table of tables) {
        try {
          if (table.startsWith(ANSWER)) {
            const k = table.slice(ANSWER.length);
            if (space.fn[k] !== undefined) await this.deps.storage.set(answerKey(user, k), space.fn[k]);
          } else if (table.startsWith(GONE)) {
            const k = table.slice(GONE.length);
            if (space.fn[k] === undefined) await this.deps.storage.remove(answerKey(user, k));
          } else await this.deps.storage.set(mirrorKey(user, table), JSON.stringify((space.tables.get(table) ?? []).slice(-MAX_ROWS)));
        } catch {
          // Speicher voll: Der Spiegel bleibt für diese Sitzung im Arbeitsspeicher
        }
      }
    }
  }

  private async saveQueue(user: string, space: Space) {
    this.deps.emit({ type: 'pending', user, pending: space.queue.length });
    try {
      await this.deps.storage.set(queueKey(user), JSON.stringify(space.queue));
    } catch {
      // Ohne Speicher bleibt die Warteschlange bis zum Schließen der App im Arbeitsspeicher
    }
  }

  /** Alles von dieser Person auf dem Gerät löschen (Abmelden). Nicht Nachgesendetes geht dabei verloren. */
  async clear(user: string) {
    this.spaces.delete(user);
    this.dirty.delete(user);
    this.deps.emit({ type: 'pending', user, pending: 0 });
    const keys = (await this.deps.storage.keys().catch(() => [] as readonly string[])).filter((k) => k.startsWith(`${PREFIX}${user}:`));
    await Promise.all(keys.map((k) => this.deps.storage.remove(k).catch(() => undefined)));
    for (const path of [...this.localFiles.keys()]) if (path.startsWith(`${user}/`)) this.localFiles.delete(path);
    await this.deps.files?.removeAll(`${user}_`).catch(() => undefined);
  }

  /** Adresse eines Fotos auf dem Gerät, solange es noch nicht hochgeladen ist (photos.ts zeigt es so schon an) */
  localFile(path: string): string | undefined {
    return this.localFiles.get(path);
  }

  /** ids der ohne Netz neu angelegten Zeilen dieser Tabelle, die noch warten (z. B. Nachrichten im Chat) */
  async pendingIds(user: string, table: string): Promise<Set<string>> {
    const ids = new Set<string>();
    for (const item of (await this.space(user)).queue) {
      if (item.method !== 'POST' || item.table !== table || !item.body) continue;
      try {
        const body = JSON.parse(item.body) as Row | Row[];
        for (const row of Array.isArray(body) ? body : [body]) if (typeof row?.id === 'string') ids.add(row.id);
      } catch {
        // Kein JSON: nichts zu markieren
      }
    }
    return ids;
  }

  async pending(user: string): Promise<number> {
    return (await this.space(user)).queue.length;
  }

  private db(space: Space, user: string): LocalDb {
    return {
      tables: space.tables,
      maxRows: MAX_ROWS,
      maxBody: 200_000,
      limitMessage: 'Auf dem Gerät ist kein Platz mehr.',
      defaults: (table) => {
        const at = this.now().toISOString();
        const row: Row = { id: uuid4() };
        for (const c of TABLES[table]?.me ?? ['user_id']) row[c] = user;
        for (const c of TABLES[table]?.now ?? []) row[c] = at;
        return row;
      },
      keyOf: (table) => TABLES[table]?.key ?? ID,
    };
  }

  // ---------- Anfragen ----------

  async handle(request: Request): Promise<Response> {
    const route = routeOf(request.url);
    const user = userOfAuth(request.headers.get('authorization'));
    if (!route || !user) return this.deps.fetch(request);
    if (route.kind === 'fn') return CACHED_FUNCTIONS[route.name] || QUEUED_FUNCTIONS[route.name] ? this.handleFunction(request, user) : this.deps.fetch(request);
    if (route.kind === 'rpc') return this.handleRpc(request, user, route.name);
    const method = request.method.toUpperCase();
    if (route.kind === 'upload') return method === 'POST' && this.deps.files ? this.handleUpload(request, user, route.path) : this.deps.fetch(request);
    const conf = TABLES[route.table];
    if (!conf) return this.deps.fetch(request);
    if (method === 'GET' || method === 'HEAD') {
      if (conf.answers) {
        // Wartet ein neuer Post, zuerst nachsenden, damit er in der Antwort schon steht
        if ((await this.space(user)).queue.length) await this.flush(user);
        return (await this.send(request)) ?? offlineResponse();
      }
      return this.handleRead(request, user, route.table, conf);
    }
    if (!conf.write) return this.deps.fetch(request);
    return this.handleWrite(request, user, route.table, conf);
  }

  private async send(request: Request): Promise<Response | null> {
    const timeout = this.deps.timeoutMs ?? 12_000;
    let timer: ReturnType<typeof setTimeout> | null = null;
    try {
      return await Promise.race([
        this.deps.fetch(request),
        new Promise<null>((resolve) => {
          timer = setTimeout(() => resolve(null), timeout);
        }),
      ]);
    } catch (e) {
      // Vom Aufrufer abgebrochen: so weitergeben, nicht als „kein Netz“
      if ((e as { name?: string })?.name === 'AbortError' && request.signal?.aborted) throw e;
      return null;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  private async codeOf(res: Response): Promise<string | undefined> {
    try {
      return ((await res.clone().json()) as { code?: string })?.code;
    } catch {
      return undefined;
    }
  }

  private async handleRead(request: Request, user: string, table: string, conf: TableConf): Promise<Response> {
    const space = await this.space(user);
    // Wartet noch etwas, zuerst nachsenden: Sonst fehlt in der Antwort des Servers, was hier schon eingetragen ist
    if (space.queue.length) await this.flush(user);
    const url = new URL(request.url);
    const select = url.searchParams.get('select');
    const mirrorable = !conf.answers && plainSelect(select);
    if (space.queue.length && mirrorable && space.seen.has(table)) return localRest(this.db(space, user), request, table);
    if (space.queue.length && !mirrorable && space.fn[`GET ${request.url}`] !== undefined) return jsonResponse(space.fn[`GET ${request.url}`]);
    // Schlüssel mitfragen, damit sich die Zeilen im Spiegel wiedererkennen lassen
    let sent = request;
    if (mirrorable && select && select.trim() !== '*') {
      const cols = select.split(',').map((c) => c.trim());
      const missing = conf.key.filter((k) => !cols.includes(k));
      if (missing.length) {
        url.searchParams.set('select', [...cols, ...missing].join(','));
        sent = new Request(url.toString(), { method: request.method, headers: request.headers, signal: request.signal });
      }
    }
    const answerKey = `GET ${request.url}`;
    const res = await this.send(sent);
    if (!res || retryable(res.status, res.status === 401 ? await this.codeOf(res) : undefined)) {
      if (mirrorable && space.seen.has(table)) return localRest(this.db(space, user), request, table);
      const answer = space.fn[answerKey];
      if (!mirrorable && answer !== undefined && request.method.toUpperCase() === 'GET') return jsonResponse(answer);
      return res ?? offlineResponse();
    }
    if (res.ok && !mirrorable && request.method.toUpperCase() === 'GET') this.remember(space, user, answerKey, await res.clone().text());
    if (res.ok && mirrorable && request.method.toUpperCase() === 'GET') {
      try {
        const body = (await res.clone().json()) as Row[] | Row;
        this.mirror(space, user, table, conf, url.searchParams, Array.isArray(body) ? body : [body]);
      } catch {
        // Keine Zeilen in der Antwort: nichts zu spiegeln
      }
    }
    this.kick(user);
    return res;
  }

  /** Antwort des Servers in den Spiegel: Zeilen ergänzen, und was zur Anfrage passt, aber fehlt, ist anderswo gelöscht */
  mirror(space: Space, user: string, table: string, conf: TableConf, params: URLSearchParams, rows: Row[]) {
    const current = space.tables.get(table) ?? [];
    const complete = !params.has('limit') && !params.has('offset');
    const incoming = new Set(rows.map((r) => keyText(r, conf.key)));
    const kept = complete ? current.filter((r) => !matches(r, params) || incoming.has(keyText(r, conf.key))) : current;
    const byKey = new Map(kept.map((r) => [keyText(r, conf.key), r]));
    for (const r of rows) {
      const k = keyText(r, conf.key);
      byKey.set(k, { ...(byKey.get(k) ?? {}), ...r });
    }
    space.tables.set(table, [...byKey.values()].slice(-MAX_ROWS));
    space.seen.add(table);
    this.markDirty(user, table);
  }

  private async handleWrite(request: Request, user: string, table: string, conf: TableConf): Promise<Response> {
    const space = await this.space(user);
    const method = request.method.toUpperCase();
    let body = method === 'DELETE' ? '' : await request.text();
    const url = new URL(request.url);
    const prefer = request.headers.get('prefer') ?? '';
    // Neue Zeilen bekommen ihre id hier, damit dieselbe Zeile beim Nachsenden nicht doppelt entsteht. Nicht bei
    // „upsert“: Dort erkennt die Datenbank die Zeile an anderen Spalten, eine neue id würde die vorhandene umschreiben.
    const plainInsert = method === 'POST' && !url.searchParams.has('on_conflict') && !prefer.includes('resolution=');
    if (plainInsert && conf.key.length === 1 && conf.key[0] === 'id' && body) {
      try {
        const parsed = JSON.parse(body) as Row | Row[];
        const withId = (r: Row) => (r.id ? r : { id: uuid4(), ...r });
        body = JSON.stringify(Array.isArray(parsed) ? parsed.map(withId) : withId(parsed));
      } catch {
        // Kein JSON: unverändert weiter
      }
    }
    const make = () => new Request(request.url, { method, headers: request.headers, body: body || undefined });
    let rows: Row[] = [];
    if (conf.answers) {
      // Nur neue Zeilen, und nur solche, die der Server nicht erst prüfen muss (TableConf.queueIf)
      try {
        const parsed = JSON.parse(body) as Row | Row[];
        rows = Array.isArray(parsed) ? parsed : [parsed];
      } catch {
        rows = [];
      }
      const deleting = method === 'DELETE' && !!conf.deletes && !prefer.includes('return=representation');
      if (!deleting && (!plainInsert || !rows.length || !rows.every((r) => conf.queueIf?.(r) ?? true))) return this.deps.fetch(make());
    }
    if (space.queue.length) await this.flush(user);
    if (!space.queue.length) {
      const res = await this.send(make());
      if (res && !retryable(res.status, res.status === 401 ? await this.codeOf(res) : undefined)) {
        // Angekommen oder abgelehnt: Bei Erfolg den Spiegel gleich mitziehen, die Ablehnung sieht die Person wie bisher
        if (res.ok && !conf.answers) await localRest(this.db(space, user), make(), table).catch(() => undefined);
        if (res.ok && !conf.answers) this.markDirty(user, table);
        return res;
      }
    }
    let parsedBody: Row | null = null;
    try {
      parsedBody = body ? (JSON.parse(body) as Row) : null;
    } catch {
      parsedBody = null;
    }
    if (conf.quiet?.(method, parsedBody) || space.queue.length >= MAX_QUEUE || (!conf.answers && !space.seen.has(table) && method !== 'POST')) {
      // Zu viel wartet schon, oder es gibt keinen Stand, an dem sich die Änderung zeigen ließe
      throw new TypeError('Network request failed');
    }
    const item: Queued = {
      id: uuid4(),
      user,
      method,
      url: request.url,
      table,
      body: body || undefined,
      headers: pick(request.headers, ['prefer', 'accept', 'content-type', 'content-profile', 'accept-profile', 'apikey', 'x-client-info']),
      at: this.now().toISOString(),
    };
    if (method === 'PATCH' && body) {
      try {
        const cols = Object.keys(JSON.parse(body) as Row);
        const base: Record<string, Row> = {};
        for (const r of (space.tables.get(table) ?? []).filter((x) => matches(x, url.searchParams))) {
          base[keyText(r, conf.key)] = Object.fromEntries(cols.map((c) => [c, r[c] ?? null]));
        }
        item.base = base;
      } catch {
        // Ohne Vorher-Stand wird später ohne Vergleich gesendet
      }
    }
    space.queue.push(item);
    await this.saveQueue(user, space);
    const local = conf.answers
      ? method === 'DELETE'
        ? new Response(null, { status: 204 })
        : this.insertIntoAnswers(space, user, table, conf, rows, request)
      : await localRest(this.db(space, user), make(), table);
    if (!conf.answers) this.markDirty(user, table);
    this.deps.emit({ type: 'queued', user, pending: space.queue.length });
    this.scheduleRetry(user);
    return local;
  }

  /**
   * Neue Zeile einer Tabelle ohne Spiegel (`answers`): vorn in jede gemerkte Liste dieser Tabelle, zu der sie passt
   * (Feed, eigene Posts), und als Antwort so, wie der Server sie geschickt hätte.
   */
  private insertIntoAnswers(space: Space, user: string, table: string, conf: TableConf, rows: Row[], request: Request): Response {
    const at = this.now().toISOString();
    const made = rows.map((r) => (conf.local ? conf.local(r, user, at) : r));
    for (const [key, text] of Object.entries(space.fn)) {
      if (!key.startsWith('GET ')) continue;
      const url = key.slice(4);
      if (routeOfSafe(url)?.table !== table) continue;
      try {
        const list = JSON.parse(text) as Row[];
        if (!Array.isArray(list)) continue;
        const params = new URL(url).searchParams;
        const fit = made.filter((r) => matches(r, params));
        if (fit.length) this.setAnswer(space, user, key, JSON.stringify([...fit, ...list]));
      } catch {
        // Unlesbar: so lassen
      }
    }
    const prefer = request.headers.get('prefer') ?? '';
    if (!prefer.includes('return=representation')) return new Response(null, { status: 201 });
    const single = (request.headers.get('accept') ?? '').includes('vnd.pgrst.object');
    return new Response(JSON.stringify(single ? made[0] : made), { status: 201, headers: { 'content-type': 'application/json' } });
  }

  /**
   * Foto hochladen. Ohne Netz bleibt die Datei auf dem Gerät (Deps.files) und geht der Reihe nach mit hoch, vor dem
   * Post, der auf sie zeigt. Bis dahin zeigt die App sie von dort (`localFile`).
   */
  private async handleUpload(request: Request, user: string, path: string): Promise<Response> {
    const space = await this.space(user);
    const files = this.deps.files as Files;
    const bytes = new Uint8Array(await request.arrayBuffer());
    const make = () => new Request(request.url, { method: 'POST', headers: request.headers, body: toBuffer(bytes) });
    if (space.queue.length) await this.flush(user);
    if (!space.queue.length) {
      const res = await this.send(make());
      if (res && !retryable(res.status)) return res;
    }
    if (space.queue.length >= MAX_QUEUE) throw new TypeError('Network request failed');
    const id = uuid4();
    const name = `${user}_${id}`;
    let uri: string;
    try {
      uri = await files.put(name, bytes);
    } catch {
      // Kein Platz auf dem Gerät: wie ohne Warteschlange
      throw new TypeError('Network request failed');
    }
    space.queue.push({
      id,
      user,
      method: 'POST',
      url: request.url,
      table: 'storage',
      file: name,
      headers: pick(request.headers, ['content-type', 'cache-control', 'x-upsert', 'apikey', 'x-client-info']),
      at: this.now().toISOString(),
    });
    await this.saveQueue(user, space);
    this.localFiles.set(path, uri);
    this.deps.emit({ type: 'queued', user, pending: space.queue.length });
    this.scheduleRetry(user);
    const bucket = (routeOf(request.url) as { bucket: string }).bucket;
    return new Response(JSON.stringify({ Key: `${bucket}/${path}`, Id: id }), { status: 200, headers: { 'content-type': 'application/json' } });
  }

  private async handleFunction(request: Request, user: string): Promise<Response> {
    const space = await this.space(user);
    const body = await request.text();
    let parsed: unknown = null;
    try {
      parsed = JSON.parse(body);
    } catch {
      // Kein JSON
    }
    const name = (routeOf(request.url) as { name: string }).name;
    const make = () => new Request(request.url, { method: request.method, headers: request.headers, body: body || undefined });
    const queued = QUEUED_FUNCTIONS[name];
    if (queued) {
      if (!queued.queue(parsed)) return this.deps.fetch(make());
      if (space.queue.length) await this.flush(user);
      if (!space.queue.length) {
        const res = await this.send(make());
        if (res && !retryable(res.status)) return res;
      }
      if (space.queue.length >= MAX_QUEUE) throw new TypeError('Network request failed');
      space.queue.push({
        id: uuid4(),
        user,
        method: request.method.toUpperCase(),
        url: request.url,
        table: `fn:${name}`,
        body: body || undefined,
        headers: pick(request.headers, ['content-type', 'apikey', 'x-client-info']),
        at: this.now().toISOString(),
      });
      await this.saveQueue(user, space);
      this.deps.emit({ type: 'queued', user, pending: space.queue.length });
      this.scheduleRetry(user);
      return jsonResponse(JSON.stringify(queued.result));
    }
    if (!CACHED_FUNCTIONS[name]?.(parsed)) return this.deps.fetch(make());
    const cacheKey = `${name}:${body}`;
    const res = await this.send(make());
    if (res && !retryable(res.status)) {
      if (res.ok) this.remember(space, user, cacheKey, await res.clone().text());
      this.kick(user);
      return res;
    }
    const cached = space.fn[cacheKey];
    if (cached !== undefined) return jsonResponse(cached);
    if (res) return res;
    throw new TypeError('Network request failed');
  }

  /** Vorläufige id durch die echte ersetzen: in allem, was noch wartet, und in den gespeicherten Antworten */
  private replaceTemp(space: Space, user: string, temp: string, id: string) {
    for (const q of space.queue) if (q.body?.includes(temp)) q.body = q.body.split(temp).join(id);
    for (const [k, v] of Object.entries(space.fn)) if (v.includes(temp)) this.setAnswer(space, user, k, v.split(temp).join(id));
    void this.saveQueue(user, space);
  }

  /** Antwort merken; die ältesten fallen heraus, damit der Speicher klein bleibt */
  private remember(space: Space, user: string, key: string, text: string) {
    delete space.fn[key];
    this.setAnswer(space, user, key, text);
    const keys = Object.keys(space.fn);
    for (const k of keys.slice(0, Math.max(0, keys.length - MAX_ANSWERS))) {
      delete space.fn[k];
      this.markDirty(user, GONE + k);
    }
  }

  /** Antwort setzen und zum Speichern vormerken */
  private setAnswer(space: Space, user: string, key: string, text: string) {
    space.fn[key] = text;
    this.markDirty(user, ANSWER + key);
  }

  /** Wirkung einer wartenden Funktion in allen gespeicherten Antworten ihrer Tabelle zeigen */
  private applyRpc(space: Space, user: string, conf: RpcConf, args: Row) {
    if (!conf.apply || !conf.table) return;
    const prefix = `GET `;
    for (const [key, text] of Object.entries(space.fn)) {
      if (!key.startsWith(prefix) || routeOfSafe(key.slice(prefix.length))?.table !== conf.table) continue;
      try {
        const rows = JSON.parse(text) as Row[];
        if (Array.isArray(rows)) this.setAnswer(space, user, key, JSON.stringify(conf.apply(rows, args, user)));
      } catch {
        // Unlesbar: so lassen
      }
    }
  }

  private async handleRpc(request: Request, user: string, name: string): Promise<Response> {
    const space = await this.space(user);
    const body = await request.text();
    let args: Row = {};
    try {
      args = (JSON.parse(body || '{}') as Row) ?? {};
    } catch {
      // Kein JSON
    }
    const make = () => new Request(request.url, { method: request.method, headers: request.headers, body: body || undefined });
    // Lesend: letzte Antwort je Aufruf
    if (CACHED_RPCS.has(name)) {
      const key = `RPC ${name}:${body}`;
      const res = await this.send(make());
      if (res && !retryable(res.status)) {
        if (res.ok) this.remember(space, user, key, await res.clone().text());
        this.kick(user);
        return res;
      }
      return space.fn[key] !== undefined ? jsonResponse(space.fn[key]) : (res ?? offlineResponse());
    }
    const conf = RPCS[name];
    const creating = !conf.queue(args) && !!conf.create;
    if (!conf.queue(args) && !creating) return this.deps.fetch(make());
    if (space.queue.length) await this.flush(user);
    let tried = false;
    if (!space.queue.length) {
      const res = await this.send(make());
      if (res && !retryable(res.status, res.status === 401 ? await this.codeOf(res) : undefined)) {
        if (res.ok && !creating) this.applyRpc(space, user, conf, args);
        return res;
      }
      tried = !res;
    }
    if (space.queue.length >= MAX_QUEUE) throw new TypeError('Network request failed');
    const at = this.now().toISOString();
    if (creating && conf.create) {
      const temp = uuid4();
      space.queue.push({ id: uuid4(), user, method: 'POST', url: request.url, table: `rpc:${name}`, body: body || undefined, headers: pick(request.headers, ['prefer', 'accept', 'content-type', 'content-profile', 'apikey', 'x-client-info']), at, temp, tried });
      await this.saveQueue(user, space);
      const row = conf.create.row(args, user, temp, at);
      this.applyRpc(space, user, { ...conf, apply: (rows) => [...rows, row] }, args);
      this.deps.emit({ type: 'queued', user, pending: space.queue.length });
      this.scheduleRetry(user);
      return jsonResponse(JSON.stringify(temp));
    }
    space.queue.push({
      tried,
      id: uuid4(),
      user,
      method: 'POST',
      url: request.url,
      table: `rpc:${name}`,
      body: body || undefined,
      headers: pick(request.headers, ['prefer', 'accept', 'content-type', 'content-profile', 'apikey', 'x-client-info']),
      at: this.now().toISOString(),
    });
    await this.saveQueue(user, space);
    this.applyRpc(space, user, conf, args);
    this.deps.emit({ type: 'queued', user, pending: space.queue.length });
    this.scheduleRetry(user);
    return jsonResponse(JSON.stringify(conf.result ? conf.result(args) : null));
  }

  // ---------- Nachsenden ----------

  /** Server hat geantwortet: Wartet etwas, gleich nachsenden */
  private kick(user: string) {
    void this.space(user).then((s) => {
      if (s.queue.length && !this.flushing.has(user)) void this.flush(user);
    });
  }

  private scheduleRetry(user: string) {
    if (this.retryTimer) return;
    this.retryTimer = unref(setTimeout(() => {
      this.retryTimer = null;
      void this.flush(user).then(async () => {
        if (await this.pending(user)) {
          this.backoff = Math.min(this.backoff * 2, 5 * 60_000);
          this.scheduleRetry(user);
        } else this.backoff = 5_000;
      });
    }, this.backoff));
  }

  /** Nach dem Öffnen der App oder wenn das Netz zurück ist: sofort versuchen */
  async retryNow() {
    this.backoff = 5_000;
    const session = await this.deps.token().catch(() => null);
    if (session) await this.flush(session.user);
  }

  /** Wartende Eingaben der Reihe nach senden. Bricht ab, sobald der Server nicht antwortet. */
  flush(user: string): Promise<void> {
    const running = this.flushing.get(user);
    if (running) return running;
    const run = this.flushNow(user).finally(() => this.flushing.delete(user));
    this.flushing.set(user, run);
    return run;
  }

  private async flushNow(user: string) {
    const space = await this.space(user);
    let sent = 0;
    while (space.queue.length) {
      const session = await this.deps.token().catch(() => null);
      // Nur für die Person, deren Eingaben es sind; nach einem Kontowechsel warten sie auf ihre Rückkehr
      if (!session || session.user !== user) break;
      const item = space.queue[0];
      const outcome = await this.sendQueued(item, session.token, space);
      if (outcome === 'later') {
        await this.saveQueue(user, space);
        break;
      }
      space.queue.shift();
      await this.saveQueue(user, space);
      if (outcome === 'sent') sent += 1;
    }
    if (sent) this.deps.emit({ type: 'synced', user, sent });
  }

  private headersFor(item: Queued, token: string) {
    return { ...item.headers, authorization: `Bearer ${token}` };
  }

  private async sendQueued(item: Queued, token: string, space: Space): Promise<'sent' | 'later' | 'dropped'> {
    const conf = TABLES[item.table] ?? { key: ID, write: true };
    const label = labelOf(item, space, conf);
    const rpc = item.table.startsWith('rpc:') ? RPCS[item.table.slice(4)] : undefined;
    // Angelegt ohne feste id und ein früherer Versuch kam vielleicht an: erst nachsehen, ob die Zeile schon steht
    if (item.temp && item.tried && rpc?.create && rpc.table && item.body) {
      const match = rpc.create.match(JSON.parse(item.body) as Row, item.user);
      const url = new URL(item.url.replace(/\/rpc\/[a-z_]+$/, `/${rpc.table}`));
      url.searchParams.set('select', 'id');
      for (const [k, v] of Object.entries(match)) url.searchParams.set(k, `eq.${v}`);
      url.searchParams.set('created_at', `gte.${new Date(Date.parse(item.at) - 60_000).toISOString()}`);
      const check = await this.send(new Request(url.toString(), { method: 'GET', headers: { ...this.headersFor(item, token), accept: 'application/json' } }));
      if (!check || retryable(check.status)) return 'later';
      const found = check.ok ? (((await check.json().catch(() => [])) as Row[]) ?? []).map((r) => String(r.id)).find((id) => !this.claimed.has(id)) : undefined;
      if (found) {
        this.claimed.add(found);
        this.replaceTemp(space, item.user, item.temp, found);
        return 'sent';
      }
    }
    // Änderung ohne Netz: erst nachsehen, ob dieselben Spalten inzwischen anderswo geändert wurden
    if (item.method === 'PATCH' && item.base && item.body) {
      const url = new URL(item.url);
      url.searchParams.set('select', '*');
      const check = await this.send(new Request(url.toString(), { method: 'GET', headers: { ...this.headersFor(item, token), accept: 'application/json' } }));
      if (!check || retryable(check.status, check.status === 401 ? await this.codeOf(check) : undefined)) return 'later';
      if (check.ok) {
        const theirs = ((await check.json().catch(() => [])) as Row[]) ?? [];
        const mine = JSON.parse(item.body) as Row;
        const baseKeys = Object.keys(item.base);
        if (baseKeys.length && !theirs.length) {
          // Anderswo gelöscht oder beendet: Die Änderung hat kein Ziel mehr
          this.deps.emit({ type: 'rejected', user: item.user, item, label, error: { code: 'gone' } });
          return 'dropped';
        }
        const changedElsewhere = theirs.some((row) => {
          const before = item.base?.[keyText(row, conf.key)];
          if (!before) return false;
          return Object.keys(mine).some((c) => !sameValue(row[c], before[c]) && !sameValue(row[c], mine[c]));
        });
        if (changedElsewhere) {
          // Bis zur Wahl steht im Spiegel die andere Fassung, so wie sie in der Datenbank steht
          this.mirror(space, item.user, item.table, conf, new URL(item.url).searchParams, theirs);
          const retry = { ...item, id: uuid4(), base: undefined };
          this.deps.emit({
            type: 'conflict',
            user: item.user,
            item,
            label,
            keepMine: async () => {
              space.queue.push(retry);
              await this.saveQueue(item.user, space);
              await localRest(this.db(space, item.user), new Request(item.url, { method: 'PATCH', headers: item.headers, body: item.body }), item.table).catch(() => undefined);
              this.markDirty(item.user, item.table);
              await this.flush(item.user);
            },
            keepTheirs: async () => undefined,
          });
          return 'dropped';
        }
      }
    }
    let body: string | ArrayBuffer | undefined = item.body;
    if (item.file) {
      const bytes = await this.deps.files?.get(item.file).catch(() => null);
      if (!bytes) {
        // Datei nicht mehr auf dem Gerät (z. B. vom System gelöscht): Der Post zeigt dann kein Foto
        this.deps.emit({ type: 'rejected', user: item.user, item, label, error: { code: 'file' } });
        return 'dropped';
      }
      body = toBuffer(bytes);
    }
    const res = await this.send(new Request(item.url, { method: item.method, headers: this.headersFor(item, token), body }));
    if (!res) {
      item.tried = true;
      return 'later';
    }
    if (item.file && !retryable(res.status)) {
      // Angekommen oder abgelehnt: Die Datei auf dem Gerät wird nicht mehr gebraucht
      void this.deps.files?.remove(item.file).catch(() => undefined);
      const route = routeOf(item.url);
      if (route?.kind === 'upload') this.localFiles.delete(route.path);
      // Schon hochgeladen (Antwort ging unterwegs verloren)
      if (!res.ok && /duplicate|exists/i.test(await res.clone().text().catch(() => ''))) return 'sent';
    }
    if (res.ok && item.temp) {
      const id = (await res.clone().json().catch(() => null)) as unknown;
      if (typeof id === 'string') {
        this.claimed.add(id);
        this.replaceTemp(space, item.user, item.temp, id);
      }
    }
    const code = res.ok ? undefined : await this.codeOf(res);
    if (retryable(res.status, code)) return 'later';
    // Schon angekommen (z. B. Antwort ging unterwegs verloren): Die Zeile mit derselben id steht bereits da
    if (res.ok || (item.method === 'POST' && code === '23505')) return 'sent';
    let error: unknown = { code };
    try {
      error = await res.json();
    } catch {
      // Kein JSON in der Ablehnung
    }
    this.deps.emit({ type: 'rejected', user: item.user, item, label, error });
    return 'dropped';
  }
}

/** In Node (Tests) hält ein wartender Versuch den Prozess nicht offen; in der App gibt es `unref` nicht */
function unref<T>(timer: T): T {
  (timer as { unref?: () => void }).unref?.();
  return timer;
}

const onlyKeys = (body: Row | null, keys: string[]) => !!body && !Array.isArray(body) && Object.keys(body).every((k) => keys.includes(k));

const toBuffer = (bytes: Uint8Array) => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;

const jsonResponse = (text: string) => new Response(text, { status: 200, headers: { 'content-type': 'application/json' } });

function routeOfSafe(url: string): { table: string } | null {
  try {
    const r = routeOf(url);
    return r?.kind === 'rest' ? { table: r.table } : null;
  } catch {
    return null;
  }
}

function pick(headers: Headers, names: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const n of names) {
    const v = headers.get(n);
    if (v) out[n] = v;
  }
  return out;
}

/** Wovon die Eingabe handelt, für die Meldung: der Name der Aufgabe, sonst leer */
function labelOf(item: Queued, space: Space, conf: TableConf): string {
  try {
    const body = item.body ? (JSON.parse(item.body) as Row | Row[]) : null;
    const row = Array.isArray(body) ? body[0] : body;
    if (row && typeof row.want === 'string') return row.want;
    if (row && typeof row.title === 'string' && row.title.trim()) return row.title.trim();
    if (row && typeof row.body === 'string') return row.body.length > 40 ? `${row.body.slice(0, 40)}…` : row.body;
    const entry = (row?.p_entry as Row | undefined)?.want;
    if (typeof entry === 'string') return entry;
    if (item.table.startsWith('rpc:') && typeof row?.p_id === 'string') {
      for (const text of Object.values(space.fn)) {
        const hit = (() => {
          try {
            const rows = JSON.parse(text) as Row[];
            return Array.isArray(rows) ? rows.find((r) => r.id === row.p_id) : undefined;
          } catch {
            return undefined;
          }
        })();
        if (hit && typeof hit.want === 'string') return hit.want;
      }
    }
    const params = new URL(item.url).searchParams;
    const reminderId = (row?.reminder_id as string | undefined) ?? params.get('reminder_id')?.replace(/^eq\./, '');
    const id = item.table === 'reminders' ? params.get('id')?.replace(/^eq\./, '') : reminderId;
    const hit = id ? (space.tables.get('reminders') ?? []).find((r) => r.id === id) : undefined;
    if (hit && typeof hit.want === 'string') return hit.want;
    if (row && typeof row.name === 'string') return row.name;
    void conf;
  } catch {
    // Unlesbar: ohne Namen
  }
  return '';
}
