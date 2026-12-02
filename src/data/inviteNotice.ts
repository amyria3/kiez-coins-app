/**
 * Meldung zu einem Einladungslink für eine Gruppe (Daria, 02.12.2026: „knapp aber sachlich“).
 * Sie setzt sich vom Ton des Käptns ab: kein „Ahoi“, keine Ausschmückung, nur was gilt und was als Nächstes passiert.
 * Fehler nennen immer den Grund (Daria, 02.12.2026: nie „Versuche es noch mal“ ohne Grund).
 *
 * `where`: auf der Startseite (`welcome`, noch nicht angemeldet) oder auf „Gruppe beitreten“ (`join`).
 * Gibt Vorlage und Platzhalter zurück; die Übersetzung macht `t()` an der Stelle, die sie zeigt.
 */

import type { GroupInvitePreview } from './remote/friends';

export type InviteNotice = { variant: 'info' | 'warning'; text: string; params?: Record<string, string>; usable: boolean };

export function inviteNotice(preview: GroupInvitePreview, where: 'welcome' | 'join', maxMembers: number): InviteNotice {
  const next = where === 'welcome' ? ' Nach der Anmeldung trittst Du ihr direkt bei.' : '';
  if (preview.state === 'unknown') {
    return {
      variant: 'warning',
      usable: false,
      text: 'Diesen Einladungscode gibt es nicht. Entweder wurde die Gruppe gelöscht oder im Link fehlt ein Zeichen. Bitte die Person, die Dich eingeladen hat, um einen neuen Link.',
    };
  }
  if (preview.state === 'unavailable') {
    // Name unbekannt (keine Verbindung): ohne Namen, die Einladung bleibt gültig
    return { variant: 'info', usable: true, text: `Du bist in eine Gruppe eingeladen.${next}` };
  }
  if (preview.full && !preview.member) {
    return {
      variant: 'warning',
      usable: false,
      text: 'Du bist in die Gruppe „{name}“ eingeladen, aber sie ist voll. Mehr als {max} Mitglieder geht nicht. Sobald jemand austritt, klappt der Link.',
      params: { name: preview.name, max: String(maxMembers) },
    };
  }
  return { variant: 'info', usable: true, text: `Du bist in die Gruppe „{name}“ eingeladen.${next}`, params: { name: preview.name } };
}
