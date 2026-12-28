import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { router } from 'expo-router';

import { FloatingConversation } from './FloatingConversation';

import { useAuth } from '../data/auth';
import { takeNewInviteFriends } from '../data/remote';
import { useStore } from '../data/store';
import { t } from '@kiezcoins/sprache/texts';
import { useHintTurn } from '../data/hintTurn';

/**
 * Hinweis an die einladende Person: Wer ihre Freundschaftseinladung angenommen hat, meldet die App beim Start
 * und jedes Mal, wenn sie wieder nach vorn kommt. Die Datenbank merkt sich, dass der Hinweis gesehen ist.
 * Der Kater meldet es als Sprechblase (Daria, 2026-11-11: „Uh-la-la, das ging aber schnell!“), unten über der Leiste:
 * Oben verdeckte sie die Umschalter und stand direkt über der Blase der Routine (Daria, 2026-11-28: „Ungünstig“).
 * Seit 2026-12-20 als schwebende Konversation (Maria: „alle vergleichbaren Elemente sollten sie auch nutzen“):
 * Antwort „Freundschaften ansehen“ öffnet sie, „Konversation schließen“ schließt.
 */
export function FriendInviteNotice() {
  const { session } = useAuth();
  const { mode } = useStore();
  const live = mode === 'live' && !!session;
  const [line, setLine] = useState<string | null>(null);

  useEffect(() => {
    if (!live) return;
    let busy = false;
    const check = async () => {
      if (busy) return;
      busy = true;
      try {
        const friends = await takeNewInviteFriends();
        if (!friends.length) return;
        const names = friends.map((f) => f.name).join(', ');
        setLine(
          friends.length === 1
            ? t('Uh-la-la, das ging aber schnell! {name} hat Deine Einladung angenommen. Ihr seid jetzt befreundet.', { name: names })
            : t('Uh-la-la, das ging aber schnell! {names} haben Deine Einladung angenommen. Ihr seid jetzt befreundet.', { names }),
        );
      } catch {
        // kein Netz: beim nächsten Mal
      } finally {
        busy = false;
      }
    };
    check();
    const sub = AppState.addEventListener('change', (state) => state === 'active' && check());
    return () => sub.remove();
  }, [live]);

  // Immer nur ein Hinweis zur Zeit (src/data/hintOrder.ts)
  const turn = useHintTurn('invite', !!line);
  if (!turn || !line) return null;
  return (
    <FloatingConversation
      items={[
        { kater: line },
        {
          reply: t('Freundschaften ansehen'),
          onPress: () => {
            setLine(null);
            router.push('/account/friends');
          },
        },
      ]}
      onClose={() => setLine(null)}
    />
  );
}
