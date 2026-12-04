import { Alert, Platform } from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { saveVcard } from './saveVcard';
import { t } from '../data/texts';

/** Gibt die Visitenkarte als vCard-Datei an das Teilen-Menü des Geräts weiter. */
export async function shareVcard(vcard: string, fileName: string, title: string): Promise<void> {
  if (Platform.OS === 'web') {
    const file = new globalThis.File([vcard], fileName, { type: 'text/vcard;charset=utf-8' });
    const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
    if (typeof nav.share === 'function' && nav.canShare?.({ files: [file] })) {
      try {
        await nav.share({ files: [file], title });
      } catch (error) {
        if ((error as Error)?.name !== 'AbortError') throw error;
      }
      return;
    }
    saveVcard(vcard, fileName);
    Alert.alert(t('Kontaktdatei gespeichert'), t('Dieser Browser kann die Datei nicht direkt teilen. Du findest die Visitenkarte in Deinen Downloads und kannst sie von dort weitergeben.'));
    return;
  }

  if (!(await Sharing.isAvailableAsync())) {
    Alert.alert(t('Teilen nicht verfügbar'), t('Auf diesem Gerät ist kein Teilen-Menü verfügbar.'));
    return;
  }

  const file = new File(Paths.cache, `kiezcoins-${Date.now()}-${fileName.replace(/[^a-zA-Z0-9._-]/g, '-')}`);
  try {
    file.create({ overwrite: true });
    await file.write(vcard);
    await Sharing.shareAsync(file.uri, { mimeType: 'text/vcard', dialogTitle: title, UTI: 'public.vcard' });
  } finally {
    if (file.exists) file.delete();
  }
}
