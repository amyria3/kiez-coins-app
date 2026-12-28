/**
 * Adressen, mit denen sich auf diesem Gerät schon jemand angemeldet hat (Maria, 26.12.2026: „Das Wort sollte sich
 * aktualisieren, sobald man weiß, ob die Person ein Konto hat“). Nur im Web und nur als SHA-256 der kleingeschriebenen
 * Adresse, damit im Browser keine Adresse im Klartext liegt. Bewusst keine Abfrage beim Server: Die würde jeder Person
 * verraten, ob zu einer fremden Adresse ein Konto besteht.
 */
import { Platform } from 'react-native';

const KEY = 'kiez-bekannte-adressen';
const MAX = 10;

async function digest(email: string): Promise<string | null> {
  const subtle = typeof globalThis.crypto !== 'undefined' ? globalThis.crypto.subtle : undefined;
  if (!subtle) return null;
  const bytes = await subtle.digest('SHA-256', new TextEncoder().encode(email.trim().toLowerCase()));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
}

function read(): string[] {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return [];
  try {
    const list = JSON.parse(window.localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export async function rememberKnownEmail(email: string | undefined | null): Promise<void> {
  if (!email || Platform.OS !== 'web' || typeof window === 'undefined') return;
  const hash = await digest(email);
  if (!hash) return;
  const list = [hash, ...read().filter((h) => h !== hash)].slice(0, MAX);
  try {
    window.localStorage.setItem(KEY, JSON.stringify(list));
  } catch {}
}

export async function isKnownEmail(email: string): Promise<boolean> {
  const list = read();
  if (!list.length) return false;
  const hash = await digest(email);
  return !!hash && list.includes(hash);
}
