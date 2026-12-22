import { Platform } from 'react-native';
import { isTouchWeb } from './touchWeb';

/**
 * Zweimal Enter schickt ab (Maria Arkadieff, 2026-12-23: „Second Enter in a message input should send away the
 * message“). Am Desktop setzt das erste Enter wie bisher eine neue Zeile; folgt direkt dahinter ein zweites, geht
 * die Nachricht ab, ohne die Zeilenumbrüche am Ende. Auf dem Handy, auch im Browser, bleibt alles, wie es ist.
 */
export const DOUBLE_ENTER = Platform.OS === 'web' && !isTouchWeb;

/**
 * Text, der abgeschickt werden soll, wenn `next` aus `prev` durch ein zweites Enter direkt nach einem ersten
 * entstanden ist, sonst null. Steht der Cursor mitten im Text, gilt dasselbe an dieser Stelle.
 */
export function doubleEnterText(prev: string, next: string): string | null {
  if (next.length !== prev.length + 1) return null;
  let i = 0;
  while (i < prev.length && prev[i] === next[i]) i++;
  // Eingefügt wurde next[i]; bei lauter gleichen Zeichen ist die Stelle nicht eindeutig, dann zählt die erste
  if (next[i] !== '\n' || prev[i - 1] !== '\n') return null;
  if (next.slice(i + 1) !== prev.slice(i)) return null;
  // Abgeschickt wird der Text vor dem zweiten Enter; der Umbruch am Ende fällt beim Senden weg (trim)
  return prev;
}
