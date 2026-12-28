import { Platform } from 'react-native';
import { isTouchWeb } from '@kiezcoins/ui/lib/touchWeb';

export { doubleEnterText } from './doubleEnterText';

/**
 * Zweimal Enter schickt ab (Maria Arkadieff, 2026-12-23: „Second Enter in a message input should send away the
 * message“). Am Desktop setzt das erste Enter wie bisher eine neue Zeile; folgt direkt dahinter ein zweites, geht
 * die Nachricht ab, ohne die Zeilenumbrüche am Ende. Auf dem Handy, auch im Browser, bleibt alles, wie es ist.
 */
export const DOUBLE_ENTER = Platform.OS === 'web' && !isTouchWeb;
