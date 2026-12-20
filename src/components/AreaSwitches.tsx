import { FieldGroup } from './Content';
import { SwitchRow } from './Form';
import { setExtraShown, setModeHidden, setRoutineShown, useExtrasShown, useModes, useRoutineShown, type Mode } from '../data/features';
import { useRoutineAvailable } from '../data/routine';
import { useShowcaseEnabled } from '../data/showcase';
import { useStore } from '../data/store';

/**
 * Bereiche beim ersten Start (Onboarding Schritt 5, Maria Arkadieff, 2026-12-20): „Was möchtest Du? Ich möchte: …“.
 * Wortlaut der Zeilen von Maria. Jede Zeile setzt die vorhandenen Schalter unter Dein Konto › Funktionen, die dort
 * einzeln bleiben:
 * - mich organisieren: Routine und Kalender. Schaufenster-Termine hängen am Schaufenster, nicht hier.
 * - privat speichern: Modus Privat
 * - Gruppen: Modus Deine Gruppen
 * - online präsentieren: eigenes Schaufenster mit Digitaler Visitenkarte
 * - Posts von überall: Modus Überall
 * Der Kiez hat keine Zeile und bleibt an („es heißt ja KiezCoins“, Maria Arkadieff, 2026-12-20).
 */
export function AreaSwitches() {
  const { currentUserId } = useStore();
  const modes = useModes();
  const routineAvailable = useRoutineAvailable();
  const routineShown = useRoutineShown();
  const showcaseAvailable = useShowcaseEnabled();
  const extras = useExtrasShown();
  if (!currentUserId) return null;

  const modeRow = (mode: Mode, label: string, description: string) => {
    const on = modes.isVisible(mode);
    return (
      <SwitchRow
        key={mode}
        label={label}
        description={description}
        dimmed={!on}
        value={on}
        onValueChange={(v) => setModeHidden(currentUserId, mode, !v)}
      />
    );
  };

  return (
    <FieldGroup heading label="Ich möchte:">
      {routineAvailable ? (
        <SwitchRow
          label="mich organisieren"
          description="Routinen & Termine"
          dimmed={!routineShown}
          value={routineShown}
          onValueChange={(v) => {
            setRoutineShown(currentUserId, v);
            setExtraShown(currentUserId, 'kalender', v);
          }}
        />
      ) : null}
      {modeRow('private', 'privat für mich Fotos & Notizen speichern', 'Mein privater Feed mit Challenges & Posts')}
      {modeRow('groups', 'Aufgaben gemeinsam in Gruppen erledigen', 'Challenges & Posts für WG, Familie oder Betrieb')}
      {showcaseAvailable ? (
        <SwitchRow
          label="mich selbst online präsentieren"
          description="Schaufenster mit Terminen und Digitale Visitenkarte"
          dimmed={!extras.schaufenster}
          value={extras.schaufenster}
          onValueChange={(v) => setExtraShown(currentUserId, 'schaufenster', v)}
        />
      ) : null}
      {modeRow('everywhere', 'Posts von überall sehen', 'Der weite Feed')}
    </FieldGroup>
  );
}
