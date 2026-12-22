// Ohne react-native, damit die Tests es laden können (lib/doubleEnter.ts)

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
