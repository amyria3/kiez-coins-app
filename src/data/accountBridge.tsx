import { useMemo, type ReactNode } from 'react';

import { AccountProvider, type Account } from '@kiezcoins/daten/lib/account';
import { useCalendarEnabled } from './routine';
import { useRoutineData } from './routineView';
import { savedEvents } from './showcase';
import { useStore } from './store';

/**
 * Reicht das Konto aus dem Speicher von KiezCoins an die gemeinsamen Bauteile weiter (`useAccount`,
 * packages/daten/lib/account.tsx), etwa an das Formular für Erinnerungen.
 */
export function StoreAccount({ children }: { children: ReactNode }) {
  const { profile, allGroups, currentUserId, users } = useStore();
  const calendarOn = useCalendarEnabled();
  const dayData = useRoutineData();
  const value = useMemo<Account>(
    () => ({
      userId: currentUserId || null,
      push: !!profile.push,
      kiez: profile.kiez,
      groups: allGroups,
      users,
      calendarOn,
      dayData,
      loadSaved: () => (currentUserId ? savedEvents(currentUserId) : Promise.resolve([])),
    }),
    [currentUserId, profile.push, profile.kiez, allGroups, users, calendarOn, dayData],
  );
  return <AccountProvider value={value}>{children}</AccountProvider>;
}
