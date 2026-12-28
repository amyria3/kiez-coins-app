import { Alert, Platform, Share } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { t } from '@kiezcoins/sprache/texts';

/**
 * Ergebnis eines Teilens. `shared`: Das Teilen-Menü hat übernommen. `cancelled`: Die Person hat es geschlossen.
 * `copied`: Der Browser lässt kein Teilen-Menü zu, der Text liegt in der Zwischenablage. `failed`: Weder Teilen noch
 * Kopieren ging.
 */
export type ShareResult = 'shared' | 'cancelled' | 'copied' | 'failed';

type ShareOptions = {
  /**
   * Zeigt selbst, dass kopiert wurde, etwa „Link kopiert“ im Knopf. Ohne sie erscheint ein kurzer Hinweis.
   */
  onCopied?: () => void;
};

/**
 * Teilen-Menü des Browsers. Chrome am Mac kennt `navigator.share`, lehnt es aber oft mit „NotAllowedError:
 * Permission denied“ ab (geprüft am 28.12.2026 in Marias Chrome, auch direkt nach dem Klick). Jede Ablehnung außer dem
 * Schließen durch die Person (`AbortError`) heißt deshalb: kein Teilen-Menü, weiter mit Kopieren.
 */
async function webShare(data: ShareData): Promise<'shared' | 'cancelled' | 'unavailable'> {
  const nav = typeof navigator === 'undefined' ? undefined : (navigator as Navigator & { canShare?: (d: ShareData) => boolean });
  if (typeof nav?.share !== 'function') return 'unavailable';
  try {
    if (nav.canShare && !nav.canShare(data)) return 'unavailable';
    await nav.share(data);
    return 'shared';
  } catch (error) {
    return (error as Error)?.name === 'AbortError' ? 'cancelled' : 'unavailable';
  }
}

/** Kopieren über ein unsichtbares Textfeld, für Browser ohne oder mit blockierter Zwischenablage-Schnittstelle */
function legacyCopy(text: string): boolean {
  if (typeof document === 'undefined') return false;
  const field = document.createElement('textarea');
  field.value = text;
  field.setAttribute('readonly', '');
  Object.assign(field.style, { position: 'fixed', top: '0', left: '0', opacity: '0', pointerEvents: 'none' });
  document.body.appendChild(field);
  field.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    field.remove();
  }
}

/**
 * Text in die Zwischenablage. Im Browser kann `navigator.clipboard.writeText` ohne Antwort hängen, solange das Fenster
 * nicht im Vordergrund ist; nach 1,5 Sekunden ohne Antwort gilt es als fehlgeschlagen. `true`, wenn der Text dort liegt.
 */
export async function copyText(text: string): Promise<boolean> {
  if (Platform.OS !== 'web') {
    try {
      return await Clipboard.setStringAsync(text);
    } catch {
      return false;
    }
  }
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    const ok = await Promise.race([
      navigator.clipboard.writeText(text).then(
        () => true,
        () => false,
      ),
      new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 1500)),
    ]);
    if (ok) return true;
  }
  return legacyCopy(text);
}

/** Rückfall im Browser: kopieren und Bescheid sagen. Fehlermeldung nur, wenn auch das nicht ging. */
async function copyInstead(text: string, what: 'link' | 'text', options?: ShareOptions): Promise<ShareResult> {
  if (await copyText(text)) {
    if (options?.onCopied) options.onCopied();
    else if (what === 'link') Alert.alert(t('Link kopiert'), t('Der Link liegt in der Zwischenablage. Füge ihn ein, wo Du ihn teilen willst.'));
    else Alert.alert(t('Kopiert'), t('Der Text liegt in der Zwischenablage. Füge ihn ein, wo Du ihn teilen willst.'));
    return 'copied';
  }
  Alert.alert(t('Teilen geht hier nicht'), t('Dein Browser kann weder teilen noch kopieren.'));
  return 'failed';
}

/**
 * Teilen über das Teilen-Menü des Systems. Im Browser ohne Teilen-Menü (Firefox, Chrome am Mac) kopiert der Knopf den
 * Text in die Zwischenablage und sagt Bescheid.
 */
export async function shareText(message: string, options?: ShareOptions): Promise<ShareResult> {
  if (Platform.OS !== 'web') {
    try {
      const result = await Share.share({ message });
      return result.action === Share.dismissedAction ? 'cancelled' : 'shared';
    } catch {
      return 'cancelled';
    }
  }
  const shared = await webShare({ text: message });
  if (shared !== 'unavailable') return shared;
  return copyInstead(message, 'text', options);
}

/**
 * Link teilen mit Titel und kurzem Text (2026-11-23: auf Telegram kam die Visitenkarte als nackter Link ohne Text und
 * ohne Vorschau an). Im Browser geht der Link als eigenes Feld `url` an das Teilen-Menü; so erkennen Messenger ihn als
 * Link und holen die Vorschau (og:image). In der Android-App steht er unter dem Text. Abbrechen im Menü kopiert nichts.
 * Ohne Teilen-Menü wird nur der Link kopiert, damit beim Einfügen die Vorschau kommt.
 */
export async function shareLink({ title, text, url }: { title?: string; text?: string; url: string }, options?: ShareOptions): Promise<ShareResult> {
  if (Platform.OS !== 'web') {
    try {
      const result = await Share.share({ title, message: text ? `${text}\n${url}` : url });
      return result.action === Share.dismissedAction ? 'cancelled' : 'shared';
    } catch {
      return 'cancelled';
    }
  }
  const shared = await webShare({ title, text, url });
  if (shared !== 'unavailable') return shared;
  return copyInstead(url, 'link', options);
}

/** Dateien ans Teilen-Menü des Browsers; `unavailable`, wenn der Browser das nicht kann oder ablehnt. */
export const shareFilesWeb = (data: ShareData) => webShare(data);
