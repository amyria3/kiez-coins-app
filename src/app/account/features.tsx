import { Section } from '@kiezcoins/ui/components/Section';
import { FieldGroup, Notice } from '@kiezcoins/ui/components/Content';
import { CalendarSettings } from '@kiezcoins/routine/CalendarSettings';
import { CrosspostSwitches } from '../../components/CrosspostSwitches';
import { FeatureSwitches } from '../../components/FeatureSwitches';
import { QuickAccessChoice } from '../../components/QuickAccessChoice';
import { SubScreen } from '@kiezcoins/ui/components/SubScreen';
import { SwitchRow } from '@kiezcoins/ui/components/Form';
import { useCrosspostAvailable, useCrosspostEnabled } from '../../data/crosspost';
import { setExtraShown, useExtrasShown } from '../../data/features';
import { useCalendarAvailable, useCalendarOn } from '../../data/routine';
import { useShowcaseEnabled } from '../../data/showcase';
import { useStore } from '../../data/store';
import { useGoBack } from '@kiezcoins/ui/lib/goBack';
import { useLook } from '@kiezcoins/ui/theme/look';

/**
 * Route `account/features` (Dein Konto › Funktionen): Modi Privat, Gruppe und Kiez verbergen und einen
 * als Standard festlegen (Daria, 27.10.2026). Darunter die verbundenen Konten fürs Weiterposten (Daria, 09.11.2026)
 * und der Kalender (Daria, 2026-11-10).
 * Sprungziele `?abschnitt=weiterposten` und `?abschnitt=kalender` (Section.tsx).
 */
export default function FeaturesScreen() {
  useLook();
  const goBack = useGoBack();
  const { currentUserId } = useStore();
  // Weiterposten: für alle erst nach Freigabe, für Moderatorinnen schon zum Testen (Daria, 05.11.2026)
  const crosspostAvailable = useCrosspostAvailable();
  const crosspost = useCrosspostEnabled();
  // Feature `kalender`
  const calendarAvailable = useCalendarAvailable();
  const calendar = useCalendarOn();
  // Eigenes Schaufenster mit Visitenkarte (Daria, 01.12.2026): dieselbe Frage wie in der Einführung
  const showcaseAvailable = useShowcaseEnabled();
  const showcaseWanted = useExtrasShown().schaufenster;
  return (
    <SubScreen title="Funktionen" navigation="back" onLeadingPress={goBack}>
      {/* Gleich als Systemnachricht, ohne Frage davor (Maria, 20.12.2026: „Unnötige Frage“) */}
      <Notice message="Du kannst Funktionen der App ein- und ausschalten." />
      <FeatureSwitches>
        {/* Jede Plattform mit eigenem Schalter, die Einrichtung öffnet sich darunter (Daria, 2026-11-09) */}
        {/* Schalter für die ganze Funktion (Daria, 01.12.2026): Wer in der Einführung „Nein, danke“ sagt, schaltet sie hier wieder ein */}
        {showcaseAvailable ? (
          <Section id="schaufenster">
            <FieldGroup heading label="Schaufenster">
              <SwitchRow
                label="Eigenes Schaufenster"
                description="Öffentlicher Feed mit digitaler Visitenkarte, für Laden, Verein oder Club."
                value={showcaseWanted}
                onValueChange={(v) => currentUserId && setExtraShown(currentUserId, 'schaufenster', v)}
              />
              {showcaseWanted ? <QuickAccessChoice /> : null}
            </FieldGroup>
          </Section>
        ) : null}
        {crosspostAvailable ? (
          <Section id="weiterposten">
            <FieldGroup heading label="Weiterposten">
              <SwitchRow
                label="Weiterposten nutzen"
                value={crosspost}
                onValueChange={(v) => currentUserId && setExtraShown(currentUserId, 'weiterposten', v)}
              />
              {crosspost ? <CrosspostSwitches /> : null}
            </FieldGroup>
          </Section>
        ) : null}
        {calendarAvailable ? (
          <Section id="kalender">
            <FieldGroup heading label="Kalender">
              <SwitchRow
                label="Kalender nutzen"
                value={calendar}
                onValueChange={(v) => currentUserId && setExtraShown(currentUserId, 'kalender', v)}
              />
              {calendar ? <CalendarSettings /> : null}
            </FieldGroup>
          </Section>
        ) : null}
      </FeatureSwitches>
    </SubScreen>
  );
}
