/**
 * Adressen von außen, bevor Expo Router sie öffnet. Die Share Extension (expo-share-intent, 2026-12-29) öffnet die App
 * mit `kiezcoinscalendar://dataUrl=…ShareKey`; das ist keine Seite. Der Text kommt über `useShareIntake` an, die App
 * bleibt so lange auf der Seite, auf der sie ist (sonst „Diese Seite gibt es nicht“).
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  return path.includes('dataUrl=') ? '/' : path;
}
