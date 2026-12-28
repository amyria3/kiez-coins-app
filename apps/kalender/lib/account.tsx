import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { router } from 'expo-router';

import { AccountProvider, type Account } from '@kiezcoins/daten/lib/account';
import { loadSavedEvents } from '@kiezcoins/daten/data/savedEvents';
import { useSession } from '@kiezcoins/daten/lib/session';
import { supabase } from '@kiezcoins/daten/lib/supabase';
import { calendarPushOn, calendarPushSupported, onCalendarPushOpen } from './push';

/**
 * Konto des Kalenders für die gemeinsamen Bauteile (`useAccount`): nur die eigene Sitzung. Gemeinsame Kalender
 * (Gruppen zum Eintragen) kommen dazu, sobald der Kalender sie lädt; bis dahin bietet das Formular nur eigene Termine
 * an. `calendarOn` ist hier immer an: Der Kalender ist die ganze App, der Schalter „Kalender“ in KiezCoins gilt nur
 * dort; jeder verbundene Kalender hat seinen eigenen Schalter.
 *
 * `push` wie in KiezCoins: der Hauptschalter für Mitteilungen im Konto (`profile_settings.push`), dazu auf dem Handy,
 * dass dieses Gerät für den Kalender angemeldet ist (./push.native.ts). Im Browser teilt der Kalender die Anmeldung
 * mit KiezCoins, dort reicht der Hauptschalter.
 */
export function KalenderAccount({ children }: { children: ReactNode }) {
  const { session } = useSession();
  const userId = session?.user.id ?? null;
  const push = usePush(userId);
  const value = useMemo<Account>(
    () => ({ userId, push, groups: [], users: [], calendarOn: true, dayData: null, loadSaved: () => (userId ? loadSavedEvents(userId) : Promise.resolve([])) }),
    [userId, push],
  );
  return <AccountProvider value={value}>{children}</AccountProvider>;
}

const listeners = new Set<() => void>();
/** Nach dem Ein- oder Ausschalten unter Dein Konto neu prüfen */
export const pushChanged = () => listeners.forEach((l) => l());

function usePush(userId: string | null): boolean {
  const [push, setPush] = useState(false);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const l = () => setTick((n) => n + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  useEffect(() => {
    if (!userId) return setPush(false);
    let alive = true;
    Promise.all([
      supabase.from('profile_settings').select('push').eq('user_id', userId).maybeSingle(),
      calendarPushOn().catch(() => false),
    ]).then(([{ data }, device]) => {
      const master = !!(data as { push?: boolean } | null)?.push;
      if (alive) setPush(master && (device || !calendarPushSupported));
    });
    return () => {
      alive = false;
    };
  }, [userId, tick]);
  // Tippen auf eine Mitteilung öffnet ihre Seite im Kalender (Links in Kalender-Form, supabase/functions/push/geraete.ts)
  useEffect(() => onCalendarPushOpen((url) => router.push(url as never)), []);
  return push;
}
