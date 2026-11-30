import { authStorage } from './authStorage';

/**
 * Konten auf diesem Gerät (Daria, 2026-11-30: „Ich möchte zwei Profile in KiezCoins nutzen und ohne PW Eingabe
 * wechseln“). Jedes Konto bleibt ein eigenes Supabase-Konto mit eigener Sitzung; hier liegt je Konto die zuletzt
 * gültige Sitzung, damit der Wechsel ohne neue Anmeldung geht.
 *
 * Sicherheit:
 * - Ein Konto kommt nur nach einer vollen Anmeldung (Passwort oder Code) hierher, nie über einen Link oder Code.
 * - Der Speicher ist derselbe wie für die aktive Sitzung: in der App der geschützte Speicher des Geräts
 *   (authStorage.native.ts), im Web der Browser.
 * - Die aktive Sitzung wird bei jeder Erneuerung mitgeschrieben. Supabase tauscht das Erneuerungs-Token bei jeder
 *   Erneuerung aus; ein veraltetes Token würde beim Wechsel die ganze Sitzung des Kontos beenden.
 * - Abmelden, Löschen und Pausieren entfernen das Konto hier.
 */

const KEY = 'kiezcoins-konten';

/** Höchstens so viele Konten auf einem Gerät */
export const MAX_ACCOUNTS = 5;

export type StoredAccount = {
  userId: string;
  /** Deckname für die Liste; leer, solange das Profil noch nicht geladen ist */
  name: string;
  /** Öffentliche Adresse des Profilbilds */
  avatarUrl?: string;
  accessToken: string;
  refreshToken: string;
  /** Sekunden seit 1970, wie bei Supabase */
  expiresAt?: number;
  /** Zuletzt aktiv, für die Reihenfolge in der Liste */
  usedAt: number;
};

let cache: StoredAccount[] | null = null;
const listeners = new Set<(accounts: StoredAccount[]) => void>();

function publish(next: StoredAccount[]) {
  cache = next;
  listeners.forEach((l) => l(next));
}

export async function readAccounts(): Promise<StoredAccount[]> {
  if (cache) return cache;
  try {
    const raw = await authStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as StoredAccount[]) : [];
    cache = Array.isArray(parsed) ? parsed.filter((a) => a?.userId && a.refreshToken) : [];
  } catch {
    cache = [];
  }
  return cache;
}

async function write(next: StoredAccount[]) {
  publish(next);
  try {
    if (next.length) await authStorage.setItem(KEY, JSON.stringify(next));
    else await authStorage.removeItem(KEY);
  } catch {
    // Ohne Speicher gilt die Liste bis zum Neustart
  }
}

/** Konto anlegen oder aktualisieren. Felder ohne Wert bleiben, wie sie sind. */
export async function upsertAccount(entry: Pick<StoredAccount, 'userId'> & Partial<StoredAccount>): Promise<void> {
  const list = await readAccounts();
  const old = list.find((a) => a.userId === entry.userId);
  if (!old && (!entry.accessToken || !entry.refreshToken)) return;
  const merged: StoredAccount = {
    name: '',
    usedAt: Date.now(),
    ...old,
    ...Object.fromEntries(Object.entries(entry).filter(([, v]) => v !== undefined)),
  } as StoredAccount;
  const next = [merged, ...list.filter((a) => a.userId !== entry.userId)];
  // Mehr als erlaubt: Das am längsten nicht genutzte fällt heraus (Liste nach usedAt, aktuelles zuerst)
  next.sort((a, b) => b.usedAt - a.usedAt);
  await write(next.slice(0, MAX_ACCOUNTS));
}

export async function removeAccount(userId: string): Promise<void> {
  const list = await readAccounts();
  await write(list.filter((a) => a.userId !== userId));
}

export function subscribeAccounts(listener: (accounts: StoredAccount[]) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Aktuelle Liste ohne Warten, `null` vor dem ersten Lesen */
export const accountsNow = () => cache;
