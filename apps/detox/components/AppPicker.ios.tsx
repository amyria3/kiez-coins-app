import { DeviceActivitySelectionSheetView } from 'react-native-device-activity';

import { t } from '@kiezcoins/sprache/texts';

/**
 * Apples eigene App-Liste als Blatt mit „Abbrechen“ und „Fertig“. Detox sieht nur eine verschlüsselte Auswahl, nie die
 * Namen der Apps. Unsichtbarer Anker, das Blatt öffnet iOS.
 */
export function AppPicker({ selection, onChange, onClose }: { selection: string | null; onChange: (selection: string) => void; onClose: () => void }) {
  return (
    <DeviceActivitySelectionSheetView
      style={{ width: 1, height: 1, position: 'absolute' }}
      headerText={t('Welche Apps sperren?')}
      familyActivitySelection={selection}
      onSelectionChange={(e) => {
        const s = e.nativeEvent.familyActivitySelection;
        if (s) onChange(s);
      }}
      onDismissRequest={onClose}
    />
  );
}
