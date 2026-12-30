import { SWIPE_SLOP } from './liftDragSizes';

/** Ein Punkt auf der Seite, wie ihn Pressable beim Aufsetzen und Loslassen meldet (App: pageX, Browser: auch Touch) */
export type TapPoint = { x: number; y: number } | null;

type PressLike = { nativeEvent?: { pageX?: number; pageY?: number; changedTouches?: ArrayLike<{ pageX: number; pageY: number }> } };

export function pointOf(e?: PressLike): TapPoint {
  const n = e?.nativeEvent;
  if (!n) return null;
  if (typeof n.pageX === 'number' && typeof n.pageY === 'number') return { x: n.pageX, y: n.pageY };
  const t = n.changedTouches?.[0];
  return t ? { x: t.pageX, y: t.pageY } : null;
}

/**
 * Hat sich der Finger zwischen Aufsetzen und Loslassen weiter bewegt als ein Tippen, ist es kein Tippen (Maria,
 * 2026-12-30: „Wenn ich wische, sollte das bei items ohne hinterlegtes Wischen kein Öffnen auslösen“). Pressable
 * bricht nur ab, wenn der Finger die Fläche verlässt; ein Wisch innerhalb der Zeile zählte sonst als Antippen.
 */
export function movedTooFar(from: TapPoint, to: TapPoint) {
  return !!from && !!to && Math.hypot(to.x - from.x, to.y - from.y) > SWIPE_SLOP;
}

/**
 * Gezogen, dann losgelassen: Der Browser meldet danach noch ein Klicken auf derselben Fläche, und das öffnete den
 * Eintrag (Raster am Desktop, 2026-12-30: nach dem Ablegen ging das Formular auf). `movedTooFar` hilft hier nicht,
 * denn sobald das Ziehen beginnt, endet das Tippen schon nach wenigen Punkten. Das Ziehen merkt sich deshalb selbst,
 * dass das nächste Tippen nicht zählt.
 */
export function dragTap() {
  let dragged = false;
  return {
    /** Neues Aufsetzen: Was vorher war, gilt nicht mehr */
    down: () => {
      dragged = false;
    },
    /** Das Ziehen hat begonnen */
    drag: () => {
      dragged = true;
    },
    /** Darf dieses Tippen öffnen? Nach einem Ziehen einmal nein */
    tap: () => {
      const ok = !dragged;
      dragged = false;
      return ok;
    },
  };
}
