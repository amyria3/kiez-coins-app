import { supabase } from '@kiezcoins/daten/lib/supabase';
import { pushChanged } from './account';
import { enableCalendarPush } from './push';

/**
 * Mitteilungen auf diesem Gerät einschalten, für den Schalter unter Dein Konto und die Frage der Krabbe im Tag
 * (Blatt M): Gerät anmelden, den Schalter am Konto wieder setzen, falls er aus war, dann `pushChanged()`.
 * `false`, wenn das Handy keine Mitteilungen erlaubt. Ein Fehler (kein Netz, Migration fehlt) wird geworfen.
 */
export async function turnOnCalendarPush(userId: string): Promise<boolean> {
  if (!(await enableCalendarPush())) return false;
  await supabase.from('profile_settings').update({ push: true }).eq('user_id', userId).eq('push', false);
  pushChanged();
  return true;
}
