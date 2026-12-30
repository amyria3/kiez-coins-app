import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform } from 'react-native';

import { dragPan } from './dragPan';

/**
 * Anheben und Ziehen, für beide Apps (seit 2026-12-29 im Paket; vorher in `src/components/routine/cards.tsx`).
 *
 * Karten der Routine (Daria, 2026-11-13): Kurz halten hebt die Karte an wie einen Zettel, dann rechts erledigt, links
 * abbrechen, oben später. Maria, 2026-12-21: „wischen einfacher machen“. Vorher 88 pt nach 350 ms Halten, jetzt 64 pt
 * nach 250 ms.
 *
 * Zwei weitere Arten für Zeilen im Kalender:
 * - `track`: Halten hebt die Zeile an, sie folgt dem Finger senkrecht, die Liste entscheidet beim Loslassen, wo sie
 *   landet (Vorschläge einschieben, Maria Arkadieff, 2026-12-29: „einschieben geht über greifen und schieben. Das
 *   animiert“). Loslassen ohne Bewegung ruft `still`, etwa für die Wahl, die sonst Halten öffnet.
 * - `hold: false`: Wischen ohne Halten. Ein waagerechter Zug ab `SWIPE_SLOP` beginnt, senkrecht scrollt die Liste
 *   weiter (Plan Wischen im Tag, 2026-12-29).
 * - `track` mit `right`/`left`: beides an einer Zeile. Halten und Ziehen nimmt die Zeile senkrecht mit, ein
 *   waagerechter Zug ohne Halten wischt (Vorschläge: greifen schiebt ein, wischen hakt ab).
 */
import { LIFT_MS, SWIPE_SLOP, DRAG_AT, UP_FACTOR, UP_ROOM } from './liftDragSizes';
import { movedTooFar, pointOf, type TapPoint } from './tapGuard';

export { DRAG_AT, LIFT_MS, SWIPE_SLOP, UP_FACTOR, UP_ROOM };

/** Solange etwas angehoben ist, scrollen weder die Reihe noch die Seite */
export const DragLock = createContext<(on: boolean) => void>(() => {});

export type DragActions = {
  right?: () => void;
  left?: () => void;
  up?: () => void;
};

/** Senkrecht mitziehen; `end` sagt, wohin die Zeile gleitet, bevor `done` die neue Reihenfolge zeigt */
export type DragTrack = {
  /** `pageY`: wo der Finger auf der Seite steht, fürs Mitrollen am Rand */
  move: (dy: number, pageY?: number) => void;
  end: (dy: number) => { to: number; done: () => void } | null;
  /** Angehoben und ohne Ziehen losgelassen */
  still?: () => void;
  /** Das System hat das Ziehen abgebrochen: nichts ändert sich */
  cancel?: () => void;
  /** Bewegung reduzieren: nichts gleitet, die Zeile steht sofort am Ziel */
  reduce?: boolean;
};

export function useLiftDrag(
  actions: DragActions,
  { hold = true, track, reduce = false }: { hold?: boolean; track?: DragTrack; reduce?: boolean } = {},
) {
  const lock = useContext(DragLock);
  const native = Platform.OS !== 'web';
  const pos = useRef(new Animated.ValueXY()).current;
  const lift = useRef(new Animated.Value(0)).current;
  const [lifted, setLifted] = useState(false);
  // Gewischt statt angehoben: Die Zeile gleitet waagerecht über die Fläche dahinter
  const [swiping, setSwiping] = useState(false);
  const state = useRef({
    lifted: false,
    dragging: false,
    skipPress: false,
    swiping: false,
    timer: null as ReturnType<typeof setTimeout> | null,
    startY: null as number | null,
    from: null as TapPoint,
  });
  const now = useRef({ actions, track, hold, reduce });
  useEffect(() => {
    now.current = { actions, track, hold, reduce };
  });
  const on = !!(actions.right || actions.left || actions.up || track);
  // Im Browser zählt für das Scrollen nur, was beim Aufsetzen des Fingers galt. Solange die Karte angehoben ist, hält
  // deshalb ein eigener Zuhörer jede Fingerbewegung vom Scrollen ab (Daria, 2026-11-13: „Seite scrollt mit“).
  useEffect(() => {
    if (!lifted || Platform.OS !== 'web' || typeof document === 'undefined') return;
    const stop = (e: Event) => e.preventDefault();
    document.addEventListener('touchmove', stop, { passive: false });
    return () => document.removeEventListener('touchmove', stop);
  }, [lifted]);

  const settle = () => {
    state.current.lifted = false;
    setLifted(false);
    if (state.current.swiping) {
      state.current.swiping = false;
      setSwiping(false);
    }
    lock(false);
  };
  const drop = () => {
    settle();
    // Bewegung reduzieren: sofort zurück, nichts federt
    if (now.current.reduce) {
      pos.setValue({ x: 0, y: 0 });
      lift.setValue(0);
      return;
    }
    Animated.parallel([
      Animated.spring(pos, {
        toValue: { x: 0, y: 0 },
        useNativeDriver: native,
        bounciness: 4,
      }),
      Animated.spring(lift, {
        toValue: 0,
        useNativeDriver: native,
        bounciness: 4,
      }),
    ]).start();
  };
  // Nie mit gesperrter Seite zurückbleiben, auch wenn die Karte verschwindet
  useEffect(
    () => () => {
      if (state.current.timer) clearTimeout(state.current.timer);
      if (state.current.lifted) lock(false);
    },
    [lock],
  );
  const raise = () => {
    state.current.lifted = true;
    setLifted(true);
    lock(true);
    // Mitziehen: Die Liste weiß ab jetzt, welche Zeile oben liegt
    now.current.track?.move(0);
    if (now.current.track?.reduce) lift.setValue(1);
    else
      Animated.spring(lift, {
        toValue: 1,
        useNativeDriver: native,
        bounciness: 6,
      }).start();
  };
  const pressIn = (e?: { nativeEvent?: { pageX?: number; pageY?: number } }) => {
    state.current.skipPress = false;
    state.current.from = pointOf(e);
    // Wo der Finger aufsetzte: Das Ziehen beginnt erst nach ein paar Punkten, die Zeile bleibt trotzdem unter dem Finger
    state.current.startY = e?.nativeEvent?.pageY ?? null;
    if (!on || !hold) return;
    if (state.current.timer) clearTimeout(state.current.timer);
    state.current.timer = setTimeout(raise, LIFT_MS);
  };
  // Angehoben, ohne dass das Ziehen begann, aber der Finger ist gewandert: Dann hat meist die Liste den Zug bekommen
  // (iPhone, Simulator 30.12.2026: Halten öffnete einmal das Menü statt zu ziehen). Nur ablegen, kein Menü.
  const still = (e?: { nativeEvent?: { pageX?: number; pageY?: number } }) => {
    drop();
    if (e && movedTooFar(state.current.from, pointOf(e))) return;
    now.current.track?.still?.();
  };
  const pressOut = (e?: { nativeEvent?: { pageX?: number; pageY?: number } }) => {
    // Bewegt statt getippt (auch in eine Richtung ohne Wischen): kein Öffnen (Maria, 2026-12-30)
    if (movedTooFar(state.current.from, pointOf(e))) state.current.skipPress = true;
    if (state.current.timer) clearTimeout(state.current.timer);
    state.current.timer = null;
    if (!state.current.lifted) return;
    // Angehoben: Das Tippen zählt nicht. Ohne Ziehen wieder ablegen. Erst nach dem Ereignis prüfen, denn beim
    // Ziehen endet das Tippen, bevor das Ziehen beginnt.
    state.current.skipPress = true;
    const at = { nativeEvent: { pageX: e?.nativeEvent?.pageX, pageY: e?.nativeEvent?.pageY } };
    setTimeout(() => {
      if (state.current.lifted && !state.current.dragging) still(at);
    }, 0);
  };
  /** Finger weg, egal wo: Zeitgeber stoppen und eine angehobene, nicht gezogene Karte ablegen (Sicherung, Daria 2026-11-13) */
  const touchEnd = (e?: { nativeEvent?: { pageX?: number; pageY?: number } }) => {
    if (state.current.timer) clearTimeout(state.current.timer);
    state.current.timer = null;
    // Angehoben zählt das Loslassen nicht als Tippen, egal ob dies oder das Ende des Tippens zuerst kommt
    if (state.current.lifted && !state.current.dragging) {
      state.current.skipPress = true;
      still(e);
    }
  };
  /** Tippen nach dem Ablegen nicht als Tippen werten */
  const press = (onPress?: () => void) => () => {
    if (state.current.skipPress) {
      state.current.skipPress = false;
      return;
    }
    onPress?.();
  };
  /** Senkrecht seit dem Aufsetzen, nicht erst seit Beginn des Ziehens */
  const downY = (g: { dy: number; moveY: number }) =>
    state.current.startY !== null && g.moveY ? g.moveY - state.current.startY : g.dy;
  const pan = useRef(
    dragPan({
      onMoveShouldSetPanResponderCapture: (_e, g) => {
        if (state.current.lifted) return true;
        // Ohne Halten: nur ein klar waagerechter Zug, senkrecht scrollt die Liste. Mit `track` wischt ein Zug, der
        // vor dem Anheben beginnt.
        const n = now.current;
        return (
          (!n.hold || !!n.track) &&
          Math.abs(g.dx) > SWIPE_SLOP &&
          Math.abs(g.dx) > Math.abs(g.dy) &&
          !!(n.actions.right || n.actions.left)
        );
      },
      onPanResponderGrant: () => {
        state.current.dragging = true;
        if (state.current.timer) clearTimeout(state.current.timer);
        state.current.timer = null;
        if (!state.current.lifted) {
          state.current.lifted = true;
          state.current.swiping = true;
          setLifted(true);
          setSwiping(true);
          lock(true);
        }
      },
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_e, g) => {
        const { actions: a } = now.current;
        const tr = state.current.swiping ? undefined : now.current.track;
        if (tr) {
          pos.setValue({ x: 0, y: downY(g) });
          tr.move(downY(g), g.moveY || undefined);
          return;
        }
        // Eine Richtung zur Zeit, damit die Karte nur eine Bedeutung zeigt. Ohne Ziel in dieser Richtung gibt sie nur
        // wenig nach; nach oben nur ein Stück, sonst schneidet die Reihe ab.
        const across = state.current.swiping || Math.abs(g.dx) >= Math.abs(g.dy);
        const x = across && (g.dx > 0 ? a.right : a.left) ? g.dx : g.dx / 6;
        const y = !now.current.hold || state.current.swiping
          ? 0
          : !across && g.dy < 0 && a.up
            ? Math.max(g.dy * UP_FACTOR, -UP_ROOM + 8)
            : g.dy / 6;
        pos.setValue({ x, y });
      },
      onPanResponderRelease: (_e, g) => {
        state.current.dragging = false;
        const { actions: a } = now.current;
        const tr = state.current.swiping ? undefined : now.current.track;
        if (tr) {
          const land = tr.end(downY(g));
          if (!land) return drop();
          settle();
          const finish = () => {
            land.done();
            pos.setValue({ x: 0, y: 0 });
            lift.setValue(0);
          };
          if (tr.reduce) return finish();
          // Die Zeile gleitet auf ihren neuen Platz und legt sich dort ab, erst dann steht die neue Reihenfolge
          Animated.parallel([
            Animated.timing(pos.y, {
              toValue: land.to,
              duration: 160,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: native,
            }),
            Animated.timing(lift, {
              toValue: 0,
              duration: 160,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: native,
            }),
          ]).start(finish);
          return;
        }
        drop();
        const across = state.current.swiping || Math.abs(g.dx) >= Math.abs(g.dy);
        if (across && g.dx >= DRAG_AT) a.right?.();
        else if (across && g.dx <= -DRAG_AT) a.left?.();
        else if (!across && g.dy <= -DRAG_AT) a.up?.();
      },
      onPanResponderTerminate: () => {
        state.current.dragging = false;
        if (!state.current.swiping) now.current.track?.cancel?.();
        drop();
      },
    }),
  ).current;
  return {
    on,
    pos,
    lift,
    lifted,
    swiping,
    pressIn,
    pressOut,
    press,
    touchEnd,
    handlers: pan.panHandlers,
  };
}
