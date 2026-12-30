import { useEffect, useState } from 'react';

import { SwitchRow } from '@kiezcoins/ui/components/Form';
import { clearClaudeOk, loadClaudeOk, saveClaudeOk } from '../lib/readMessage';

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
