import { useRef, useState } from "react";
import {
  PanResponder,
  Platform,
  type GestureResponderHandlers,
} from "react-native";

import { edgeBacks, edgeStarts } from './edgeSwipeRule';

/**
 * Zurückwischen vom linken Rand am iPhone für Inhalt, der keine eigene Seite ist (Zelle fürs Bearbeiten im Kalender,
 * kiez-coins-app #1522: Dort ging Zurückwischen nicht mehr, weil es keine eigene Seite mehr gibt). Andere Plattformen
 * bekommen nichts: Android hat die Zurück-Taste, der Browser „Schließen“.
 */
export function useEdgeSwipeBack(
  onBack: (() => void) | null,
): GestureResponderHandlers | Record<string, never> {
  const back = useRef(onBack);
  back.current = onBack;
  const start = useRef(0);
  // Einmal angelegt: Was sich ändert, steht in den Refs
  const [pan] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponderCapture: (e) => {
        start.current = e.nativeEvent.pageX;
        return false;
      },
      onMoveShouldSetPanResponderCapture: (_e, g) =>
        !!back.current && edgeStarts(start.current, g.dx, g.dy),
      onPanResponderTerminationRequest: () => false,
      onPanResponderRelease: (_e, g) => {
        if (edgeBacks(g.dx, g.vx)) back.current?.();
      },
    }),
  );
  return Platform.OS === "ios" ? pan.panHandlers : {};
}
