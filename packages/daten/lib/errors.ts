import { Alert } from 'react-native';

import { t } from '@kiezcoins/sprache/texts';

/**
 * Fehler, dessen Text schon für die Person formuliert ist (aus `errorText`). `errorText` gibt ihn unverändert
 * weiter, statt ihn noch einmal als unbekannten Fehler einzupacken.
 */
export class ShownError extends Error {}

/** Technischer Grund eines Fehlers, z. B. „42501: new row violates row-level security policy …“. Leer, wenn keiner da ist. */
export function errorDetail(error: unknown): string {
  const e = error as { message?: string; code?: string; details?: string } | null;
  return [e?.code, e?.message, e?.details].filter(Boolean).join(': ').slice(0, 200);
}

/** Technischer Grund klein unter dem Satz, damit sich die Ursache finden lässt (Daria, 30.10.2026) */
function withDetail(sentence: string, e: unknown) {
  const detail = errorDetail(e);
  return detail ? `${sentence}\n\n(${detail})` : sentence;
}

/**
 * Ein Schalter oder eine Wahl ist nicht gespeichert (Maria Arkadieff, 2026-12-30: „Oh no! Deine Entscheidung konnte
 * nicht gespeichert werden.“). Der technische Grund steht klein darunter, wenn einer da ist. Den Schalter auf den
 * gespeicherten Stand zurückzusetzen ist Sache der Seite.
 */
export function alertChoiceNotSaved(error?: unknown): void {
  Alert.alert(t('Oh no!'), withDetail(t('Deine Entscheidung konnte nicht gespeichert werden.'), error));
}

/**
 * Fehler aus Supabase als Satz, den man der Person zeigen kann. Außer bei eigenen Meldungen der Datenbank
 * (P0001) und bekannten Fällen hängt der technische Grund klein darunter, auch bei fehlenden Rechten.
 */
export function errorText(error: unknown): string {
  if (error instanceof ShownError) return error.message;
  const e = error as { message?: string; hint?: string; code?: string; details?: string } | null;
  if (e?.hint === 'invalid_transition') {
    return t('Das geht gerade nicht mehr. Jemand war schneller oder der Stand hat sich geändert. Die Seite wird neu geladen.');
  }
  // Tagesgrenze für Posts (Maria Arkadieff, 22.12.2026, Migration 20261222000400): 10 stehende Posts am Tag, seit
  // 23.12.2026 dazu 10 gelöschte (Migration 20261223001000)
  if (e?.hint === 'daily_limit') return t('Du hast heute schon 10 Posts angelegt. Morgen geht es weiter.');
  if (e?.hint === 'daily_limit_deleted') return t('Du hast heute schon 20 Posts angelegt, gelöschte zählen mit. Morgen geht es weiter.');
  if (e?.code === 'P0001' && e.message) return t(e.message);
  // Doppelter Eintrag: nur beim Decknamen ein eigener Satz, sonst der allgemeine Fehler
  if (e?.code === '23505' && /profiles_handle_unique/.test(e.message ?? '')) {
    return t('Diesen Decknamen gibt es schon. Suche Dir bitte einen anderen aus.');
  }
  // Fehlende Rechte: Policy (RLS) oder Spaltenrecht. Der Grund steht darunter, z. B. welche Tabelle.
  // Die Frage nach dem Kiez nur bei Challenges, denn nur dort hängt das Recht am Kiez.
  if (e?.code === '42501') {
    const sentence = /challenges/.test(e.message ?? '')
      ? t('Das darfst Du gerade nicht. Hast Du schon Deinen Kiez festgelegt?')
      : t('Das darfst Du gerade nicht.');
    return withDetail(sentence, e);
  }
  if (/fetch|network/i.test(e?.message ?? '')) return t('Keine Verbindung. Prüfe Dein Internet und versuche es noch mal.');
  // Unbekannter Fehler: liegt bei uns, nicht bei der Person. Kein „Versuche es noch mal“, sonst lädt sie zwanzigmal
  // (Daria, 2026-12-02). Der technische Grund steht darunter.
  return withDetail(t('Da ist bei uns etwas schiefgegangen. Der Grund steht darunter.'), e);
}
