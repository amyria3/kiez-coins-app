import { useMemo, type ReactNode } from 'react';

import { AccountProvider, type Account } from '@kiezcoins/daten/lib/account';
import { loadSavedEvents } from '@kiezcoins/daten/data/savedEvents';
import { useSession } from '@kiezcoins/daten/lib/session';

/**
 * Konto des Kalenders für die gemeinsamen Bauteile (`useAccount`): nur die eigene Sitzung. Gemeinsame Kalender
 * (Gruppen zum Eintragen) und Mitteilungen kommen dazu, sobald der Kalender sie lädt; bis dahin bietet das Formular
 * nur eigene Termine an. `calendarOn` ist hier immer an: Der Kalender ist die ganze App, der Schalter „Kalender“ in
 * KiezCoins gilt nur dort; jeder verbundene Kalender hat seinen eigenen Schalter.
 */
export function KalenderAccount({ children }: { children: ReactNode }) {
  const { session } = useSession();
  const userId = session?.user.id ?? null;
  const value = useMemo<Account>(
    () => ({ userId, push: false, groups: [], users: [], calendarOn: true, dayData: null, loadSaved: () => (userId ? loadSavedEvents(userId) : Promise.resolve([])) }),
    [userId],
  );
  return <AccountProvider value={value}>{children}</AccountProvider>;
}
