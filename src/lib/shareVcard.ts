import { Alert, Platform } from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { shareFilesWeb } from '@kiezcoins/daten/lib/share';
import { t } from '@kiezcoins/sprache/texts';

/**
 * Gibt die Visitenkarte als vCard-Datei an das Teilen-Menü des Geräts weiter. `unavailable` heißt: Der Browser kann
 * Dateien nicht teilen oder lehnt es ab (Chrome am Mac, 28.12.2026: „Permission denied“); dann entscheidet der Aufruf,
 * was stattdessen geschieht.
 */
export async function shareVcard(vcard: string, fileName: string, title: string): Promise<'shared' | 'cancelled' | 'unavailable'> {
  if (Platform.OS === 'web') {
    const file = new globalThis.File([vcard], fileName, { type: 'text/vcard;charset=utf-8' });
    return shareFilesWeb({ files: [file], title });
  }

  if (!(await Sharing.isAvailableAsync())) {
    Alert.alert(t('Teilen nicht verfügbar'), t('Auf diesem Gerät ist kein Teilen-Menü verfügbar.'));
    return 'unavailable';
  }

  const file = new File(Paths.cache, `kiezcoins-${Date.now()}-${fileName.replace(/[^a-zA-Z0-9._-]/g, '-')}`);
  try {
    file.create({ overwrite: true });
    await file.write(vcard);
    await Sharing.shareAsync(file.uri, { mimeType: 'text/vcard', dialogTitle: title, UTI: 'public.vcard' });
    return 'shared';
  } finally {
    if (file.exists) file.delete();
  }
}
