import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, View } from 'react-native';

import type { ActionId } from '@kiezcoins/ui/lib/actions';
import type { ActionItem } from '@kiezcoins/ui/components/ActionMenu';
import { Pill } from '@kiezcoins/ui/components/Pill';
import { useReduceMotion } from '@kiezcoins/ui/lib/reduceMotion';
import { color, space, themed, withAlpha } from '@kiezcoins/ui/theme/tokens';

/**
 * Abhaken als Knöpfe in Tag, Stapel und Habits (Maria Arkadieff, 2026-12-30: „On Hover muss es sich in einen Button
 * oder so (oder in mehrere) verwandeln, und das zeigt die wichtigsten Optionen“, Fassung 2: „ohne den 3D Effekt, gern
 * animiert und der Kasten … gleiche Linienstärke, wie die Linien des Buttons“).
 *
 * Unter Titel und Zusatz wachsen in der Zeile zwei Knöpfe auf, ohne Rahmen (Maria Arkadieff, 2026-12-31: „Es ist ja
 * ein Item? Und es braucht kein Stroke UM die Buttons rum“): „Heute geschafft“ und der nächste Schritt, den das ••• der Zeile schon
 * anbietet (Aufgabe „Auf morgen“, Habit „Pausentag“, Vorschlag „Heute nicht“). Bietet das Menü ihn nicht an oder ist
 * die Zeile erledigt, bleibt eine Handlung, und das Zeichen hakt mit einem Klick ab oder nimmt zurück, ohne Knöpfe.
 *
 * Maus: Darüberfahren öffnet, Klick aufs Zeichen hakt ab. Finger: Tippen aufs Zeichen öffnet und schließt, Tippen
 * daneben schließt. Tastatur: Fokus aufs Zeichen öffnet, Tab führt zu den Knöpfen, Escape schließt. Die Knöpfe sind
 * dieselben bei jeder Breite (Regel „Bedienung nach Zeigegerät“). Höchstens eine Zeile je Liste zeigt sie; die Zeile
 * wächst animiert um ihre Höhe, mit „Bewegung reduzieren“ springt sie.
 */
type Scope = { open: string | null; show: (key: string) => void; hide: (key: string) => void; touch: () => void };
const TickScope = createContext<Scope | null>(null);

/** Eine Liste mit Kästen. Mit dem Finger schließt ein Tipp daneben; Tipps auf Zeichen und Knöpfe melden sich vorher */
export function TickPopScope({ children, style }: { children: ReactNode; style?: object }) {
  const [open, setOpen] = useState<string | null>(null);
  const inside = useRef(false);
  const scope = useMemo<Scope>(() => ({ open, show: setOpen, hide: (key) => setOpen((k) => (k === key ? null : k)), touch: () => (inside.current = true) }), [open]);
  return (
    <TickScope.Provider value={scope}>
      <View
        style={style}
        onTouchStart={() => {
          if (!inside.current) setOpen(null);
          inside.current = false;
        }}
      >
        {children}
      </View>
    </TickScope.Provider>
  );
}

/** So lange bleibt der Kasten, wenn die Maus vom Zeichen zu den Knöpfen wandert */
const POP_GRACE = 250;

/** Zweiter Knopf: nur diese Handlungen aus dem Menü, in den Wörtern des Menüs */
export type Second = Extract<ActionId, 'notToday' | 'pauseDay' | 'tomorrow'>;
const SECOND_LABEL: Record<Second, string> = { notToday: 'Heute nicht', pauseDay: 'Pausentag', tomorrow: 'Auf morgen' };

/**
 * Zeichen und Knöpfe einer Zeile. `sign(mouse, setHover)` kommt an den Knopf des Zeichens, `node` steht in der Spalte
 * des Titels unter Titel und Zusatz.
 */
export function useTickPop({ id, done, onTick, menu, second }: { id: string; done: boolean; onTick?: () => void; menu: ActionItem[]; second: Second }) {
  const scope = useContext(TickScope);
  const reduce = useReduceMotion();
  const other = done ? undefined : menu.find((m) => m.id === second);
  const can = !!onTick && !!scope && !!other;
  const open = can && scope!.open === id;
  const later = useRef<ReturnType<typeof setTimeout> | null>(null);
  const box = useRef<View>(null);
  const signRef = useRef<View>(null);
  const quiet = useRef(false);
  const stop = () => {
    if (later.current) clearTimeout(later.current);
    later.current = null;
  };
  const show = () => {
    stop();
    scope?.show(id);
  };
  const hide = (wait = 0) => {
    stop();
    if (!wait) scope?.hide(id);
    else later.current = setTimeout(() => scope?.hide(id), wait);
  };
  useEffect(() => stop, []);
  const mark = () => scope?.touch();
  // Fokus verlässt Zeichen und Knöpfe: zu
  const blur = (e: unknown) => {
    const next = (e as { nativeEvent?: { relatedTarget?: Node | null } }).nativeEvent?.relatedTarget;
    const inBox = (r: { current: unknown }) => !!next && !!(r.current as { contains?: (n: Node) => boolean } | null)?.contains?.(next);
    if (!inBox(box) && !inBox(signRef)) hide();
  };
  useEffect(() => {
    if (!open || Platform.OS !== 'web' || typeof document === 'undefined') return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      hide();
      // Zurück aufs Zeichen, ohne dass dessen Fokus den Kasten wieder öffnet
      quiet.current = true;
      (signRef.current as unknown as HTMLElement | null)?.focus?.();
      quiet.current = false;
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  });
  // Ein- und Ausblenden: Deckkraft und 4 nach oben, ohne Bewegung bei „Bewegung reduzieren“
  const fade = useRef(new Animated.Value(0)).current;
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (open) setShown(true);
    if (reduce) {
      fade.setValue(open ? 1 : 0);
      if (!open) setShown(false);
      return;
    }
    Animated.timing(fade, {
      toValue: open ? 1 : 0,
      duration: open ? 160 : 120,
      easing: open ? Easing.out(Easing.cubic) : Easing.in(Easing.quad),
      // Höhe lässt sich nicht mit dem nativen Treiber bewegen
      useNativeDriver: false,
    }).start(({ finished }) => {
      if (finished && !open) setShown(false);
    });
  }, [open, reduce, fade]);
  const sign = (mouse: boolean, setHover?: (on: boolean) => void) => ({
    ref: signRef,
    // Maus: Klick hakt ab; Finger: Tippen zeigt den Kasten
    onPress: () => (mouse || !can ? onTick?.() : open ? hide() : show()),
    onHoverIn: mouse ? () => (setHover?.(true), can && show()) : undefined,
    onHoverOut: mouse ? () => (setHover?.(false), can && hide(POP_GRACE)) : undefined,
    onFocus: (e: unknown) => {
      if (can && !quiet.current && (e as { target?: { matches?: (q: string) => boolean } }).target?.matches?.(':focus-visible')) show();
    },
    onBlur: can ? blur : undefined,
    onTouchStart: mark,
    accessibilityRole: mouse || !can ? ('checkbox' as const) : ('button' as const),
    accessibilityState: mouse || !can ? { checked: done } : { expanded: open },
  });
  // Höhe der Knöpfe, gemessen; die Zeile wächst um sie, die folgenden rücken mit
  const [height, setHeight] = useState(0);
  const node =
    can && shown ? (
      <Pressable
        ref={box}
        // Nur eine Fläche für Maus und Fokus, kein eigener Halt für Tab: der führt gleich zu den Knöpfen
        tabIndex={-1}
        accessible={false}
        onHoverIn={() => show()}
        onHoverOut={() => hide(POP_GRACE)}
        onBlur={blur}
        onTouchStart={mark}
        pointerEvents={open ? 'box-none' : 'none'}
      >
        {/* Beschnitt nur, solange die Höhe wächst oder schrumpft */}
        <Animated.View style={[styles.grow, { height: fade.interpolate({ inputRange: [0, 1], outputRange: [0, height] }), opacity: fade }]}>
          <View onLayout={(e) => setHeight(Math.ceil(e.nativeEvent.layout.height))} style={styles.acts}>
            <Pill
              label="Heute geschafft"
              icon="check"
              small
              onPress={() => {
                hide();
                onTick?.();
              }}
            />
            <Pill
              label={SECOND_LABEL[second]}
              small
              onPress={() => {
                hide();
                other?.onPress();
              }}
            />
          </View>
        </Animated.View>
      </Pressable>
    ) : null;
  return { open, can, sign, node };
}

/** Zeichen, solange der Kasten offen ist oder die Maus darauf steht: Ring, rund oder eckig wie das Zeichen */
export function HotSign({ square }: { square?: boolean }) {
  return <View style={[styles.hot, square && styles.hotSquare]} />;
}

/** Erledigt und offen zum Abhaken: groß genug für den Haken, passt in die Spalte der Zeichen (18) */
export const DONE = 16;

const styles = themed(() =>
  StyleSheet.create({
    hot: { width: DONE, height: DONE, borderRadius: DONE / 2, borderWidth: 1.5, borderColor: color.text.primary, backgroundColor: withAlpha(color.text.primary, 0.08) },
    hotSquare: { borderRadius: 3 },
    // Knöpfe in der Zeile unter Titel und Zusatz, ohne Rahmen darum (Maria Arkadieff, 2026-12-31: „wieso UNTER der
    // Linie? Es ist ja ein Item? Und es braucht kein Stroke UM die Buttons rum“)
    grow: { overflow: 'hidden' },
    acts: { flexDirection: 'row', flexWrap: 'wrap', gap: space[8], paddingTop: space[8] },
  }),
);
