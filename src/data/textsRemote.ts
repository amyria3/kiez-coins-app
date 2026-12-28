import AsyncStorage from '@react-native-async-storage/async-storage';

import { supabase } from '@kiezcoins/daten/lib/supabase';
import { otherLanguages, setTextOverrides, type TextRow } from '@kiezcoins/sprache/texts';

/**
 * Geänderte Texte aus Supabase (Tabelle `app_texts`) laden und an `packages/sprache/texts.ts` geben.
 *
 * Stand 28.12.2026: Die Texte stehen im Code, die Übersetzungen liegen als Sprachpakete in der App. Aus der Datenbank
 * kommen nur Abweichungen (heute rund 20 Zeilen, 4 kB). `app_texts_stand(bekannt)` vergleicht den Stand auf dem
 * Gerät mit dem der Tabelle und liefert die Zeilen nur, wenn sich etwas geändert hat. Bei jeder Rückkehr in den
 * Vordergrund geht also eine Anfrage von unter 100 Bytes raus statt der ganzen Tabelle.
 *
 * Gehört zur App, nicht ins spätere Sprachpaket: Jede App lädt die Texte selbst und reicht sie herein.
 */

const CACHE_KEY = 'app_texts_v3';
/** Zwischenspeicher bis 28.12.2026: nur Zeilen, ohne Stand. Wird einmal gelesen, damit der erste Start gleich aussieht. */
const OLD_CACHE_KEY = 'app_texts_v2';

type Cached = { stand: string | null; rows: TextRow[] };

let known: string | null = null;
let running: Promise<void> | null = null;

async function readCache(): Promise<Cached | null> {
  try {
    const raw = await AsyncStorage.getItem(CACHE_KEY);
    if (raw) return JSON.parse(raw) as Cached;
    const old = await AsyncStorage.getItem(OLD_CACHE_KEY);
    if (old) {
      AsyncStorage.removeItem(OLD_CACHE_KEY).catch(() => {});
      return { stand: null, rows: JSON.parse(old) as TextRow[] };
    }
  } catch {
    // ohne Speicher geht es mit den Texten im Code weiter
  }
  return null;
}

const differs = (r: TextRow) =>
  (!!r.text?.trim() && r.text.replace(/\s+/g, ' ').trim() !== r.original.replace(/\s+/g, ' ').trim()) ||
  otherLanguages.some((l) => r[l]?.trim());

/**
 * Ersatzweg, solange die Funktion `app_texts_stand` in der Datenbank fehlt: die Tabelle seitenweise lesen
 * (die API gibt höchstens 1.000 Zeilen auf einmal) und auf dem Gerät aussortieren.
 */
async function readTable(): Promise<TextRow[] | null> {
  const rows: TextRow[] = [];
  const PAGE = 1000;
  for (let from = 0; ; from += PAGE) {
    const res = await supabase
      .from('app_texts')
      .select(['original', 'text', ...otherLanguages].join(','))
      .order('original')
      .range(from, from + PAGE - 1);
    if (res.error || !res.data) return null;
    const page = res.data as unknown as TextRow[];
    rows.push(...page.filter(differs));
    if (page.length < PAGE) return rows;
  }
}

async function refresh() {
  if (known === null) {
    const cached = await readCache();
    if (cached) {
      setTextOverrides(cached.rows);
      known = cached.stand;
    }
  }
  try {
    const res = await supabase.rpc('app_texts_stand', { bekannt: known });
    let next: Cached | null = null;
    if (!res.error && res.data && typeof res.data === 'object') {
      const data = res.data as { stand: string; zeilen?: TextRow[] };
      if (!data.zeilen) return; // Stand unverändert
      next = { stand: data.stand, rows: data.zeilen };
    } else if (res.error) {
      const rows = await readTable();
      if (rows) next = { stand: null, rows };
    }
    if (!next) return;
    setTextOverrides(next.rows);
    known = next.stand;
    await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(next));
  } catch {
    // Kein Netz: gespeicherter Stand oder Texte im Code
  }
}

/** Beim Start und wenn die App nach vorn kommt: erst der gespeicherte Stand, dann nur prüfen, ob sich etwas geändert hat. */
export function loadTexts(): Promise<void> {
  running ??= refresh().finally(() => {
    running = null;
  });
  return running;
}

/** Nach dem Speichern im Texte-Editor: Stand vergessen, damit die Änderung sofort ankommt. */
export async function reloadTexts(): Promise<void> {
  await running;
  known = '';
  return loadTexts();
}
