import { useMemo, useRef, useState, type ReactNode } from 'react';
import { PanResponder, Platform, StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { themed, color, space } from '../theme/tokens';
import { phXml } from './icons/phosphor';

const web = Platform.OS === 'web';

/**
 * Liste zum Umsortieren per Ziehen (Daria, 2026-11-28: „diese drei Striche, die anzeigen, dass man was schieben kann“).
 * Rechts in jeder Zeile ein Griff mit drei Strichen; die Zeile hängt am Finger oder an der Maus, die anderen rücken
 * beiseite, beim Loslassen steht sie an der neuen Stelle. Alle Zeilen sind gleich hoch. Zuerst in der Druckbaren
 * Visitenkarte, seit 2026-12-01 auch in „Deine Gruppen“.
 */
export function SortableList({
  count,
  itemKey,
  renderItem,
  onMove,
  handleLabel,
  gap = space[8],
}: {
  count: number;
  /** Fester Schlüssel je Eintrag, damit nach dem Umsortieren nichts an der falschen Zeile hängen bleibt */
  itemKey: (pos: number) => string;
  /** `handle`: der Griff, den die Zeile rechts in ihren Rahmen setzt */
  renderItem: (pos: number, handle: ReactNode) => ReactNode;
  onMove: (from: number, to: number) => void;
  handleLabel: (pos: number) => string;
  /** Abstand zwischen den Zeilen; 0, wenn die Zeilen selbst Linien tragen */
  gap?: number;
}) {
  const [drag, setDrag] = useState<{ from: number; dy: number } | null>(null);
  // Höhe einer Zeile samt Abstand, gemessen an der ersten Zeile
  const step = useRef(64);
  const target = (from: number, dy: number) => Math.max(0, Math.min(count - 1, from + Math.round(dy / step.current)));
  const to = drag ? target(drag.from, drag.dy) : -1;
  const shift = (pos: number) => {
    if (!drag || pos === drag.from) return drag ? drag.dy : 0;
    if (drag.from < pos && pos <= to) return -step.current;
    if (to <= pos && pos < drag.from) return step.current;
    return 0;
  };
  return (
    <View style={{ gap }}>
      {Array.from({ length: count }, (_, pos) => (
        <View
          key={itemKey(pos)}
          onLayout={pos === 0 ? (e) => (step.current = e.nativeEvent.layout.height + gap) : undefined}
          style={[styles.row, { transform: [{ translateY: shift(pos) }] }, drag?.from === pos && styles.dragging]}
        >
          <View style={styles.flex}>
            {renderItem(
              pos,
              count > 1 ? (
                <DragHandle
                  label={handleLabel(pos)}
                  onDrag={(dy) => setDrag({ from: pos, dy })}
                  onDrop={(dy) => {
                    setDrag(null);
                    onMove(pos, target(pos, dy));
                  }}
                />
              ) : null,
            )}
          </View>
        </View>
      ))}
    </View>
  );
}

/** Griff mit drei Strichen; meldet, wie weit er nach oben oder unten gezogen wird */
function DragHandle({ label, onDrag, onDrop }: { label: string; onDrag: (dy: number) => void; onDrop: (dy: number) => void }) {
  const latest = useRef({ onDrag, onDrop });
  latest.current = { onDrag, onDrop };
  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onStartShouldSetPanResponderCapture: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => latest.current.onDrag(0),
        onPanResponderMove: (_e, g) => latest.current.onDrag(g.dy),
        onPanResponderRelease: (_e, g) => latest.current.onDrop(g.dy),
        onPanResponderTerminate: (_e, g) => latest.current.onDrop(g.dy),
      }),
    [],
  );
  return (
    <View accessible accessibilityLabel={label} style={[styles.handle, web && HANDLE_WEB]} {...pan.panHandlers}>
      <SvgXml xml={phXml('list', color.text.primary)} width={22} height={22} accessible={false} />
    </View>
  );
}

// Im Browser: Hand als Mauszeiger, und Ziehen am Handy scrollt nicht die Seite (Web-CSS, das StyleSheet nicht kennt)
const HANDLE_WEB = { cursor: 'grab', touchAction: 'none', userSelect: 'none' } as object;

const styles = themed(() => StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  dragging: { zIndex: 1, opacity: 0.9 },
  // Bis an den Rand der Zeile, damit die Fläche zum Greifen groß bleibt
  handle: { width: 40, height: 40, marginVertical: -space[8], marginRight: -space[8], alignItems: 'center', justifyContent: 'center' },
}));
