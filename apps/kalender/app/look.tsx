import { Redirect } from 'expo-router';

import { useSession } from '@kiezcoins/daten/lib/session';
import { LookChoice } from '@kiezcoins/ui/components/LookChoice';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { DESKTOP_MENU_WIDTH } from '@kiezcoins/ui/theme/layout';
import { useLook } from '@kiezcoins/ui/theme/look';

/**
 * Look im Kalender (Maria, 2026-12-29: „Andere Looks fehlen?“): dieselbe Auswahl wie in KiezCoins unter Dein Konto › Look.
 * Ohne eigene Wahl startet der Kalender hell (`preferShade` in _layout.tsx).
 */
export default function LookScreen() {
  useLook();
  const goBack = useGoBack();
  const { loading, session } = useSession();
  if (loading) return null;
  if (!session) return <Redirect href="/willkommen" />;
  return (
    <SubScreen title="Look" navigation="back" onLeadingPress={goBack} backLabel="Zurück zu Deinem Konto" column={DESKTOP_MENU_WIDTH}>
      <LookChoice />
    </SubScreen>
  );
}
