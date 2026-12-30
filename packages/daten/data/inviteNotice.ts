/**
 * Meldung zu einem Einladungslink für eine Gruppe (Daria, 02.12.2026: „knapp aber sachlich“).
 * Sie setzt sich vom Ton des Käptns ab: kein „Ahoi“, keine Ausschmückung, nur was gilt und was als Nächstes passiert.
 * Fehler nennen immer den Grund (Daria, 02.12.2026: nie „Versuche es noch mal“ ohne Grund).
 *
 * `where`: auf der Startseite (`welcome`, noch nicht angemeldet) oder auf „Gruppe beitreten“ (`join`).
 * `kind`: Gruppe in KiezCoins oder gemeinsamer Kalender (`calendar`, „Kalender beitreten“ im Kalender, 2026-12-30). Im
 * Kalender heißt die Gruppe „Kalender“; `welcome` ist dort „Kalender beitreten“ ohne Anmeldung.
 * Gibt Vorlage und Platzhalter zurück; die Übersetzung macht `t()` an der Stelle, die sie zeigt.
 */

import type { GroupInvitePreview } from './groupInvite';

/** Abrufgrenze je Internetanschluss, wie `public.invite_codes_per_hour()` in der Datenbank (Daria, 09.12.2026). */
export const INVITE_CODES_PER_HOUR = 6;

export type InviteNotice = { variant: 'info' | 'warning'; text: string; params?: Record<string, string>; usable: boolean };

export function inviteNotice(preview: GroupInvitePreview, where: 'welcome' | 'join', maxMembers: number, kind: 'group' | 'calendar' = 'group'): InviteNotice {
  if (kind === 'calendar') return calendarNotice(preview, where, maxMembers);
  const next = where === 'welcome' ? ' Nach der Anmeldung trittst Du ihr direkt bei.' : '';
  if (preview.state === 'unknown') {
    return {
      variant: 'warning',
      usable: false,
      text: 'Diesen Einladungscode gibt es nicht. Entweder wurde die Gruppe gelöscht oder im Link fehlt ein Zeichen. Bitte die Person, die Dich eingeladen hat, um einen neuen Link.',
    };
  }
  if (preview.state === 'limited') {
    // Die Einladung bleibt gemerkt: Nach einer Stunde lässt sich der Code wieder prüfen
    return {
      variant: 'warning',
      usable: true,
      text: 'Von Deinem Internetanschluss aus wurden in der letzten Stunde schon {anzahl} verschiedene Einladungscodes geprüft. Mehr lässt KiezCoins nicht zu, damit niemand Codes erraten kann. Spätestens in einer Stunde geht es wieder.',
      params: { anzahl: String(INVITE_CODES_PER_HOUR) },
    };
  }
  if (preview.state === 'unavailable') {
    // Name unbekannt (keine Verbindung): ohne Namen, die Einladung bleibt gültig
    return { variant: 'info', usable: true, text: `Du bist in eine Gruppe eingeladen.${next}` };
  }
  // Konspirative Gruppe: Den Namen sieht man erst nach dem Beitritt (Daria, 09.12.2026)
  if (preview.name === null) {
    if (preview.full && !preview.member) {
      return {
        variant: 'warning',
        usable: false,
        text: 'Du bist in eine Gruppe eingeladen, aber sie ist voll. Eine Gruppe hat höchstens {max} Mitglieder. Sobald jemand austritt, funktioniert der Link wieder.',
        params: { max: String(maxMembers) },
      };
    }
    return { variant: 'info', usable: true, text: `Du bist in eine Gruppe eingeladen. Ihren Namen siehst Du nach dem Beitritt.${next}` };
  }
  if (preview.full && !preview.member) {
    return {
      variant: 'warning',
      usable: false,
      text: 'Du bist in die Gruppe „{name}“ eingeladen, aber sie ist voll. Eine Gruppe hat höchstens {max} Mitglieder. Sobald jemand austritt, funktioniert der Link wieder.',
      params: { name: preview.name, max: String(maxMembers) },
    };
  }
  return { variant: 'info', usable: true, text: `Du bist in die Gruppe „{name}“ eingeladen.${next}`, params: { name: preview.name } };
}

/** Dieselben Fälle für einen gemeinsamen Kalender. Die Abrufgrenze nennt denselben Grund wie bei Gruppen. */
function calendarNotice(preview: GroupInvitePreview, where: 'welcome' | 'join', maxMembers: number): InviteNotice {
  const next = where === 'welcome' ? ' Nach der Anmeldung trittst Du dem Kalender direkt bei.' : '';
  if (preview.state === 'unknown') {
    return {
      variant: 'warning',
      usable: false,
      text: 'Diesen Einladungscode gibt es nicht. Entweder wurde der Kalender gelöscht oder im Link fehlt ein Zeichen. Bitte die Person, die Dich eingeladen hat, um einen neuen Link.',
    };
  }
  if (preview.state === 'limited') return inviteNotice(preview, where, maxMembers);
  if (preview.state === 'unavailable') return { variant: 'info', usable: true, text: `Du bist in einen gemeinsamen Kalender eingeladen.${next}` };
  if (preview.full && !preview.member) {
    return {
      variant: 'warning',
      usable: false,
      text: preview.name === null
        ? 'Der gemeinsame Kalender ist voll. Ein gemeinsamer Kalender hat höchstens {max} Mitglieder. Sobald jemand austritt, funktioniert der Link wieder.'
        : 'Der gemeinsame Kalender „{name}“ ist voll. Ein gemeinsamer Kalender hat höchstens {max} Mitglieder. Sobald jemand austritt, funktioniert der Link wieder.',
      params: preview.name === null ? { max: String(maxMembers) } : { name: preview.name, max: String(maxMembers) },
    };
  }
  if (preview.name === null) {
    return { variant: 'info', usable: true, text: `Du bist in einen gemeinsamen Kalender eingeladen. Seinen Namen siehst Du nach dem Beitritt.${next}` };
  }
  return { variant: 'info', usable: true, text: `Du bist in den gemeinsamen Kalender „{name}“ eingeladen.${next}`, params: { name: preview.name } };
}
