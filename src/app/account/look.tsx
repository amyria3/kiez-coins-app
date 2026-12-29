import { Notice } from '@kiezcoins/ui/components/Content';
import { LookChoice } from '@kiezcoins/ui/components/LookChoice';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { useLook } from '@kiezcoins/ui/theme/look';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';

/**
 * Route `account/look` (Dein Konto › Look, Daria, 2026-11-25): Kiez oder Mono, Light-Modus vorerst ausgeblendet. Ein Wechsel
 * greift sofort, ohne Neustart (2026-11-30, theme/look.ts). Im Web wählt der Link `?look=mono` (oder `kiez`) vor.
 * Für Kiez darunter hell, dunkel oder wie das Gerät (Dark Mode, Daria, 2026-11-30), im Web auch per `?erscheinung=`.
 * Die Auswahl selbst steht in `@kiezcoins/ui/components/LookChoice`, der Kalender nutzt sie auch.
 */
export default function LookScreen() {
  useLook();
  const goBack = useGoBack();
  return (
    <SubScreen title="Look" navigation="back" onLeadingPress={goBack}>
      <Notice message="Wie soll KiezCoins für Dich aussehen?" />
      <LookChoice />
    </SubScreen>
  );
}
