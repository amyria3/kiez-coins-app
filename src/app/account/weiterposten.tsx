import { Redirect } from 'expo-router';
import { useLook } from '../../theme/look';

/**
 * Route `account/weiterposten`: Die verbundenen Konten stehen seit 2026-11-09 unter Dein Konto › Funktionen, je
 * Plattform mit Schalter (Daria). Alte Links führen dorthin.
 */
export default function CrosspostAccounts() {
  useLook();
  return <Redirect href="/account/features" />;
}
