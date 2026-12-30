import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { router } from 'expo-router';

import { AccountProvider, type Account } from '@kiezcoins/daten/lib/account';
import { loadSavedEvents } from '@kiezcoins/daten/data/savedEvents';
import { loadCalendarGroups } from '@kiezcoins/daten/data/groupCalendar';
import { useSession } from '@kiezcoins/daten/lib/session';
import { supabase } from '@kiezcoins/daten/lib/supabase';
import { calendarPushOn, calendarPushSupported, onCalendarPushOpen } from './push';

/**
 * Konto des Kalenders für die gemeinsamen Bauteile (`useAccount`): die eigene Sitzung und die gemeinsamen Kalender
 * mit ihren Mitgliedern, damit das Formular „Kalender“ und „Wer ist dabei“ anbietet (Blatt E). `calendarOn` ist hier immer an: Der Kalender ist die ganze App, der Schalter „Kalender“ in KiezCoins gilt nur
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
  const shared = useCalendarGroups(userId);
  const kiez = useKiez(userId);
  const value = useMemo<Account>(
    () => ({ userId, push, kiez, ...shared, calendarOn: true, dayData: null, loadSaved: () => (userId ? loadSavedEvents(userId) : Promise.resolve([])) }),
    [userId, push, kiez, shared],
  );
  return <AccountProvider value={value}>{children}</AccountProvider>;
}

/**
 * Kiez aus dem Profil (KiezCoins Social), wie in KiezCoins: für die Ortssuche (nahe Orte oben) und als letzter
 * Startpunkt der Wegzeit (Maria Arkadieff, 2026-12-30). Wer nur den Kalender nutzt, hat meist keinen.
 */
function useKiez(userId: string | null): string | undefined {
  const [kiez, setKiez] = useState<string | undefined>();
  useEffect(() => {
    if (!userId) return setKiez(undefined);
    let alive = true;
    supabase
      .from('profiles')
      .select('kiez')
      .eq('id', userId)
      .maybeSingle()
      .then(({ data }) => alive && setKiez((data as { kiez?: string | null } | null)?.kiez?.trim() || undefined));
    return () => {
      alive = false;
    };
  }, [userId]);
  return kiez;
}

const groupListeners = new Set<() => void>();
/** Nach Änderungen an Gruppen (Kalender geteilt, beigetreten, verlassen) neu laden */
export const calendarGroupsChanged = () => groupListeners.forEach((l) => l());

const NO_GROUPS: Pick<Account, 'groups' | 'users'> = { groups: [], users: [] };

function useCalendarGroups(userId: string | null): Pick<Account, 'groups' | 'users'> {
  const [shared, setShared] = useState(NO_GROUPS);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const l = () => setTick((n) => n + 1);
    groupListeners.add(l);
    return () => void groupListeners.delete(l);
  }, []);
  useEffect(() => {
    if (!userId) return setShared(NO_GROUPS);
    let alive = true;
    loadCalendarGroups(userId).then((s) => alive && setShared(s), () => {});
    return () => {
      alive = false;
    };
  }, [userId, tick]);
  return shared;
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
