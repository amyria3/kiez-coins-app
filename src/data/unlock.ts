import { useEffect, useState } from 'react';

import { supabase } from '@kiezcoins/daten/lib/supabase';
import { isModerator } from './remote';
import { useStore } from './store';

/**
 * Feature-Freischaltung (Daria, 2026-11-10): Jede Funktion außerhalb des Kerns hat hier einen Schlüssel und ist an oder
 * aus. Ob sie für die angemeldete Person an ist, entscheidet die Datenbank (`public.feature_an`, Migration
 * 20261110001100): Moderatorinnen, Freischaltung für die Person, für eine ihrer Gruppen oder einen Verein, sonst der
 * Standard der Funktion. Neue Funktion: Schlüssel hier eintragen, dieselbe Zeile in `public.features` einfügen und
 * in der App `useFeature('schluessel')` abfragen.
 *
 * Unabhängig davon blendet jede Person Funktionen unter „Dein Konto › Funktionen“ für sich aus (`features.ts`).
 * Freigeschaltet heißt: Die Person darf die Funktion haben. Ausgeblendet heißt: Sie will sie gerade nicht sehen.
 */
export type FeatureKey =
  | 'routine'
  | 'kalender'
  | 'schaufenster'
  | 'schaufenster_posten'
  | 'schaufenster_mehr'
  | 'schaufenster_suche'
  | 'schaufenster_bezahlen'
  | 'weiterposten'
  | 'bildkommentare'
  | 'ohne_wasserzeichen'
  | 'weiterposten_rahmen'
  | 'weiterposten_ohne_logo'
  | 'weiterposten_meta_anmeldung'
  | 'raetsel'
  | 'sticker'
  | 'kater_ki'
  | 'gesicht'
  | 'videos';

/**
 * Standard, solange die Datenbank nichts liefert (offline). Muss zu `public.features.default_on`
 * passen. Moderatorinnen haben immer alles an.
 */
export const FEATURE_DEFAULTS: Record<FeatureKey, { name: string; defaultOn: boolean }> = {
  routine: { name: 'Routine', defaultOn: true }, // für alle (Daria, 2026-11-10)
  kalender: { name: 'Kalender', defaultOn: true }, // für alle (Daria, 2026-11-10)
  schaufenster: { name: 'Schaufenster', defaultOn: true }, // für alle (Daria, 2026-11-10)
  // Hängen an der Gruppe, nicht an der Person (public.gruppen_feature, Migration 20261110001600); für alle an (Daria, 2026-11-10)
  schaufenster_posten: { name: 'Im Schaufenster posten', defaultOn: true },
  schaufenster_mehr: { name: 'Mehr Posts im Schaufenster', defaultOn: true },
  // Suchfeld im Kiez- und Überall-Feed, findet öffentliche Schaufenster; für alle an (Daria, 2026-11-13)
  schaufenster_suche: { name: 'Schaufenster suchen', defaultOn: true },
  // Zahlungslinks von Stripe, SumUp oder PayPal im Schaufenster; für alle an (Daria, 2026-11-23)
  schaufenster_bezahlen: { name: 'Zahlungslinks im Schaufenster', defaultOn: true },
  weiterposten: { name: 'Weiterposten', defaultOn: true }, // für alle (Daria, 2026-11-09)
  bildkommentare: { name: 'Bildkommentare', defaultOn: true }, // für alle (Daria, 2026-11-10)
  // Bildpost teilen ohne Wasserzeichen und, wer das darf, auch ganz ohne Rahmen; im Moment für alle (Daria, 2026-11-10)
  ohne_wasserzeichen: { name: 'Wasserzeichen und Rahmen entfernen', defaultOn: true },
  // Weiterposten mit weißem Rahmen und Namen, für alle (Daria, 2026-11-13)
  weiterposten_rahmen: { name: 'Weiterposten mit Rahmen', defaultOn: true },
  // Logo aus dem Rahmen entfernen: eigene Funktion, im Moment wie alle bezahlten Funktionen für alle an (Daria,
  // 2026-11-13). Später sperren: default_on in public.features auf false
  weiterposten_ohne_logo: { name: 'Logo im Rahmen entfernen', defaultOn: true },
  // Facebook und Instagram per Anmeldung bei Meta verbinden statt mit Token (Maria Arkadieff, 2026-12-21). Aus, bis
  // Meta die KiezCoins-App geprüft hat; Moderatorinnen haben es immer an. Danach default_on in public.features auf true.
  // Seit 2026-12-22 wirkt es nur bei Facebook: Instagram verbindet mit Token, bis `meta-anmeldung` „Unified login“ kann.
  weiterposten_meta_anmeldung: { name: 'Mit Facebook und Instagram anmelden', defaultOn: false },
  // Bild oder Text als Rätsel posten, für alle (Daria, 2026-12-10)
  raetsel: { name: 'Rätsel', defaultOn: true },
  // Eigene Sticker-Kollektionen, Sticker auf das Foto eigener Posts; für alle an (Maria Arkadieff, 2026-12-10)
  sticker: { name: 'Eigene Sticker', defaultOn: true },
  // Dem Kater in „Meine Struktur“ schreiben, er ändert Aufgaben und Termine; für alle an (Maria Arkadieff, 2026-12-22)
  kater_ki: { name: 'KI-Kater', defaultOn: true },
  // „Gesicht zeigen“ im Gespräch mit dem Kater: Erkennung auf dem Gerät, nur der Ausdruck geht ans Modell; freigeschaltet
  // für alle, eingeschaltet erst mit Einwilligung der Person (Maria Arkadieff, 2026-12-22)
  gesicht: { name: 'Gesicht zeigen', defaultOn: true },
  // Bis zu zwei Videos je Post, 7 Tage abspielbar (Maria Arkadieff, 2026-12-22). Für alle an über die Zeile in
  // public.features (Migration 20261222000600_videos); ohne die Zeile aus, denn ohne Spalte und Speicher geht nichts
  videos: { name: 'Videos in Posts', defaultOn: false },
};

type FeatureMap = Partial<Record<FeatureKey, boolean>>;

/** Stand pro Person und Gruppe (`''` = ohne Gruppe), einmal pro Sitzung geladen */
const cache = new Map<string, FeatureMap>();
const pending = new Map<string, Promise<FeatureMap>>();
const cacheKey = (userId: string, groupId?: string) => `${userId}:${groupId ?? ''}`;

async function fetchFeatures(groupId?: string): Promise<FeatureMap> {
  const { data, error } = await supabase.rpc('meine_features', groupId ? { p_group_id: groupId } : {});
  if (!error && data && typeof data === 'object') return data as FeatureMap;
  // Offline: wie vorher, Moderatorinnen alles, sonst der Standard
  const moderator = await isModerator().catch(() => false);
  const fallback: FeatureMap = {};
  (Object.keys(FEATURE_DEFAULTS) as FeatureKey[]).forEach((k) => (fallback[k] = moderator || FEATURE_DEFAULTS[k].defaultOn));
  return fallback;
}

function loadFeatures(userId: string, groupId?: string): Promise<FeatureMap> {
  const key = cacheKey(userId, groupId);
  const known = cache.get(key);
  if (known) return Promise.resolve(known);
  let running = pending.get(key);
  if (!running) {
    running = fetchFeatures(groupId)
      .then((map) => {
        cache.set(key, map);
        return map;
      })
      .finally(() => pending.delete(key));
    pending.set(key, running);
  }
  return running;
}

/**
 * Ist die Funktion für die angemeldete Person an? Mit `groupId` zählt die Freischaltung genau dieser Gruppe
 * (z. B. Schaufenster auf der Gruppenseite). Nur mit echten Daten; in der Demo gilt der Standard.
 */
export function useFeature(feature: FeatureKey, groupId?: string): boolean {
  const { mode, currentUserId } = useStore();
  const live = mode === 'live' && !!currentUserId;
  const [map, setMap] = useState<FeatureMap | undefined>(() =>
    live ? cache.get(cacheKey(currentUserId, groupId)) : undefined,
  );
  useEffect(() => {
    if (!live) return;
    let active = true;
    loadFeatures(currentUserId, groupId).then((m) => active && setMap(m));
    return () => {
      active = false;
    };
  }, [live, currentUserId, groupId]);
  if (!live) return FEATURE_DEFAULTS[feature].defaultOn;
  // Während des Ladens und für Schlüssel ohne Zeile in `public.features` der Standard. So bleibt eine neue Funktion
  // aus, bis ihre Migration die Zeile anlegt (Videos, 2026-12-22)
  if (!map) return FEATURE_DEFAULTS[feature].defaultOn;
  return map[feature] ?? FEATURE_DEFAULTS[feature].defaultOn;
}
