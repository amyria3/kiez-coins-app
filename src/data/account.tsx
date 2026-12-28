import { createContext, useContext } from 'react';

import type { DataMode } from './store/reducer';

/**
 * Das Wenige, was Routine und Kalender vom Konto brauchen (Maria Arkadieff, 2026-12-28, Kalender als eigene App):
 * angemeldete Person, ob echte Daten laufen und ob Mitteilungen an sind. KiezCoins füllt es aus dem großen Speicher
 * des Feeds (StoreProvider), die Kalender-App aus einem schlanken eigenen Rahmen. So hängen Routine, Funktionsschalter
 * und Formulare nicht mehr am Feed.
 */
export type Account = {
  currentUserId: string;
  mode: DataMode;
  /** Mitteilungen auf diesem Konto eingeschaltet (profile_settings) */
  push: boolean;
  /** Kiez der Person, für Ortsvorschläge (PlaceField); ohne Kiez leer */
  kiez?: string;
};

const AccountContext = createContext<Account | null>(null);

export const AccountProvider = AccountContext.Provider;

export function useAccount(): Account {
  const account = useContext(AccountContext);
  if (!account) throw new Error('useAccount muss innerhalb von <AccountProvider> verwendet werden');
  return account;
}
