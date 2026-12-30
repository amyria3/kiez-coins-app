import { Alert } from 'react-native';

import { archiveReminder, eraseReminder, type Reminder, type ReminderEnd } from '@kiezcoins/daten/data/reminders';
import { isHabit } from '@kiezcoins/daten/data/habits';
import { capitalize, kindOf } from '@kiezcoins/daten/data/reminderDates';
import { t } from '@kiezcoins/sprache/texts';

/**
 * Rückfragen zum Beenden und Löschen einer Erinnerung, für beide Apps aus einer Quelle (2026-12-29, Prüfung Kalender:
 * im Kalender ließ sich nichts absagen oder löschen). Wortlaut unverändert aus der Routine in KiezCoins.
 * `after` bekommt, ob das Speichern geklappt hat.
 */

// Aufgeben oder abbrechen (Daria, 2026-11-13): beides beendet die Erinnerung und zählt, mit Rückfrage
export function confirmEnd(r: Reminder, how: ReminderEnd, after: (ok: boolean) => void) {
  // Termine sagt man ab (Daria, 2026-11-13); der rote Knopf heißt nie nur „Abbrechen“, das klänge nach „Dialog schließen“
  const event = kindOf(r) === 'termin' && how === 'cancelled';
  Alert.alert(
    how === 'given_up' ? t('Aufgeben?') : how === 'deleted' ? t('Löschen?') : event ? t('Termin absagen?') : t('Das hier abbrechen?'),
    how === 'given_up'
      ? t('„Ich will {want}“ verschwindet aus der Liste und zählt als aufgegeben. Was Du geschafft hast, bleibt.', { want: r.want })
      : how === 'deleted'
        ? kindOf(r) === 'termin'
          ? t('„{want}“ verschwindet aus der Liste. Im Kalender bleibt er als erledigt stehen.', { want: capitalize(r.want) })
          : t('„Ich will {want}“ verschwindet aus der Liste. Was Du erledigt hast, bleibt im Kalender.', { want: r.want })
        : event
          ? t('„{want}“ verschwindet aus der Liste und zählt als abgesagt.', { want: capitalize(r.want) })
          : t('„Ich will {want}“ verschwindet aus der Liste und zählt als abgebrochen. Was Du geschafft hast, bleibt.', { want: r.want }),
    [
      { text: t('Zurück'), style: 'cancel' },
      {
        text: how === 'given_up' ? t('Aufgeben') : how === 'deleted' ? t('Löschen') : event ? t('Absagen') : t('Ja, abbrechen'),
        style: 'destructive',
        onPress: () => void archiveReminder(r.id, how).then(after, () => after(false)),
      },
    ],
  );
}

// Endgültig löschen (Daria, 2026-11-30: „Completely Delete, No entry in and Statistik“): immer mit Rückfrage, auch der
// rote Knopf nennt es „Endgültig löschen“. Nicht rückgängig zu machen, daher kein Wischen dafür.
export function confirmErase(r: Reminder, after: (ok: boolean) => void) {
  const name = kindOf(r) === 'termin' ? capitalize(r.want) : t('Ich will {want}', { want: r.want });
  Alert.alert(
    t('Endgültig löschen?'),
    // Ein Habit verschwindet an allen Tagen, nicht nur an dem, an dem man das Menü öffnet: Das muss die Frage sagen
    // (Maria Arkadieff, 2026-12-30, Bild „Spazieren“ im Tag; Prüfung des Koordinators zu „Endgültig löschen“ am Habit)
    isHabit(r)
      ? t('Das Habit „{name}“ verschwindet an allen Tagen, auch aus Kalender und Statistik. Das lässt sich nicht rückgängig machen.', { name: capitalize(r.want) })
      : t('„{name}“ verschwindet ganz, auch aus Kalender und Statistik. Das lässt sich nicht rückgängig machen.', { name }),
    [
      { text: t('Zurück'), style: 'cancel' },
      { text: t('Endgültig löschen'), style: 'destructive', onPress: () => void eraseReminder(r.id).then(after, () => after(false)) },
    ],
  );
}
