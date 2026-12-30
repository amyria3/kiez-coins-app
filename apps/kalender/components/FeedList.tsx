import { useCallback, useEffect, useMemo, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { useAccount } from '@kiezcoins/daten/lib/account';
import { keepForOffline, keptForOffline, offlineReady, useOfflineSynced } from '@kiezcoins/daten/lib/offline';
import { ChallengePost } from '@kiezcoins/posts/components/ChallengePost';
import { withLocalPhotos } from '@kiezcoins/posts/data/localPhotos';
import { loadLiveData } from '@kiezcoins/posts/data/remote/load';
import { setLike } from '@kiezcoins/posts/data/remote/likes';
import { isPostOnly, type Challenge, type Group, type User } from '@kiezcoins/posts/data/types';
import { PostEnvProvider } from '@kiezcoins/posts/env';
import { Text } from '@kiezcoins/ui/components/T';
import { FEED_INSET, FEED_POST_MAX_WIDTH } from '@kiezcoins/ui/theme/layout';
import { color, space, text, themed } from '@kiezcoins/ui/theme/tokens';

import { kalenderPostEnv } from '../lib/postEnv';

/** Ein Post öffnet sich in KiezCoins, bis der Kalender eine eigene Post-Ansicht hat (gleiche Brücke wie „Öffentlich posten“) */
export const openInKiezCoins = (path: string) => void Linking.openURL(`https://app.kiezcoins.de/network${path}`);

const FEED_KEY = 'kalender-feed';

/**
 * Privater Feed (Maria, 29.12.2026: „den PRIVATEN FEED! NICHT DEN KIEZ-Feed!“): nur eigene Posts „Nur für Dich“, nichts,
 * was im Kiez, überall, in einer Gruppe oder einem Schaufenster steht. Gilt auch für den aufgehobenen Stand ohne Netz,
 * damit dort nichts aus der Zeit davor übrig bleibt.
 */
const inPrivateFeed = (me: string) => (c: Challenge) =>
  c.authorId === me && !!c.private && !c.groupId && !c.showcase && isPostOnly(c.type) && c.status !== 'draft';

/** Einen eben angelegten Post in den aufgehobenen Stand legen, damit er ohne Netz im Feed steht */
export async function keepNewPost(me: string, post: Challenge) {
  if (!inPrivateFeed(me)(post)) return;
  const kept = await keptForOffline<Feed>(me, FEED_KEY);
  const base = kept ?? { posts: [], users: [], groups: [], blockedIds: [] };
  await keepForOffline(me, FEED_KEY, { ...base, posts: [post, ...base.posts.filter((p) => p.id !== post.id)] });
}

type Feed = {
  posts: Challenge[];
  users: User[];
  groups: Group[];
  blockedIds: string[];
};


/**
 * Feed im Kalender (Blatt H, Maria 2026-12-28: „Feed ist etwas, wo ich poste“): Dein privater Feed, nur Posts „Nur für
 * Dich“, Fotos und Notizen, keine Challenge-Karte. Dieselbe Post-Karte wie in KiezCoins (`@kiezcoins/posts`), dieselben Daten.
 */
export function FeedList({ me }: { me: string }) {
  const { kiez } = useAccount();
  const [feed, setFeed] = useState<Feed | null | undefined>(undefined);

  // Ohne Netz der zuletzt geladene Stand samt eigener wartender Posts (Maria, 29.12.2026: ohne Verbindung speichern)
  const load = useCallback(() => {
    loadLiveData(me, { mine: true, onlyPrivate: true }).then(
      (d) => {
        const next = {
          posts: d.challenges.filter(inPrivateFeed(me)),
          users: d.users,
          groups: d.groups,
          blockedIds: d.blockedIds,
        };
        setFeed(next);
        void keepForOffline(me, FEED_KEY, next);
      },
      async () => {
        const kept = await keptForOffline<Feed>(me, FEED_KEY);
        await offlineReady(me);
        setFeed(kept ? { ...kept, posts: withLocalPhotos(kept.posts.filter(inPrivateFeed(me))) } : null);
      },
    );
  }, [me]);
  useOfflineSynced(load);
  useEffect(load, [load]);

  // Rand gibt die Spalte: Die Karte steht bündig mit dem Titel, ohne eigenen Innenrand (`inset: 0`)
  const env = useMemo(() => ({ ...kalenderPostEnv(me, kiez, feed), inset: 0 }), [me, kiez, feed]);

  // Herz sofort umschalten, gespeichert wird danach; schlägt es fehl, zeigt das Neuladen den echten Stand
  const like = (c: Challenge) => {
    setFeed(
      (f) =>
        f && {
          ...f,
          posts: f.posts.map((p) =>
            p.id === c.id
              ? {
                  ...p,
                  likedByMe: !p.likedByMe,
                  likeCount: (p.likeCount ?? 0) + (p.likedByMe ? -1 : 1),
                }
              : p,
          ),
        },
    );
    setLike(c.id, me, !c.likedByMe).catch(load);
  };

  if (feed === undefined) return null;
  if (feed === null) return <Text style={styles.empty}>Deine Posts sind gerade nicht zu laden. Versuch es gleich noch einmal.</Text>;
  if (!feed.posts.length) return <Text style={styles.empty}>Hier stehen Deine Posts, die nur Du siehst. Mit „Neuer Post“ legst Du den ersten an.</Text>;
  const meUser = feed.users.find((u) => u.id === me);
  return (
    <PostEnvProvider value={env}>
      <View style={styles.list}>
        {feed.posts.map((c) => (
          <ChallengePost
            key={c.id}
            challenge={c}
            author={meUser ?? { id: me, name: '', firstName: '' }}
            onPress={() => openInKiezCoins(`/challenge/${c.id}`)}
            onCommentPress={() => openInKiezCoins(`/challenge/${c.id}?kommentare=1`)}
            onLike={() => like(c)}
          />
        ))}
      </View>
    </PostEnvProvider>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    // Am Desktop links unter dem Titel statt mittig in der breiten Spalte
    // Ohne eigenen Innenrand der Karte so breit wie vorher ihr Inhalt: höchstens die Feed-Breite ohne beide Ränder
    list: { gap: space[24], width: '100%', maxWidth: FEED_POST_MAX_WIDTH - 2 * FEED_INSET },
    empty: { ...text.body, color: color.text.secondary },
  }),
);
