import type { Group, User } from '@kiezcoins/posts/data/types';
import { solveRiddle } from '@kiezcoins/posts/data/remote/riddles';
import type { PostEnv } from '@kiezcoins/posts/env';

// Was der Kalender (noch) nicht hat, fällt weg wie ein Menüeintrag ohne Funktion: kein Abzeichen am Profilbild, keine
// Vorschläge aus der Freundesliste, Teilen nur in KiezCoins
const noBadge = () => null;
const noFriends = () => null;
const cannotShare = () => () => false;
const noShare = () => async () => {};

/** Umgebung der Post-Bauteile aus `@kiezcoins/posts` im Kalender (Feed, Neuer Post) */
export function kalenderPostEnv(me: string, kiez: string | undefined, data?: { users: User[]; groups: Group[]; blockedIds: string[] } | null): PostEnv {
  return {
    mode: 'live',
    currentUserId: me,
    profile: { kiez },
    users: data?.users ?? [],
    groups: data?.groups ?? [],
    blockedIds: data?.blockedIds ?? [],
    solveRiddle,
    useAvatarBadge: noBadge,
    useFriends: noFriends,
    useCanShare: cannotShare,
    useShareChallenge: noShare,
  };
}
