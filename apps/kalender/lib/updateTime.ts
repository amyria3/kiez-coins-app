import * as Updates from 'expo-updates';

/** Wann das laufende Update veröffentlicht wurde („23:05“), für die Messwerte im Fenster „Sprechen“; im Build selbst „Build“ */
export function runningUpdate(): string {
  if (Updates.isEmbeddedLaunch || !Updates.createdAt) return 'Build';
  const d = Updates.createdAt;
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}. ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
