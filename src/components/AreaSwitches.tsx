import { useEffect } from 'react';

import { FieldGroup } from './Content';
import { SwitchRow } from './Form';
import { applyAreaStart, setExtraShown, setFaceShown, setModeHidden, setRoutineShown, useExtrasShown, useFaceShown, useModes, useRoutineShown, type Mode } from '../data/features';
import { useFeature } from '../data/unlock';
import { useRoutineAvailable } from '../data/routine';
import { useShowcaseEnabled } from '../data/showcase';
import { useStore } from '../data/store';

/**
 * Bereiche beim ersten Start (Onboarding Schritt 2, Maria Arkadieff, 2026-12-20): „Was möchtest Du? Ich möchte: …“.
 * Wortlaut der Zeilen von Maria. Jede Zeile setzt die vorhandenen Schalter unter Dein Konto › Funktionen, die dort
 * einzeln bleiben:
 * - mich organisieren: Routine und Kalender, beginnt aus. Schaufenster-Termine hängen am Schaufenster, nicht hier.
 *   Darunter, nur wenn es an ist: „Schau mich an“, der Stimmungsknopf der Routine (Maria Arkadieff, 2026-12-22), beginnt
 *   aus. Ist er an, kommt nach diesem Schritt das Hallo des Katers (onboarding/gesicht).
 * - privat speichern: Modus Privat, beginnt aus
 * - Gruppen: Modus Deine Gruppen
 * - online präsentieren: eigenes Schaufenster mit Digitaler Visitenkarte
 * - Posts von überall: Modus Überall, beginnt aus
 * Der Kiez hat keine Zeile und bleibt an („es heißt ja KiezCoins“, Maria Arkadieff, 2026-12-20).
 */
export function AreaSwitches() {
  const { currentUserId } = useStore();
  const modes = useModes();
  const routineAvailable = useRoutineAvailable();
  const routineShown = useRoutineShown();
  const showcaseAvailable = useShowcaseEnabled();
  const extras = useExtrasShown();
  const faceAvailable = useFeature('gesicht');
  const faceShown = useFaceShown();
  // Organisieren, Privat und Überall beginnen aus (Maria Arkadieff, 2026-12-20), einmal je Konto, sobald der Stand geladen ist
  useEffect(() => {
    if (currentUserId && modes.ready) applyAreaStart(currentUserId);
  }, [currentUserId, modes.ready]);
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
          description="Routine, Erinnerungen & Termine"
          dimmed={!routineShown}
          value={routineShown}
          onValueChange={(v) => {
            setRoutineShown(currentUserId, v);
            setExtraShown(currentUserId, 'kalender', v);
          }}
        />
      ) : null}
      {routineAvailable && routineShown && faceAvailable ? (
        <SwitchRow
          label="mich vom Kater anschauen lassen"
          description="Er schaut Dich über die Kamera an und sagt, was er sieht. Das Bild bleibt auf Deinem Gerät."
          dimmed={!faceShown}
          value={faceShown}
          onValueChange={(v) => setFaceShown(currentUserId, v)}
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
