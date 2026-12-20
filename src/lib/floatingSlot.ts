import { useEffect, useSyncExternalStore } from 'react';

/**
 * Ein Platz für schwebende Konversationen der App, die von selbst kommen (2026-12-20). Nach dem Onboarding wollten
 * die Frage nach Benachrichtigungen (Web) und die Einladung zum Decknamen sonst gleichzeitig unten stehen. Wer zuerst
 * kommt, zeigt sich; die andere folgt, sobald die erste geschlossen ist.
 */
let owner: string | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** `want`: möchte sich zeigen. Gibt true zurück, solange diese Konversation den Platz hat. */
export function useFloatingSlot(id: string, want: boolean): boolean {
  const current = useSyncExternalStore(subscribe, () => owner, () => owner);
  useEffect(() => {
    if (want && owner === null) {
      owner = id;
      notify();
    } else if (!want && owner === id) {
      owner = null;
      notify();
    }
  }, [id, want, current]);
  useEffect(
    () => () => {
      if (owner === id) {
        owner = null;
        notify();
      }
    },
    [id],
  );
  return want && current === id;
}
