import { useMemo, type ReactNode } from 'react';

import { PostEnvProvider, type PostEnv } from '@kiezcoins/posts/env';
import { useAvatarBadge } from './badges';
import { useFriends } from './friends';
import { useCanShare, useShareChallenge } from './shareChallenge';
import { useStore } from './store';

/**
 * KiezCoins gibt der Post-Karte im Paket @kiezcoins/posts (2026-12-29) seinen Zustand und seine Funktionen weiter:
 * dieselben Werte und Hooks, die die Karte vorher selbst aus dem Store geholt hat. Steht direkt unter `StoreProvider`.
 */
export function KiezPostEnv({ children }: { children: ReactNode }) {
  const { mode, currentUserId, profile, users, groups, blockedIds, solveRiddle } = useStore();
  const env = useMemo<PostEnv>(
    () => ({ mode, currentUserId, profile, users, groups, blockedIds, solveRiddle, useAvatarBadge, useFriends, useCanShare, useShareChallenge }),
    [mode, currentUserId, profile, users, groups, blockedIds, solveRiddle],
  );
  return <PostEnvProvider value={env}>{children}</PostEnvProvider>;
}
