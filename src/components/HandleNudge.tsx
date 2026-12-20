import { useEffect, useState } from 'react';
import { router, usePathname } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { FloatingConversation } from './FloatingConversation';

import { useStore } from '../data/store';
import { isStrangerHandle } from '../data/strangerHandle';
import { t } from '../data/texts';
import { useFloatingSlot } from '../lib/floatingSlot';

/** Je Konto und Gerät einmal; der Deckname bleibt danach unter Dein Konto › Profil änderbar */
const shownKey = (userId: string) => `deckname-eingeladen:${userId}`;

/**
 * Einladung zum Decknamen (Maria Arkadieff, 2026-12-20): Das Onboarding fragt ihn nicht mehr ab, neue Konten heißen
 * zuerst „Stranger-ksjg875“ (strangerHandle.ts). Nach dem Onboarding lädt eine Systemmeldung einmal zur Seite
 * `onboarding/handle?from=app` ein, mit den schwebenden Vorschlägen und der Anrede. Nicht während Onboarding und Tour.
 */
export function HandleNudge() {
  const { mode, profile, currentUserId } = useStore();
  const pathname = usePathname();
  const [due, setDue] = useState(false);
  const blocked = pathname.startsWith('/onboarding') || pathname.startsWith('/tour');
  const stranger = mode === 'live' && !!currentUserId && profile.onboarded && isStrangerHandle(profile.handle);

  useEffect(() => {
    if (!stranger || !currentUserId) {
      setDue(false);
      return;
    }
    let active = true;
    AsyncStorage.getItem(shownKey(currentUserId)).then(
      (seen) => active && setDue(!seen),
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [stranger, currentUserId]);

  const shown = useFloatingSlot('deckname', due && !blocked);
  if (!shown || !currentUserId) return null;
  const done = () => {
    setDue(false);
    AsyncStorage.setItem(shownKey(currentUserId), '1').catch(() => undefined);
  };
  return (
    <FloatingConversation
      items={[
        { app: t('Du heißt gerade {name}. Such Dir einen Decknamen aus, unter dem man Dich im Kiez kennt.', { name: profile.handle }) },
        {
          reply: t('Deckname aussuchen'),
          onPress: () => {
            done();
            router.push({ pathname: '/onboarding/handle', params: { from: 'app' } });
          },
        },
      ]}
      onClose={done}
    />
  );
}
