import { createContext, useContext } from 'react';

import type { CalendarEvent } from '../data/calendar';
import type { CalendarGroup } from '../data/groupCalendars';
import type { Reminder } from '../data/reminders';

/** Gemerkter Termin, so weit ihn die Tageszeile liest (KiezCoins: Termine aus Schaufenstern) */
export type SavedEvent = { title: string; startsAt: string; cancelled?: boolean };

/**
 * Was gemeinsame Bauteile (etwa das Formular für Erinnerungen in `@kiezcoins/routine`) über das angemeldete Konto
 * wissen müssen. Jede App füllt es selbst: KiezCoins aus ihrem Speicher (`src/data/accountBridge.tsx`), der Kalender
 * aus seinen eigenen Abfragen. So hängt kein gemeinsames Bauteil am Speicher einer App.
 */
export type Account = {
  userId: string | null;
  /** Mitteilungen sind für dieses Konto an */
  push: boolean;
  /** Kiez der Person, für die Ortssuche */
  kiez?: string;
  /** Gruppen mit gemeinsamem Kalender, mit Mitgliedern */
  groups: CalendarGroup[];
  /** Bekannte Personen mit Namen, etwa die Mitglieder der Gruppen */
  users: { id: string; name: string }[];
  /** Verbundene Kalender werden gezeigt */
  calendarOn: boolean;
  /** Schon geladene Daten der Routine. Fehlen sie, lädt ein Bauteil selbst. */
  dayData: { list: Reminder[]; events: CalendarEvent[]; saved: SavedEvent[] } | null;
  /** Gemerkte Termine laden */
  loadSaved: () => Promise<SavedEvent[]>;
};

const none: Account = {
  userId: null,
  push: false,
  groups: [],
  users: [],
  calendarOn: false,
  dayData: null,
  loadSaved: () => Promise.resolve([]),
};

const AccountContext = createContext<Account>(none);

export const AccountProvider = AccountContext.Provider;

export function useAccount(): Account {
  return useContext(AccountContext);
}
