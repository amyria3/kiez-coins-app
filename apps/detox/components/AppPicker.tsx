import { useEffect } from 'react';
import { Alert } from 'react-native';

import { t } from '@kiezcoins/sprache/texts';

/** Ohne iPhone gibt es Apples App-Liste nicht (Browser-Vorschau): Hinweis statt Auswahl */
export function AppPicker({ onClose }: { selection: string | null; onChange: (selection: string) => void; onClose: () => void }) {
  useEffect(() => {
    Alert.alert(t('Nur auf dem iPhone'), t('Die Apps wählst Du in Apples Liste auf dem iPhone.'));
    onClose();
  }, [onClose]);
  return null;
}
