import { t } from '@kiezcoins/sprache/texts';

import { readDevice, writeDevice } from './geraet';
import { pushToken } from './push';

/**
 * Notfall (Maria Arkadieff, 2026-12-29): Freigabe der laufenden Sperre durch die Vertrauensperson, ohne sie per Code an
 * die eigene Mail. Server: Edge Function `detox` (supabase/functions/detox), ohne Konto. Der Publishable Key ist öffentlich.
 */
const URL = 'https://aqxzxpxrshizlaqyjplw.supabase.co/functions/v1/detox';
const KEY = 'sb_publishable_WqrL7Y7Wm0l9cq4tHQpjAQ_iooAaNe0';

/** Inhalt des QR-Codes für die Vertrauensperson (Kopplung per QR, Maria 2026-12-29). Die Kamera öffnet damit Detox. */
export const inviteLink = (token: string) => `kiezcoinsdetox:///vertrauen?t=${encodeURIComponent(token)}`;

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

export const invite = (name: string) => act<{ token: string }>('einladen', { name });
export const accept = (token: string) => act<{ ok: true }>('annehmen', { token });
export const state = () => act<{ vertrauensperson: boolean; vertraut: string[] }>('stand');
export const removeTrust = () => act<{ ok: true }>('loesen');
export const ask = (plan: string, mail?: string) => act<{ id: string; via: 'vertrauen' | 'mail' }>('bitten', { plan, mail });
export const checkCode = (id: string, code: string) => act<{ status: string }>('code', { id, code });
export const status = (id: string) => act<{ status: 'offen' | 'frei' | 'abgelehnt' | 'abgelaufen' }>('status', { id });
export const openRequests = () => act<{ bitten: { id: string; name: string; plan: string; seit: string }[] }>('offen');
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
