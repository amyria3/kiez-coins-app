import Constants from 'expo-constants';
import { webBase } from '@kiezcoins/ui/lib/webBase';
import { Platform } from 'react-native';

/**
 * Vorführmodus der Web-App (Maria Arkadieff, 26.12.2026: Mockups auf kiezcoins.de/betriebe zeigen „die echte App im
 * Telefon“, keine Fotos). Die Webseite bettet app.kiezcoins.de/vorfuehrung?ziel=<pfad> ein (seit 29.12.2026 weitergeleitet
 * nach app.kiezcoins.de/network/vorfuehrung, darum zählt der Pfad ohne webBase). Dann:
 * - antwortet die App aus `public/vorfuehrung/cafe.json` (Beispielcafé „Café Kiezliebe“, aufgenommen mit
 *   `scripts/vorfuehrung-aufnehmen.mjs`) und schickt keine einzige Anfrage an Supabase. Was man ändert, gilt nur bis
 *   zum Neuladen;
 * - liegt alles, was die App im Browser speichert, nur im Arbeitsspeicher. Eine echte Anmeldung auf
 *   app.kiezcoins.de im selben Browser bleibt unberührt, und die Vorführung sieht sie nicht;
 * - darf nur dieser Pfad in fremde Seiten eingebettet werden (web-app/vercel.json, frame-ancestors).
 * Der Modus steht beim Laden fest und gilt bis zum Neuladen der Seite.
 */
export const PRESENTATION =
  Platform.OS === 'web' && typeof window !== 'undefined' && window.location.pathname.slice(webBase().length).startsWith('/vorfuehrung');

/** Läuft hier KiezCoins Calendar (apps/kalender)? Am Namen der App, nicht an der Adresse, die sich ändern kann */
export const IS_KALENDER = Constants.expoConfig?.slug === 'kiezcoins-calendar';

/** Konto des Beispielcafés (nur in der Datei, angemeldet wird niemand) */
export const DEMO_USER = 'ded0524c-df2f-4947-a9df-e7cc8cc93abd';

// ---------------------------------------------------------------------------
// Speicher im Arbeitsspeicher statt localStorage/sessionStorage
// ---------------------------------------------------------------------------

class MemoryStorage implements Storage {
  private items = new Map<string, string>();
  get length() {
    return this.items.size;
  }
  clear() {
    this.items.clear();
  }
  getItem(key: string) {
    return this.items.has(key) ? (this.items.get(key) as string) : null;
  }
  key(index: number) {
    return [...this.items.keys()][index] ?? null;
  }
  removeItem(key: string) {
    this.items.delete(key);
  }
  setItem(key: string, value: string) {
    this.items.set(key, String(value));
  }
}

if (PRESENTATION) {
  // Vor allen anderen Modulen (erster Import in src/app/_layout.tsx): Look, Sprache und Hinweise der Vorführung
  // landen nicht im echten Speicher des Browsers
  for (const name of ['localStorage', 'sessionStorage'] as const) {
    Object.defineProperty(window, name, { value: new MemoryStorage(), configurable: true });
  }
  // Kalender (presentationKalender.ts): Schritt „Kalender verbinden“ und Startfilm gelten als gesehen, die Vorführung
  // beginnt direkt im Tag
  if (IS_KALENDER) {
    const today = new Date();
    const day = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    window.localStorage.setItem('kalender_onboarded_v1', DEMO_USER);
    window.localStorage.setItem('start_film_day_v1', day);
  }
  // Links zu fremden Seiten (Cal.com, Stripe, Google) öffnet die Vorführung nicht: Es sind Beispieladressen
  window.open = () => null;
}

// ---------------------------------------------------------------------------
// Anmeldung und Antworten aus der Datei
// ---------------------------------------------------------------------------

type Recorded = { m: string; p: string; q: string; b: string | null; s: number; t: string | null; r: string | null; x: string };

const base64url = (s: string) => btoa(s).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
/** Sitzung, die nie abläuft und nirgends gilt: Die Signatur prüft niemand, weil keine Anfrage die Datenbank erreicht */
export function demoSession() {
  const exp = 4102444800; // 01.01.2100
  const user = { id: DEMO_USER, aud: 'authenticated', role: 'authenticated', email: 'hallo@kiezliebe.de', app_metadata: {}, user_metadata: {} };
  const token = [
    base64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' })),
    base64url(JSON.stringify({ sub: DEMO_USER, aud: 'authenticated', role: 'authenticated', exp, email: user.email })),
    'vorfuehrung',
  ].join('.');
  return { access_token: token, refresh_token: 'vorfuehrung', token_type: 'bearer', expires_in: exp - Math.floor(Date.now() / 1000), expires_at: exp, user };
}

let recorded: Promise<Recorded[]> | null = null;
function loadRecorded(): Promise<Recorded[]> {
  recorded ??= fetch(`${webBase()}/vorfuehrung/cafe.json`)
    .then((r) => r.json())
    .then((d: { antworten: Recorded[] }) => d.antworten)
    .catch(() => []);
  return recorded;
}

const selectOf = (search: string) => new URLSearchParams(search).get('select');

/** Passende Aufnahme: genau dieselbe Anfrage, sonst derselbe Pfad mit demselben Inhalt bzw. derselben Auswahl */
function findRecorded(list: Recorded[], method: string, path: string, search: string, body: string | null): Recorded | undefined {
  const same = list.filter((e) => e.m === method && e.p === path);
  return (
    same.find((e) => e.q === search && (e.b ?? '') === (body ?? '')) ??
    (body ? same.find((e) => (e.b ?? '') === body) : undefined) ??
    same.find((e) => selectOf(e.q) === selectOf(search)) ??
    same[0]
  );
}

const json = (value: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(status === 204 ? null : JSON.stringify(value), { status, headers: { 'content-type': 'application/json', ...headers } });

/** Antwort auf eine schreibende Anfrage: so tun, als hätte es geklappt, ohne etwas zu speichern */
function pretendWrite(path: string, body: string | null, prefer: string | null): Response {
  if (path.startsWith('/storage/v1/object/')) return json({ Key: path.replace('/storage/v1/object/', ''), Id: 'vorfuehrung' });
  if (!prefer?.includes('return=representation')) return json(null, 204);
  let rows: unknown = [];
  try {
    const parsed = body ? JSON.parse(body) : {};
    rows = (Array.isArray(parsed) ? parsed : [parsed]).map((r) => ({ id: crypto.randomUUID(), created_at: new Date().toISOString(), ...r }));
  } catch {
    rows = [];
  }
  return json(rows, 201);
}

/** `fetch` für den Supabase-Client im Vorführmodus: beantwortet alles aus der Datei, nichts geht ins Netz */
export async function presentationFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const request = new Request(input, init);
  const url = new URL(request.url);
  const method = request.method.toUpperCase();
  const body = method === 'GET' || method === 'HEAD' ? null : await request.text();
  const path = url.pathname;

  if (path.startsWith('/auth/v1/')) {
    if (path === '/auth/v1/user') return json(demoSession().user);
    if (path === '/auth/v1/token') return json(demoSession());
    return json({}, 200);
  }

  const isRead = method === 'GET' || method === 'HEAD' || path.startsWith('/rest/v1/rpc/');
  const list = await loadRecorded();
  const hit = findRecorded(list, method === 'HEAD' ? 'HEAD' : method, path, url.search, body);
  if (hit && (isRead || path.startsWith('/functions/'))) {
    const headers: Record<string, string> = { 'content-type': hit.t ?? 'application/json' };
    if (hit.r) headers['content-range'] = hit.r;
    return new Response(method === 'HEAD' || hit.s === 204 ? null : hit.x, { status: hit.s, headers });
  }
  if (!isRead) return pretendWrite(path, body, request.headers.get('prefer'));
  if (method === 'HEAD') return new Response(null, { status: 200, headers: { 'content-range': '*/0' } });
  if (path.startsWith('/rest/v1/rpc/')) return json(null);
  // Einzelne Zeile erwartet, keine da: wie PostgREST (maybeSingle macht daraus „keine Daten“)
  if (request.headers.get('accept')?.includes('vnd.pgrst.object')) {
    return json({ code: 'PGRST116', details: null, hint: null, message: 'PGRST116' }, 406);
  }
  return json([], 200, { 'content-range': '*/0' });
}

/** Speicher für die Anmeldung im Vorführmodus: hält nur die erfundene Sitzung */
export function presentationAuthStorage(storageKey: string) {
  const items = new Map<string, string>([[storageKey, JSON.stringify(demoSession())]]);
  return {
    getItem: async (key: string) => items.get(key) ?? null,
    setItem: async (key: string, value: string) => void items.set(key, value),
    removeItem: async (key: string) => void items.delete(key),
  };
}

/** Kein Realtime im Vorführmodus: ein Socket, der nie verbindet */
export class NoSocket {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;
  readyState = 3;
  url: string;
  protocol = '';
  binaryType = 'arraybuffer';
  bufferedAmount = 0;
  extensions = '';
  onopen: ((ev: unknown) => void) | null = null;
  onclose: ((ev: unknown) => void) | null = null;
  onerror: ((ev: unknown) => void) | null = null;
  onmessage: ((ev: unknown) => void) | null = null;
  constructor(url: string | URL) {
    this.url = String(url);
  }
  send() {}
  close() {}
  addEventListener() {}
  removeEventListener() {}
  dispatchEvent() {
    return false;
  }
}

/** Private Fotos des Beispiels liegen neben der Datei (public/vorfuehrung/bilder) */
export const presentationPhotoUrl = (path: string) => `${webBase()}/vorfuehrung/bilder/${path.split('/').pop()}`;
