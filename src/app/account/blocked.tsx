import { Redirect } from 'expo-router';
import { useLook } from '@kiezcoins/ui/theme/look';

/**
 * Route `account/blocked`: Blockierte Personen stehen seit 2026-11-17 im Reiter „Gesperrt“ der Kontakte
 * (components/BlockedList). Die Route bleibt für alte Links und leitet dorthin.
 */
export default function BlockedUsers() {
  useLook();
  return <Redirect href={{ pathname: '/account/friends', params: { reiter: 'gesperrt' } }} />;
}
