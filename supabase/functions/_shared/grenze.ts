// Gemeinsame Aufrufgrenzen aller Edge Functions (Maria Arkadieff, 2026-12-28: „Unbegrenzte Aufrufe sind immer ein
// Risiko“; Migration 20261228001000_aufrufgrenzen). Entscheidung und Zahlen: Documentation,
// kiez-coins/cra/notaus-und-rollen.md, Abschnitt „Aufrufgrenzen“.
//
// Drei Wege, je nachdem, wer aufruft:
//   1. Mit Anmeldung: erst die Anmeldung prüfen (kostet nichts außer der Nachfrage bei Supabase Auth), dann vor jeder
//      Arbeit `grenze()` mit dem Konto als Merkmal und einer Notbremse über alle Konten.
//   2. Ohne Anmeldung (Abo-Adresse des Kalenders, Download, Rückweg von LinkedIn und Meta, Konto ohne Mail, Karte per
//      Mail): `grenze()` mit dem Internetanschluss als Merkmal, bevor die Function irgendetwas nachschlägt.
//   3. Aufträge der Datenbank selbst (pg_cron, pg_net): Kopfzeile `x-kiez-intern` mit dem Schlüssel aus Supabase Vault,
//      `istIntern()` vergleicht ihn, bevor irgendetwas passiert.
//
// Was keine Grenze leisten kann: Jede Anfrage, die bei einer Function ankommt, zählt bei Supabase als Aufruf, auch
// eine, die hier mit 429 endet. Die Grenzen schützen die Arbeit dahinter (Datenbank, Speicher, KI, Mail, fremde
// Schnittstellen), nicht das Kontingent der Aufrufe.
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';

/** Eine Regel: höchstens `n` Aufrufe je `s` Sekunden für das Merkmal `k` */
export type Regel = { k: string; n: number; s: number };

const ZEHN_MINUTEN = 600;
const STUNDE = 3600;

/**
 * Alle Zahlen an einer Stelle (Begründung in der Doku). `einzeln` gilt je Konto oder je Anschluss in 10 Minuten,
 * `alle` ist die Notbremse über alle zusammen in einer Stunde. Gemessen am 28.12.2026: höchstens 8 Aufrufe je
 * Anschluss in 10 Minuten (kalender), 864 Aufrufe aller Functions am Tag.
 */
export const GRENZEN = {
  ki: { einzeln: 300, alle: 6000 },
  kater: { einzeln: 60, alle: 1500 },
  // Termine aus Nachrichten von Claude auswerten lassen (2026-12-29): eine Anfrage je weitergeleiteter Nachricht
  nachricht: { einzeln: 30, alle: 1000 },
  // Sprechen im Kalender, freie Sätze von Claude gedeutet (2026-12-30): eine Anfrage je Satz, der offen blieb
  sprache: { einzeln: 60, alle: 1500 },
  // Dauer mit Claude schätzen (2026-12-30): höchstens eine Anfrage je neuer Aufgabe, nach einer Pause beim Tippen
  dauer: { einzeln: 60, alle: 1500 },
  weiterposten: { einzeln: 60, alle: 1500 },
  kalender: { einzeln: 60, alle: 1500 },
  'kalender-abo': { einzeln: 300, alle: 5000, jeAbo: 30 },
  'videos-hochladen': { einzeln: 30, alle: 600 },
  'videos-abspielen': { einzeln: 300, alle: 5000 },
  // Ohne Notbremse (2026-12-28): Ein angehaltener Lauf ließe Fotos eines privat gewordenen Posts öffentlich liegen
  'fotos-aufraeumen': { einzeln: 60, alle: null },
  'visitenkarte-mail': { einzeln: 20, alle: 300 },
  'konto-ohne-mail': { einzeln: 10, alle: 200 },
  // Notfall in Digital Detox (2026-12-30): Anmelden, Koppeln, Bitten, Nachsehen, ob freigegeben ist
  // Digital Detox (2026-12-30): Nachsehen alle 10 s in Unterhaltung und Notfall, oft zwei Geräte am selben WLAN.
  // 60 sperrte im Simulator nach 2,5 Minuten Freigeben und Nachrichten aus; Schreiben und Bitten haben eigene Grenzen.
  detox: { einzeln: 600, alle: 6000 },
  download: { einzeln: 20, alle: 1000 },
  // Wünsche von kiezcoins.de mit Screenshots (2026-12-30): ohne Anmeldung, je Anschluss wenige, Speicher kostet
  wunsch: { einzeln: 5, alle: 100 },
  'linkedin-anmeldung': { einzeln: 20, alle: 500 },
  'meta-anmeldung': { einzeln: 20, alle: 500 },
} as const;

export type Bereich = keyof typeof GRENZEN;

/** Die beiden Regeln eines Bereichs: je Merkmal (Konto-ID oder Fingerabdruck des Anschlusses) und für alle */
export function regeln(bereich: Bereich, merkmal: string): Regel[] {
  const g: { einzeln: number; alle: number | null } = GRENZEN[bereich];
  const liste = [{ k: `${bereich}:${merkmal}`, n: g.einzeln, s: ZEHN_MINUTEN }];
  if (g.alle !== null) liste.push({ k: `${bereich}:alle`, n: g.alle, s: STUNDE });
  return liste;
}

const encoder = new TextEncoder();

async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Der Internetanschluss der Anfrage. Cloudflare setzt `cf-connecting-ip` selbst, die Anfrage kann es nicht vorgeben
 * (geprüft 28.12.2026 in den Logs: bei allen Aufrufen gesetzt und gleich `x-real-ip`). `x-forwarded-for` dagegen
 * übernimmt den ersten Eintrag aus der Anfrage, ein Skript kann sich damit jedes Mal als neuer Anschluss ausgeben.
 */
export function anschlussVon(req: Request): string {
  return (req.headers.get('cf-connecting-ip') ?? req.headers.get('x-real-ip') ?? '').trim() || 'unbekannt';
}

/** Fingerabdruck des Anschlusses: SHA-256 mit geheimem Zusatz, die Adresse selbst wird nirgends gespeichert */
export async function anschluss(req: Request, zweck = 'grenze'): Promise<string> {
  const pepper = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  return (await sha256(`${pepper}:${zweck}:${anschlussVon(req)}`)).slice(0, 32);
}

/**
 * Zählt den Aufruf bei allen Regeln und sagt, ob er durchgeht. `admin` braucht den Dienstschlüssel. Störung beim
 * Zählen oder Datenbankfunktion noch nicht eingespielt: durchlassen und im Log melden, damit eine Störung niemanden
 * aussperrt.
 */
/**
 * Angehalten: `alle` sagt, ob die Notbremse für alle griff (dann liegt es bei uns, nicht an der Person), `warten`, wie
 * viele Sekunden es bis zum nächsten Fenster dauert. Die Fenster sind fest (10:00 bis 10:10), das lässt sich ausrechnen.
 */
export type Halt = { alle: boolean; warten: number };

/** Zählt einen Aufruf. `null`: geht durch (auch, wenn die Zählung scheitert). Sonst der Grund zum Anhalten. */
export async function grenze(admin: SupabaseClient, regeln: Regel[]): Promise<Halt | null> {
  const { data, error } = await admin.rpc('aufruf_pruefen', { p_regeln: regeln });
  if (error) {
    console.warn('grenze: nicht gezählt', error.code, error.message);
    return null;
  }
  if (data === 'ok') return null;
  console.warn('grenze erreicht', data);
  const alle = String(data).endsWith('(alle)');
  // Längstes Fenster der Regeln, die greifen konnten (bei `alle` die Notbremse, sonst die übrigen)
  const fenster = Math.max(...regeln.filter((r) => r.k.endsWith(':alle') === alle).map((r) => r.s), ZEHN_MINUTEN);
  const jetzt = Math.floor(Date.now() / 1000);
  return { alle, warten: fenster - (jetzt % fenster) };
}

/** Antwort bei erreichter Grenze, mit dem Hinweis, wann es wieder geht */
/**
 * Antwort für die App: 429, `rate_limit`, wie lange (`warten`, Sekunden) und ob es an der Notbremse für alle lag
 * (`alle`). Die App sagt daraus, wann es weitergeht (src/data/remote/mapping.ts, `grenzeText`).
 */
export function zuViele(headers: Record<string, string>, halt: Halt): Response {
  return new Response(JSON.stringify({ error: 'rate_limit', warten: halt.warten, alle: halt.alle }), {
    status: 429,
    headers: { ...headers, 'Content-Type': 'application/json', 'Retry-After': String(halt.warten) },
  });
}

/**
 * Für Adressen, die der Browser selbst öffnet (Rückweg von LinkedIn und Meta): eine lesbare Seite statt JSON. Dort ist
 * nicht bekannt, wohin es zurückgeht, die Abfrage käme erst nach der Grenze.
 */
export function zuVieleSeite(halt: Halt): Response {
  const minuten = Math.max(1, Math.ceil(halt.warten / 60));
  const wann = minuten === 1 ? 'in einer Minute' : `in ${minuten} Minuten`;
  const satz = halt.alle
    ? 'Gerade kommen bei uns zu viele Anfragen auf einmal an. Das liegt bei uns, nicht an Dir.'
    : 'Von Deinem Internetanschluss kamen gerade sehr viele Anfragen.';
  const html = `<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>KiezCoins</title><body style="font-family:system-ui,sans-serif;max-width:32rem;margin:3rem auto;padding:0 1rem;line-height:1.5"><p>${satz} Du kannst Dich ${wann} in der App wieder verbinden. Dieses Fenster kannst Du schließen.</p></body></html>`;
  return new Response(html, {
    status: 429,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Retry-After': String(halt.warten) },
  });
}

/** Vergleich in konstanter Zeit, damit die Antwortzeit nichts über den Schlüssel verrät */
async function gleich(a: string, b: string): Promise<boolean> {
  const [x, y] = await Promise.all([sha256(a), sha256(b)]);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}

let schluessel: Promise<string | null> | null = null;

/**
 * Kommt die Anfrage von der Datenbank selbst? Der Schlüssel liegt in Supabase Vault (`interner_aufruf`) und wird je
 * Instanz der Function einmal geholt. Ohne eingespielte Migration gibt es ihn noch nicht: dann `null`, und die
 * Function entscheidet, wie bisher weiterzumachen (Übergang, bis Maria die Migration eingespielt hat).
 */
export async function istIntern(req: Request, admin: SupabaseClient): Promise<boolean | null> {
  schluessel ??= Promise.resolve(admin.rpc('intern_schluessel')).then(({ data, error }) => {
    // Nur „Funktion gibt es nicht“ heißt Übergang; jede andere Störung sperrt, beim nächsten Aufruf neu versuchen
    if (error) {
      console.warn('intern: kein Schlüssel', error.code, error.message);
      schluessel = null;
      return error.code === 'PGRST202' ? null : '';
    }
    return typeof data === 'string' && data.length >= 32 ? data : '';
  });
  const soll = await schluessel;
  if (soll === null) return null;
  if (!soll) return false;
  const ist = req.headers.get('x-kiez-intern') ?? '';
  return ist.length > 0 && (await gleich(ist, soll));
}
