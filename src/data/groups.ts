import { t } from '@kiezcoins/sprache/texts';
import type { Challenge, Group } from './types';
import { joinedIds } from './weChallenge';

// Gruppen: Rangliste und Grenzen (wie in Migration 20261021000100).

/** Tage, die ein ausgeschaltetes Schaufenster gespeichert bleibt (Daria, 2026-12-01, Migration 20261201001000) */
export const SHOWCASE_KEEP_DAYS = 120;

/**
 * Mitglieder je Gruppe (Daria, 02.12.2026: 27 statt 13). Gleiche Zahl wie `group_max_members()` in der Datenbank,
 * Migration 20261202001000; tests/gruppenGrenze.test.ts prüft das. */
export const MAX_MEMBERS = 27;
export const MAX_GROUPS = 10;

/**
 * Zählt zur Grenze von MAX_GROUPS: alle Gruppen außer der eines Schaufensters, solange die Gründer:in darin allein ist
 * (wie check_group_slot, Migration 20261129000400; Daria, 2026-12-01: „Ja“, die Ausnahme bleibt). In den Listen steht
 * jede Gruppe, auch diese: Sie ist das Team des Schaufensters (Daria, 2026-12-01, Vorschlag „Schaufenster, Gruppe,
 * Person“).
 */
export const countsTowardLimit = (group: Group) => !group.forShowcase || group.members.length > 1;

export type RankEntry = { userId: string; edensteine: number; done: number };

/**
 * Edensteine pro Mitglied aus den bestätigten Gruppenaufgaben, absteigend sortiert.
 * Mehrere Personen: Jede bekommt die volle Zahl (Daria, 27.10.2026).
 */
export function leaderboard(group: Group, challenges: Challenge[]): RankEntry[] {
  const entries = new Map<string, RankEntry>(group.members.map((m) => [m.userId, { userId: m.userId, edensteine: 0, done: 0 }]));
  for (const c of challenges) {
    if (c.groupId !== group.id || c.status !== 'confirmed') continue;
    for (const userId of joinedIds(c)) {
      const entry = entries.get(userId);
      if (!entry) continue; // ausgetreten: bleibt im Verlauf, nicht in der Rangliste
      entry.edensteine += c.edensteine ?? 0;
      entry.done += 1;
    }
  }
  return [...entries.values()].sort((a, b) => b.edensteine - a.edensteine || b.done - a.done);
}

/** Eigener Bestand in einer Gruppe */
export const myEdensteine = (group: Group, challenges: Challenge[], userId: string) =>
  leaderboard(group, challenges).find((e) => e.userId === userId)?.edensteine ?? 0;

/** Adresse der Web-App. Universal Links fehlen noch, deshalb öffnet der Link die Web-App. */
export const WEB_APP_URL = 'https://app.kiezcoins.de';

/** Link, der „Gruppe beitreten“ mit vorausgefülltem Code öffnet */
export const inviteLink = (code: string) => `${WEB_APP_URL}/groups/join?code=${encodeURIComponent(code)}`;

/**
 * Text zum Teilen. Link und Code stehen je auf eigener Zeile, damit Messenger den Link antippbar machen
 * und sich der Code mit einem langen Tippen markieren lässt.
 */
export const inviteMessage = (group: Group) =>
  [
    t('Ahoi, Friend! Komm in unsere Gruppe „{name}“ bei KiezCoins. Mit diesem Link trittst Du bei:', { name: group.name }),
    inviteLink(group.inviteCode),
    '',
    t('Oder in der App unter „Gruppen“ mit diesem Passcode beitreten:'),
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
