// Mitteilungen im Kalender, Browser-Fassung. Im Browser teilt sich der Kalender die Anmeldung für Mitteilungen mit
// KiezCoins (gleicher Ursprung app.kiezcoins.de, ein Service Worker unter /sw.js). Dort schaltet KiezCoins sie unter
// Dein Konto › Mitteilungen; der Kalender meldet nichts eigenes an, sonst kämen Erinnerungen doppelt.
// Auf dem Handy: ./push.native.ts.

export const calendarPushSupported = false;
export const calendarPushOn = async (): Promise<boolean> => false;
export const enableCalendarPush = async (): Promise<boolean> => false;
export const disableCalendarPush = async (): Promise<void> => undefined;
export const onCalendarPushOpen = (_open: (url: string) => void): (() => void) => () => undefined;
