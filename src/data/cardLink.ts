import AsyncStorage from '@react-native-async-storage/async-storage';

import { supabase } from '@kiezcoins/daten/lib/supabase';
import { cleanCardKey } from './cardOnly.mjs';

/**
 * Link zur Digitalen Visitenkarte öffnen (Maria Arkadieff, 09.12.2026, Migration 20261209000900): Alles zeigt ein
 * frischer Link nur dem ersten Gerät, das ihn öffnet, 2 Stunden lang. Die Datenbank bindet den Link beim ersten Öffnen
 * an eine zufällige Kennung dieses Geräts (card_link_open). Sie erzeugt die Kennung selbst; die App behält sie hier und
 * schickt sie danach mit, auch beim Lesen der Angaben (public_team_card, showcase_card_fields).
 *
 * - `alles`: Dieses Gerät sieht alles (erstes Gerät in den 2 Stunden oder aus seiner Rolle heraus).
 * - `abgelaufen`: Der Link ist älter als 2 Stunden.
 * - `anderes_geraet`: Der Link wurde zuerst auf einem anderen Gerät geöffnet.
 * - `state` null: kein 64-stelliger Link, unbekannt, Fehler oder ältere Datenbank. `device` ist dann null, und die
 *   Angaben werden ohne Kennung gelesen wie vor der Migration.
 */
export type CardLinkState = 'alles' | 'abgelaufen' | 'anderes_geraet';
export type OpenedCardLink = { state: CardLinkState | null; device: string | null };

const DEVICE_KEY = 'kiez-geraet';
const NONE: OpenedCardLink = { state: null, device: null };
const isDevice = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);

/** Karte und Hinweis öffnen denselben Link gleichzeitig: einmal fragen, sonst bindet die zweite Anfrage nicht mehr */
const opened = new Map<string, Promise<OpenedCardLink>>();

export function openCardLink(key: string | undefined): Promise<OpenedCardLink> {
  const k = cleanCardKey(key);
  if (!k || k.length !== 64) return Promise.resolve(NONE);
  let pending = opened.get(k);
  if (!pending) {
    pending = open(k);
    opened.set(k, pending);
  }
  return pending;
}

async function open(key: string): Promise<OpenedCardLink> {
  const stored = await AsyncStorage.getItem(DEVICE_KEY).catch(() => null);
  const { data, error } = await supabase.rpc('card_link_open', { p_key: key, p_device: isDevice(stored) ? stored : null });
  const r = data as { state?: unknown; device?: unknown } | null;
  if (error || !r || !isDevice(r.device)) {
    opened.delete(key);
    return NONE;
  }
  if (r.device !== stored) await AsyncStorage.setItem(DEVICE_KEY, r.device).catch(() => undefined);
  const state = r.state === 'alles' || r.state === 'abgelaufen' || r.state === 'anderes_geraet' ? r.state : null;
  return { state, device: r.device };
}

/** Parameter für Abfragen mit Kennung: ohne Kennung (ältere Datenbank) wie vor der Migration */
export const withDevice = <T extends object>(params: T, device: string | null): T & { p_device?: string } =>
  device ? { ...params, p_device: device } : params;

/**
 * Adresse der Kontaktdatei mit der Kennung dieses Geräts (`geraet`), damit die Datei auf dem ersten Gerät in den 2 Std.
 * dieselben Angaben enthält wie die Karte (Maria Arkadieff, 2026-12-09). Ohne Link oder Kennung unverändert.
 */
export async function withDeviceParam(url: string, key: string | undefined): Promise<string> {
  const { device } = await openCardLink(key);
  return device ? `${url}${url.includes('?') ? '&' : '?'}geraet=${device}` : url;
}
