import { useRef } from 'react';
import { Platform, type GestureResponderEvent } from 'react-native';

/**
 * Halten öffnet das Menü einer Zeile. Im Browser mit dem Finger erst beim Loslassen: Öffnete es schon beim Halten,
 * fiele das Loslassen auf die Fläche hinter dem Menü und schlösse es sofort wieder (Durchsicht aller Kalender-Funktionen,
 * 2026-12-30: Halten an Habits, Stapel-Aufgaben, Terminen und Kästen im Raster tat im Handy-Browser nichts). In der App
 * öffnet es wie bisher schon beim Halten.
 */
export function useHoldMenu(open?: () => void) {
  const held = useRef(false);
  if (!open) return { onLongPress: undefined, onPressOut: undefined };
  if (Platform.OS !== 'web') return { onLongPress: open, onPressOut: undefined };
  return {
    onLongPress: () => {
      held.current = true;
    },
    onPressOut: (_e?: GestureResponderEvent) => {
      if (!held.current) return;
      held.current = false;
      open();
    },
  };
}
