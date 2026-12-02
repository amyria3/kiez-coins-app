import AsyncStorage from '@react-native-async-storage/async-storage';

import { takeConsent } from './pendingConsent';

// Einladungscode aus einem Link, der vor der Anmeldung geöffnet wurde. Nach dem Onboarding geht es damit
// direkt zu „Gruppe beitreten“ oder zur Freundschaftseinladung, die sich dort selbst annimmt. Beim Schaufenster
// („<Name> in KiezCoins folgen“ auf der Webseite, Daria, 2026-11-17) ist der Code die ID, die App folgt dann dort.
// Bei „Mit … anfreunden“ (showcase_friend) schickt sie dort die Freundschaftsanfrage.

const KEY = 'pending_invite_code';

export type InviteKind = 'group' | 'friend' | 'showcase' | 'showcase_friend';
type PendingInvite = { kind: InviteKind; code: string };

export async function rememberInvite(code: string, kind: InviteKind = 'group') {
  const value: PendingInvite = { kind, code };
  await AsyncStorage.setItem(KEY, JSON.stringify(value)).catch(() => undefined);
}

/** Vergisst die gemerkte Einladung, z. B. wenn es den Code nicht gibt (Daria, 02.12.2026). */
export async function forgetInvite() {
  await AsyncStorage.removeItem(KEY).catch(() => undefined);
}

/** Liest die gemerkte Einladung und löscht sie. Ältere Einträge ohne Art sind Gruppencodes. */
export async function takeInvite(): Promise<PendingInvite | null> {
  const raw = await AsyncStorage.getItem(KEY).catch(() => null);
  if (!raw) return null;
  await AsyncStorage.removeItem(KEY).catch(() => undefined);
  try {
    const parsed = JSON.parse(raw) as Partial<PendingInvite>;
    if (parsed && typeof parsed.code === 'string') {
      const kind: InviteKind =
        parsed.kind === 'friend' || parsed.kind === 'showcase' || parsed.kind === 'showcase_friend' ? parsed.kind : 'group';
      return { kind, code: parsed.code };
    }
  } catch {
    // alter Eintrag: nur der Code
  }
  return { kind: 'group', code: raw };
}

/** Ziel nach dem Onboarding: die gemerkte Einladung, sonst der Feed. */
export async function homeAfterOnboarding(): Promise<string> {
  // Zustimmung für eine KI geht vor (Daria, 2026-11-29): Die Anfrage verfällt nach 10 Minuten
  const consent = await takeConsent();
  if (consent) return `/oauth/consent?authorization_id=${encodeURIComponent(consent)}`;
  const invite = await takeInvite();
  if (!invite) return '/feed';
  const code = encodeURIComponent(invite.code);
  if (invite.kind === 'showcase') return `/schaufenster/${code}?folgen=1`;
  // „Mit … anfreunden“ auf der Webseite (Daria, 2026-11-17)
  if (invite.kind === 'showcase_friend') return `/schaufenster/${code}?anfreunden=1`;
  if (invite.kind === 'friend') return `/friends/invite?code=${code}`;
  // Wer die Einladung auf der Startseite gesehen und sich angemeldet hat, tritt gleich bei (Daria, 02.12.2026)
  return `/groups/join?code=${code}&beitreten=1`;
}
