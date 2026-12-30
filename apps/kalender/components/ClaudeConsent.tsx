import { useEffect, useState } from 'react';

import { SwitchRow } from '@kiezcoins/ui/components/Form';
import { clearClaudeOk, loadClaudeOk, saveClaudeOk } from '../lib/readMessage';
import { clearSpeechClaudeOk, loadSpeechClaudeOk, saveSpeechClaudeOk } from '../lib/speechClaude';

/**
 * Einwilligung für „Mit Claude probieren“ (Seite „Aus einer Nachricht“) an- und abschalten. Der Widerruf muss so
 * leicht sein wie das Einwilligen (Art. 7 Abs. 3 DSGVO); die Einwilligung gilt für dieses Gerät, wie die Frage davor.
 */
export function ClaudeConsent() {
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => {
    void loadClaudeOk().then(setOn);
  }, []);
  if (on === null) return null;
  return (
    <SwitchRow
      label="Nachrichten von Claude auswerten lassen"
      description="Um frei formulierte Termine erkennen zu können, schickt KiezCoins die Nachricht an Anthropic, den Anbieter von Claude. Ist der Schalter aus, fragt der Kalender vorher."
      value={on}
      onValueChange={(next) => {
        setOn(next);
        void (next ? saveClaudeOk() : clearClaudeOk());
      }}
    />
  );
}

/**
 * Zustimmung für Sprechen mit Claude an- und abschalten (Maria Arkadieff, 2026-12-30). Erteilt wird sie im Fenster
 * mit dem ersten Tippen auf „Von Claude auswerten lassen“, wenn ein Satz auf dem Gerät offen bleibt; hier lässt sie sich jederzeit widerrufen oder vorab geben.
 */
export function SpeechClaudeConsent() {
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => {
    void loadSpeechClaudeOk().then(setOn);
  }, []);
  if (on === null) return null;
  return (
    <SwitchRow
      label="Sätze von Claude auswerten lassen"
      description="Für frei gesprochene Sätze und Korrekturen schickt KiezCoins den erkannten Satz mit Titel und Zeit passender Termine an Anthropic, den Anbieter von Claude. Die Aufnahme bleibt auf Deinem Gerät. Gesendet wird nur, wenn Du „Von Claude auswerten lassen“ antippst. Ist der Schalter aus, fragt das Fenster dabei vorher."
      value={on}
      onValueChange={(next) => {
        setOn(next);
        void (next ? saveSpeechClaudeOk() : clearSpeechClaudeOk());
      }}
    />
  );
}
