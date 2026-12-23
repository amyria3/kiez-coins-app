/**
 * Web und Tests: kein Expo-Push. Die echte Fassung für die Android-App steht in `pushNative.native.ts`
 * (Metro wählt sie dort von selbst). Die Web-App nutzt Web-Push (`push.ts`).
 */
export const nativePushOn = async (): Promise<boolean> => false;
export const nativePushDenied = async (): Promise<boolean> => false;
export const nativePushAllowed = async (): Promise<boolean> => false;
export const enableNativePush = async (): Promise<boolean> => false;
export const disableNativePush = async (): Promise<void> => undefined;
export const nativePushToken = async (): Promise<string | null> => null;
/** Web: Der Service Worker sieht die offene Seite selbst (public/sw.js) */
export const setOpenPath = (_path: string): void => undefined;
export const onPushOpen = (_open: (url: string) => void): (() => void) => () => undefined;

/**
 * Web-App: Ein Service Worker kann zu einer Mitteilung keinen eigenen Ton abspielen (die Option `sound` setzt kein
 * Browser um). Ist die App in einem Fenster offen, meldet `public/sw.js` eine Erinnerung dorthin, und die App miaut
 * selbst (Maria, 2026-12-21). Ohne offenes Fenster bleibt es beim Ton des Systems.
 */
export function onReminderPush(play: () => void): () => void {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return () => undefined;
  const listener = (event: MessageEvent) => {
    if ((event.data as { type?: string } | null)?.type === 'reminder') play();
  };
  navigator.serviceWorker.addEventListener('message', listener);
  return () => navigator.serviceWorker.removeEventListener('message', listener);
}
