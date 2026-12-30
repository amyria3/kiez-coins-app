import { createContext, useContext } from 'react';

import type { AvatarBadge } from './data/badgeMeta';
import type { Challenge, Group, Profile, User } from './data/types';

/**
 * Was die Post-Karte von der App braucht, in der sie steht (Feed im Kalender, 2026-12-29). KiezCoins gibt hier seinen
 * Zustand und seine Funktionen weiter (`src/data/postEnv.tsx`), der Kalender seine eigenen. So hängt die Karte an keiner
 * App. Die `use…`-Einträge sind Hooks: Sie werden beim Zeichnen aufgerufen, immer dieselben je App.
 */
export type PostEnv = {
  mode: 'live' | 'demo';
  currentUserId: string;
  /** Ohne Kiez darf man nur lesen (AuthorRow) */
  profile: Pick<Profile, 'kiez'>;
  users: User[];
  groups: Group[];
  blockedIds: string[];
  /** Rätsel lösen; wirft lesbar */
  solveRiddle: (id: string, guess: string) => Promise<{ solved: true } | { solved: false; retryAt?: string }>;
  /** Abzeichen am Profilbild, `null` ohne */
  useAvatarBadge: (userId: string | undefined) => AvatarBadge | null;
  /** Freund:innen für Erwähnungen; `undefined` beim Laden, `null` bei einem Fehler */
  useFriends: () => { friends: User[]; incoming: User[]; outgoing: User[] } | null | undefined;
  /** Ob und wie ein Post geteilt werden kann */
  useCanShare: () => (challenge: Challenge) => boolean;
  useShareChallenge: () => (challenge: Challenge) => Promise<void>;
  /**
   * Innenrand der Karte links und rechts. Ohne Angabe `FEED_INSET` wie im Feed von KiezCoins Social. 0, wenn der
   * Container schon den Rand gibt, z. B. im Kalender, wo die Karte bündig mit dem Titel steht (Maria Arkadieff,
   * 2026-12-30: „jedes Item … flex oder grid“; vorher zog der Kalender die Karte mit negativem Rand zurück).
   */
  inset?: number;
};

const PostEnvContext = createContext<PostEnv | null>(null);

export const PostEnvProvider = PostEnvContext.Provider;

export function usePostEnv(): PostEnv {
  const env = useContext(PostEnvContext);
  if (!env) throw new Error('usePostEnv muss innerhalb von <PostEnvProvider> verwendet werden');
  return env;
}
