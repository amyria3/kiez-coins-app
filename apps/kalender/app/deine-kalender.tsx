import { Redirect } from 'expo-router';

import { useSession } from '@kiezcoins/daten/lib/session';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { DESKTOP_MENU_WIDTH } from '@kiezcoins/ui/theme/layout';
import { useLook } from '@kiezcoins/ui/theme/look';
import { CalendarSources, ShareButton } from '../components/CalendarSources';

/**
 * Deine Kalender (Blatt F, Handy): was der Kalender zeigt, eigene und gemeinsame Kalender je mit Schalter. Am Desktop
 * steht dasselbe in der linken Spalte des Kalenders.
 */
export default function YourCalendars() {
  useLook();
  const goBack = useGoBack();
  const { loading, session } = useSession();
  if (loading) return null;
  if (!session) return <Redirect href="/willkommen" />;
  return (
    <SubScreen
      title="Deine Kalender"
      navigation="back"
      onLeadingPress={goBack}
      backLabel="Zurück zu Deinem Konto"
      column={DESKTOP_MENU_WIDTH}
      actions={<ShareButton />}
    >
      <CalendarSources me={session.user.id} />
    </SubScreen>
  );
}
