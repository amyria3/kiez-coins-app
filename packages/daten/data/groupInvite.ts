// Einladen in eine Gruppe: Link, Text zum Teilen und was ein Code verrät. Gemeinsam für KiezCoins und Kalender (Blatt E).
import { t } from '@kiezcoins/sprache/texts';

import { supabase } from '../lib/supabase';

/** Adresse der Web-App. Universal Links fehlen noch, deshalb öffnet der Link die Web-App. */
export const WEB_APP_URL = 'https://app.kiezcoins.de';

/** Link, der „Gruppe beitreten“ mit vorausgefülltem Code öffnet */
export const inviteLink = (code: string) => `${WEB_APP_URL}/groups/join?code=${encodeURIComponent(code)}`;

/**
 * Link aus dem Kalender (Maria Arkadieff, 2026-12-30: Wer aus dem Kalender eingeladen wird, landet im Kalender). Öffnet
 * „Kalender beitreten“ in der Browser-Fassung des Kalenders (apps/kalender/app/beitreten.tsx). Derselbe Code wie in
 * KiezCoins: Links, die schon verschickt sind (`inviteLink`), führen weiter zu KiezCoins und funktionieren dort.
 */
export const calendarInviteLink = (code: string) => `${WEB_APP_URL}/kalender/beitreten?code=${encodeURIComponent(code)}`;

/**
 * Text zum Teilen. Link und Code stehen je auf eigener Zeile, damit Messenger den Link antippbar machen
 * und sich der Code mit einem langen Tippen markieren lässt.
 */
export const inviteMessage = (group: { name: string; inviteCode: string }) =>
  [
    t('Ahoi, Friend! Komm in unsere Gruppe „{name}“ bei KiezCoins. Mit diesem Link trittst Du bei:', { name: group.name }),
    inviteLink(group.inviteCode),
    '',
    t('Oder in der App unter „Gruppen“ mit diesem Passcode beitreten:'),
    group.inviteCode,
  ].join('\n');

/** Text zum Teilen aus dem Kalender, sachlich wie die übrigen Texte des Kalenders (design/Texte.md, Regel 21) */
export const calendarInviteMessage = (group: { name: string; inviteCode: string }) =>
  [
    t('Ich lade Dich in unseren gemeinsamen Kalender „{name}“ in KiezCoins Calendar ein. Mit diesem Link trittst Du bei:', { name: group.name }),
    calendarInviteLink(group.inviteCode),
    '',
    t('Du nutzt KiezCoins Calendar schon? Dann kannst Du unter „Deine Kalender“ auch mit diesem Passcode beitreten:'),
    group.inviteCode,
  ].join('\n');

/**
 * Findet den Einladungscode in eingefügtem Text: im Link (`?code=…`), als ganze Nachricht
 * oder als eingetippten Code. Liefert null, wenn kein Code erkennbar ist.
 */
export function parseInviteCode(input: string): string | null {
  const fromLink = input.match(/[?&]code=([A-Za-z2-9]{6})\b/);
  if (fromLink) return fromLink[1].toUpperCase();
  const plain = input.replace(/\s+/g, '');
  if (/^[A-Za-z2-9]{6}$/.test(plain)) return plain.toUpperCase();
  const token = input.match(/(?:^|\s)([A-Z2-9]{6})(?=\s|$)/);
  return token ? token[1] : null;
}

/**
 * Was ein Einladungslink zu einer Gruppe verrät, auch ohne Anmeldung (Daria, 02.12.2026).
 * `unknown`: Den Code gibt es nicht. `unavailable`: Die Datenbank war nicht zu fragen; dann ohne Namen weiter.
 * `limited`: Von diesem Internetanschluss aus wurden in der letzten Stunde schon 6 verschiedene Codes geprüft
 * (Abrufgrenze gegen Raten, Daria, 09.12.2026). `name` ist null bei einer konspirativen Gruppe, solange man nicht
 * Mitglied ist: Den Namen sieht man erst nach dem Beitritt (Daria, 09.12.2026).
 */
export type GroupInvitePreview =
  | { state: 'found'; name: string | null; full: boolean; member: boolean }
  | { state: 'unknown' }
  | { state: 'limited' }
  | { state: 'unavailable' };

export async function groupInvitePreview(code: string): Promise<GroupInvitePreview> {
  try {
    const { data, error } = await supabase.rpc('group_invite_preview', { p_code: code });
    if (error) return { state: 'unavailable' };
    if (!data) return { state: 'unknown' };
    const row = data as { name?: string | null; full?: boolean; member?: boolean; limited?: boolean };
    if (row.limited) return { state: 'limited' };
    if (row.name !== null && typeof row.name !== 'string') return { state: 'unavailable' };
    return { state: 'found', name: row.name, full: !!row.full, member: !!row.member };
  } catch {
    return { state: 'unavailable' };
  }
}
