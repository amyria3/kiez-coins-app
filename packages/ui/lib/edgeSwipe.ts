import { useRef, useState } from 'react';
import { PanResponder, Platform, type GestureResponderHandlers } from 'react-native';

import { edgeBacks } from './edgeSwipeRule';

/**
 * Zurückwischen vom linken Rand am iPhone für Inhalt, der keine eigene Seite ist (Zelle fürs Bearbeiten im Kalender,
 * kiez-coins-app #1522: Dort ging Zurückwischen nicht mehr, weil es keine eigene Seite mehr gibt). Die Handler gehören
 * auf einen schmalen Streifen am linken Rand (`EDGE_FROM` breit) über dem Inhalt: Lauschte der Inhalt selbst, hielt
 * am iPhone die Rollfläche darin die Geste fest, bevor sie ankam (Simulator, 2026-12-30). Andere Plattformen bekommen
 * `null`: Android hat die Zurück-Taste, der Browser „Schließen“.
 */
export function useEdgeSwipeBack(onBack: (() => void) | null): GestureResponderHandlers | null {
  const back = useRef(onBack);
  back.current = onBack;
  // Einmal angelegt: Was sich ändert, steht im Ref
  const [pan] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => !!back.current,
      onMoveShouldSetPanResponder: () => !!back.current,
      onPanResponderTerminationRequest: () => false,
      onPanResponderRelease: (_e, g) => {
        if (edgeBacks(g.dx, g.vx)) back.current?.();
      },
    }),
  );
  return Platform.OS === 'ios' && onBack ? pan.panHandlers : null;
}
