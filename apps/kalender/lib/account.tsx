import { useMemo, type ReactNode } from 'react';

import { AccountProvider, type Account } from '@kiezcoins/daten/lib/account';
import { useSession } from '@kiezcoins/daten/lib/session';

/**
 * Konto des Kalenders für die gemeinsamen Bauteile (`useAccount`): nur die eigene Sitzung. Gemeinsame Kalender
 * (Gruppen zum Eintragen) und Mitteilungen kommen dazu, sobald der Kalender sie lädt; bis dahin bietet das Formular
 * nur eigene Termine an.
 */
export function KalenderAccount({ children }: { children: ReactNode }) {
  const { session } = useSession();
  const userId = session?.user.id ?? null;
  const value = useMemo<Account>(
    () => ({ userId, push: false, groups: [], users: [], calendarOn: true, dayData: null, loadSaved: () => Promise.resolve([]) }),
    [userId],
  );
  return <AccountProvider value={value}>{children}</AccountProvider>;
}
