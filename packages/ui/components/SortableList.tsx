import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { t } from '@kiezcoins/sprache/texts';
import { themed, color, space } from '@kiezcoins/ui/theme/tokens';
import { phXml } from './icons/phosphor';
import { dragPan } from '../lib/dragPan';

const web = Platform.OS === 'web';

/**
 * Liste zum Umsortieren per Ziehen (Daria, 2026-11-28: „diese drei Striche, die anzeigen, dass man was schieben kann“).
 * Rechts in jeder Zeile ein Griff mit drei Strichen; die Zeile hängt am Finger oder an der Maus, die anderen rücken
 * beiseite, beim Loslassen steht sie an der neuen Stelle. Zeilen dürfen verschieden hoch sein. Zuerst in der Druckbaren
 * Visitenkarte, seit 2026-12-01 auch in „Deine Gruppen“ und bei den Links im Formular des Schaufensters.
 *
 * Ohne Ziehen (2026-12-01, statt der Textlinks „Nach oben“ / „Nach unten“ im Formular): Screenreader bieten am Griff
 * die Aktionen „Nach oben“ und „Nach unten“ an, im Browser verschieben die Pfeiltasten die Zeile, wenn der Griff den
 * Fokus hat (Tab).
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
  // Höhe jeder Zeile samt Abstand (2026-12-01: Zeilen dürfen verschieden hoch sein, z. B. Felder mit offenem Schalter)
  const heights = useRef<number[]>([]);
  const size = (pos: number) => (heights.current[pos] ?? heights.current[0] ?? 64);
  // Neue Stelle: Die gezogene Zeile überholt einen Nachbarn, sobald sie über dessen halbe Höhe hinaus ist
  const target = (from: number, dy: number) => {
    let to = from;
    let rest = dy;
    while (rest > 0 && to < count - 1 && rest > size(to + 1) / 2) rest -= size(++to);
    while (rest < 0 && to > 0 && -rest > size(to - 1) / 2) rest += size(--to);
    return to;
  };
  const to = drag ? target(drag.from, drag.dy) : -1;
  const shift = (pos: number) => {
    if (!drag || pos === drag.from) return drag ? drag.dy : 0;
    if (drag.from < pos && pos <= to) return -size(drag.from);
    if (to <= pos && pos < drag.from) return size(drag.from);
    return 0;
  };
  return (
    <View style={{ gap }}>
      {Array.from({ length: count }, (_, pos) => (
        <View
          key={itemKey(pos)}
          onLayout={(e) => (heights.current[pos] = e.nativeEvent.layout.height + gap)}
          style={[styles.row, { transform: [{ translateY: shift(pos) }] }, drag?.from === pos && styles.dragging]}
        >
          <View style={styles.flex}>
            {renderItem(
              pos,
              count > 1 ? (
                <DragHandle
                  label={handleLabel(pos)}
                  canUp={pos > 0}
                  canDown={pos < count - 1}
                  onStep={(by) => onMove(pos, pos + by)}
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
function DragHandle({
  label,
  canUp,
  canDown,
  onStep,
  onDrag,
  onDrop,
}: {
  label: string;
  canUp: boolean;
  canDown: boolean;
  /** Eine Stelle nach oben (-1) oder unten (+1), für Screenreader und Pfeiltasten */
  onStep: (by: -1 | 1) => void;
  onDrag: (dy: number) => void;
  onDrop: (dy: number) => void;
}) {
  const latest = useRef({ onDrag, onDrop });
  latest.current = { onDrag, onDrop };
  const pan = useMemo(
    () =>
      dragPan({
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
    <View
      accessible
      accessibilityLabel={label}
      accessibilityActions={[...(canUp ? [{ name: 'up', label: t('Nach oben') }] : []), ...(canDown ? [{ name: 'down', label: t('Nach unten') }] : [])]}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === 'up' && canUp) onStep(-1);
        if (e.nativeEvent.actionName === 'down' && canDown) onStep(1);
      }}
      focusable={web}
      {...(web
        ? {
            onKeyDown: (e: { key: string; preventDefault: () => void }) => {
              if (e.key === 'ArrowUp' && canUp) {
                e.preventDefault();
                onStep(-1);
              } else if (e.key === 'ArrowDown' && canDown) {
                e.preventDefault();
                onStep(1);
              }
            },
          }
        : {})}
      style={[styles.handle, web && HANDLE_WEB]}
      {...pan.panHandlers}
    >
      <SvgXml xml={phXml('list', color.text.primary)} width={22} height={22} />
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
