// Antwort einer Edge Function bei erreichter Aufrufgrenze (2026-12-28, supabase/functions/_shared/grenze.ts):
// Status 429, `{ error: 'rate_limit', warten: Sekunden, alle: Notbremse für alle }`. Hier entsteht der Satz dazu.
//
// Regel (Maria Arkadieff, 2026-12-02): Liegt es bei uns, steht dort nie „Versuche es noch mal“. Bei einer Grenze hilft
// aber Warten, also sagt der Satz, wie lange. Hat die Person selbst sehr oft aufgerufen, steht das da; griff die
// Notbremse für alle, liegt es bei uns.
import { t } from '@kiezcoins/sprache/texts';

export type Grenze = { warten: number; alle: boolean };

/** Antwort einer Edge Function lesen, auch bei 4xx und 5xx (dort steckt sie im Fehler). Nur einmal je Antwort aufrufen. */
export async function antwortVon<T extends object>(error: unknown, data: T | null | undefined): Promise<(T & { error?: string }) | null> {
  if (data) return data as T & { error?: string };
  const context = (error as { context?: Response } | null)?.context;
  if (!context || typeof context.json !== 'function') return null;
  return (await context.json().catch(() => null)) as (T & { error?: string }) | null;
}

/** Grenze aus einer gelesenen Antwort, sonst null */
export function grenzeAus(body: unknown): Grenze | null {
  const b = body as { error?: unknown; warten?: unknown; alle?: unknown } | null;
  if (b?.error !== 'rate_limit') return null;
  const warten = typeof b.warten === 'number' && b.warten > 0 ? b.warten : 600;
  return { warten, alle: b.alle === true };
}

/** Minuten bis zum nächsten Fenster, aufgerundet, mindestens 1 */
export const grenzeMinuten = (g: Grenze) => Math.max(1, Math.ceil(g.warten / 60));

/** Der Satz zur Grenze. `selbst`: was die Person gerade sehr oft getan hat, z. B. „Du hast gerade sehr oft weitergepostet.“ */
export function grenzeText(g: Grenze, selbst?: string): string {
  const wann = t('In {n, plural, one {einer Minute} other {# Minuten}} geht es weiter.', { n: grenzeMinuten(g) });
  if (g.alle) return `${t('Gerade kommen bei uns zu viele Anfragen auf einmal an. Das liegt bei uns, nicht an Dir.')} ${wann}`;
  return `${selbst ?? t('Das war gerade sehr oft hintereinander.')} ${wann}`;
}

// Für Stellen, die nur einen Code weiterreichen (Mails der Visitenkarte): die zuletzt gemeldete Grenze
let letzte: Grenze | null = null;
/** Grenze aus der Antwort lesen und für `letzteGrenzeText` merken */
export function merkeGrenze(body: unknown): Grenze | null {
  const g = grenzeAus(body);
  if (g) letzte = g;
  return g;
}
/** Satz zur zuletzt gemeldeten Grenze */
export const letzteGrenzeText = (selbst?: string) => grenzeText(letzte ?? { warten: 600, alle: false }, selbst);
