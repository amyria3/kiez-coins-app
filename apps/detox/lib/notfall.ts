import { t } from '@kiezcoins/sprache/texts';

import { readDevice, writeDevice } from './geraet';
import { pushToken } from './push';

/**
 * Notfall (Maria Arkadieff, 2026-12-29): Freigabe der laufenden Sperre durch die Vertrauensperson, ohne sie per Code an
 * die eigene Mail. Server: Edge Function `detox` (supabase/functions/detox), ohne Konto. Der Publishable Key ist öffentlich.
 */
const URL = 'https://aqxzxpxrshizlaqyjplw.supabase.co/functions/v1/detox';
const KEY = 'sb_publishable_WqrL7Y7Wm0l9cq4tHQpjAQ_iooAaNe0';

/**
 * Link für die Vertrauensperson, im QR-Code und zum Teilen (Maria, 2026-12-30: „QR-Code und … Link verschicken“).
 * Universal Link: Mit Detox auf dem iPhone öffnet er die App (apple-app-site-association auf app.kiezcoins.de).
 */
export const inviteLink = (token: string) => `https://app.kiezcoins.de/detox/vertrauen?t=${encodeURIComponent(token)}`;

/** Nachricht für das Teilen-Menü */
export const inviteMessage = (token: string) =>
  [
    t('Ich möchte Apps zu bestimmten Zeiten sperren. Wärst Du meine Vertrauensperson? Im absoluten Notfall würde ich Dich bitten, eine Sperre freizugeben.'),
    '',
    t('Installiere dafür KiezCoins Digital Detox auf Deinem iPhone und öffne dann diesen Link:'),
    inviteLink(token),
    '',
    t('Der Link gilt 7 Tage.'),
  ].join('\n');

export class NotfallError extends Error {
  constructor(public code: string, public status: number) {
    super(code);
  }
}

async function call<T>(body: Record<string, unknown>): Promise<T> {
  let res: Response;
  try {
    res = await fetch(URL, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: KEY }, body: JSON.stringify(body) });
  } catch {
    throw new NotfallError('netz', 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new NotfallError(data?.error ?? 'server', res.status);
  return data as T;
}

type Device = { geraet: string; geheimnis: string };
let cached: Device | null = null;

async function device(): Promise<Device> {
  if (cached) return cached;
  const stored = await readDevice();
  if (stored) return (cached = JSON.parse(stored) as Device);
  const fresh = await call<Device>({ aktion: 'anmelden' });
  await writeDevice(JSON.stringify(fresh));
  return (cached = fresh);
}

/** Ob das Gerät schon beim Server bekannt ist. Erst dann lohnt die Frage nach der Vertrauensperson. */
export async function knownDevice(): Promise<boolean> {
  return !!(cached || (await readDevice()));
}

async function act<T>(aktion: string, rest: Record<string, unknown> = {}): Promise<T> {
  const me = await device();
  return call<T>({ aktion, ...me, ...rest });
}

/** Push-Adresse mitschicken, damit Bitten ankommen. Fragt nach der Erlaubnis nur, wenn `ask`. */
export async function registerPush(ask: boolean): Promise<boolean> {
  const token = await pushToken(ask);
  if (!token) return false;
  await act('push', { token });
  return true;
}

/**
 * Schlüssel, mit dem der Kalender Detox nach geänderten Tageszeiten weckt (Aktion `wecken`). Taugt nur dafür.
 * Meldet das Gerät beim Server an, falls es noch nicht bekannt ist.
 */
export async function wakeKey(): Promise<{ device: string; key: string }> {
  const me = await device();
  const { schluessel } = await call<{ schluessel: string }>({ aktion: 'weckschluessel', ...me });
  return { device: me.geraet, key: schluessel };
}

export const invite = (name: string) => act<{ token: string }>('einladen', { name });
export const accept = (token: string) => act<{ ok: true }>('annehmen', { token });
export type Person = { person: string; name: string };
export const state = () => act<{ vertrauensperson: boolean; vertraut: Person[] }>('stand');
export const removeTrust = () => act<{ ok: true }>('loesen');
export const ask = (plan: string, mail?: string) => act<{ id: string; via: 'vertrauen' | 'mail' }>('bitten', { plan, mail });
export const checkCode = (id: string, code: string) => act<{ status: string }>('code', { id, code });
export const status = (id: string) => act<{ status: 'offen' | 'frei' | 'abgelehnt' | 'abgelaufen' }>('status', { id });
export const openRequests = () => act<{ bitten: { id: string; person: string; name: string; plan: string; seit: string }[] }>('offen');
export type Message = { id: string; eigene: boolean; text: string; zeit: string };
/** Unterhaltung mit der Vertrauensperson, oder mit `mit` die mit einer Person, deren Vertrauensperson man ist */
export const messages = (mit?: string) => act<{ nachrichten: Message[] }>('nachrichten', { mit });
export const write = (text: string, mit?: string) => act<{ ok: true }>('schreiben', { text, mit });
export const answer = (id: string, ja: boolean) => act<{ ok: true }>('antworten', { id, ja });

/** Fehler als Satz für einen Dialog */
export function errorText(e: unknown): string {
  const code = e instanceof NotfallError ? e.code : 'server';
  switch (code) {
    case 'netz':
      return t('Keine Verbindung. Prüfe Dein Internet und versuche es noch mal.');
    case 'abgelaufen':
      return t('Der Link oder Code gilt nicht mehr. Lass Dir einen neuen geben.');
    case 'selbst':
      return t('Das ist Dein eigener Link. Öffne ihn auf dem iPhone Deiner Vertrauensperson.');
    case 'mail':
      return t('An diese Adresse ging keine Mail. Bitte prüfe sie.');
    case 'code':
      return t('Der Code stimmt nicht.');
    case 'rate_limit':
      return t('Gerade kamen zu viele Anfragen. Versuche es in ein paar Minuten noch mal.');
    case 'off':
      return t('Der Notfall ist gerade abgeschaltet. Versuche es später noch mal.');
  }
  return t('Das ging nicht. Das liegt bei uns, nicht an Dir.');
}
