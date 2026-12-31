/**
 * Geänderte Tageszeiten aus „Dein Tag“ übernehmen, ohne dass man Detox öffnet (TODO aus der Schlussprüfung,
 * 2026-12-30). Der Kalender schreibt neue Zeiten in die App-Gruppe und bittet den Server `detox` um eine stille
 * Mitteilung an dieses Gerät (Aktion `wecken`). iOS weckt Detox dafür kurz im Hintergrund, Detox meldet die
 * Sperrzeiten mit den neuen Zeiten neu bei Apple an. Ohne Erlaubnis für Mitteilungen gibt es keine Push-Adresse, dann
 * gelten die neuen Zeiten wie bisher ab dem nächsten Öffnen. Eine stille Mitteilung zeigt nichts an.
 *
 * Muss beim Start geladen sein (app/_layout.tsx), sonst kennt iOS die Aufgabe nicht, wenn es Detox weckt.
 */
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import * as RNDA from 'react-native-device-activity';

import { KEY_WAKE } from '@kiezcoins/ui/lib/detoxKalender';

import { registerPush, wakeKey } from './notfall';
import { applyPlans, readSharedDayTimes } from './shield';
import { loadDayTimes, loadPlans, loadWarning } from './store';

const TASK = 'detox-tageszeiten';

TaskManager.defineTask(TASK, async () => {
  applyPlans(await loadPlans(), loadDayTimes(), await loadWarning());
});

/**
 * Beim Öffnen: Aufgabe anmelden und, wenn der Kalender auf dem iPhone ist (er hat Tageszeiten geschrieben), dem
 * Kalender Kennung und Weck-Schlüssel geben. Erst dann meldet sich das Gerät beim Server an. Ohne Netz beim
 * nächsten Öffnen.
 */
export async function prepareWake(): Promise<void> {
  await Notifications.registerTaskAsync(TASK).catch(() => null);
  if (!readSharedDayTimes()) return;
  try {
    if (!RNDA.userDefaultsGet(KEY_WAKE)) RNDA.userDefaultsSet(KEY_WAKE, await wakeKey());
    // Push-Adresse jedes Mal, sie kann sich ändern. Fragt nicht nach der Erlaubnis: Die holt Detox für die Vorwarnung
    // selbst (lib/push askNotifications); ohne sie gibt es keine Adresse und keinen Aufruf.
    await registerPush(false);
  } catch {
    // Beim nächsten Öffnen wieder
  }
}
