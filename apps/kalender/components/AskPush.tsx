import { useEffect, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { t } from '@kiezcoins/sprache/texts';
import { FloatingConversation, type ConversationItem } from '@kiezcoins/ui/components/FloatingConversation';
import { space } from '@kiezcoins/ui/theme/tokens';
import { calendarPushOn, calendarPushSupported } from '../lib/push';
import { turnOnCalendarPush } from '../lib/pushOn';

/** Je Konto und Gerät einmal: danach entscheidet die Person unter Dein Konto › Mitteilungen */
const askedKey = (userId: string) => `kalender-push-asked:${userId}`;

/**
 * Die Krabbe fragt im Tag nach Mitteilungen (Blatt M, „Erster Tag · die Krabbe fragt nach Erinnerungen“), wie die
 * Einladung in KiezCoins (`PushAutoOn`): erst das Tippen auf „Erlauben“ löst die Frage des Systems aus, die iOS nur
 * einmal stellt. Nur am Handy: Im Browser teilt der Kalender die Mitteilungen mit KiezCoins (`lib/push.ts`), eine
 * Frage hier löste eine zweite Anmeldung aus. Klappt das Anmelden nicht (kein Netz), bleibt „Erlauben“ stehen.
 */
export function AskPush({ userId, onOpenChange }: { userId: string; /** Offen oder zu, damit das Sprechen-Fenster solange Platz macht */ onOpenChange?: (open: boolean) => void }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<'on' | 'denied' | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!calendarPushSupported) return;
    let active = true;
    (async () => {
      if (await AsyncStorage.getItem(askedKey(userId))) return;
      if (await calendarPushOn().catch(() => true)) return;
      if (active) setOpen(true);
    })().catch(() => undefined);
    return () => {
      active = false;
    };
  }, [userId]);

  useEffect(() => {
    onOpenChange?.(open);
  }, [open, onOpenChange]);

  if (!open) return null;
  const close = () => {
    setOpen(false);
    AsyncStorage.setItem(askedKey(userId), '1').catch(() => undefined);
  };
  const allow = () => {
    if (busy) return;
    setBusy(true);
    turnOnCalendarPush(userId)
      .then((ok) => {
        setResult(ok ? 'on' : 'denied');
        AsyncStorage.setItem(askedKey(userId), '1').catch(() => undefined);
      })
      .catch(() => undefined)
      .finally(() => setBusy(false));
  };
  // Erster Absatz Marias Wortlaut (2026-12-29), wörtlich lassen
  const items: ConversationItem[] = [
    {
      app: t('Um Dich an Termine, Aufgaben oder Habits erinnern zu können, braucht die App Deine Erlaubnis für Mitteilungen.\n\nDu kannst sie auch später in den Einstellungen erlauben.'),
      inline: { words: 'in den Einstellungen', onPress: () => router.push('/konto') },
    },
    { reply: t('Erlauben'), onPress: allow, sent: !!result },
  ];
  if (result === 'on') items.push({ app: t('Erfolgreich eingeschaltet!') });
  if (result === 'denied') items.push({ app: t('Mitteilungen sind für den Kalender nicht erlaubt. Erlaube sie in den Einstellungen des Handys.') });
  // Über dem Knopf „Neuer Termin“, der unten im selben Abstand steht
  // Ist die Erlaubnis da, ist nichts mehr offen: Die Konversation klappt nach dem Lesen von selbst zu
  return <FloatingConversation items={items} onClose={close} done={result === 'on'} bottom={insets.bottom + space[16]} />;
}
