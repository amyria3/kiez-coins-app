import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { Animated, Easing, PanResponder, Platform, Pressable, StyleSheet, View, type LayoutChangeEvent, type PanResponderGestureState } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { getExpandedCard, setDayHeadHeight, setExpandedCard, setFocusCard, useComposeDay, useFocusCard } from '../../data/routineView';
import { t } from '../../data/texts';
import { markCardSwipe } from '../../lib/cardSwipe';
import { color, space } from '../../theme/tokens';
import { useDesktop } from '../../theme/layout';
import { appLook } from '../../theme/look';
import { Icon } from '../icons/Icon';
import { Text } from '../T';
import { HandButton } from './cards';
import { CardHumble, CardVeil, DragLock, Motion, PageLock, ScrollToView, StackHead, shiftOf, tiltOf, useReduceMotion } from './shared';
import { stackStyles as styles } from './styles';

/**
 * Tagesstapel (Daria, 2026-11-28): „Die Karten legen wir übereinander und imitieren Swipe-Verhalten links rechts zur
 * Navigation. Ein Tag = ein Stapel.“ Zugeklappt schauen die hinteren Karten unten hervor, leicht versetzt und geneigt.
 * Vordere Karte nach links wischen: Sie fliegt hinaus und schiebt sich unter den Stapel („so kann ich fix alle Termine
 * checken“), nach rechts holt die unterste zurück. Nach unten ziehen fächert den Stapel in einem gerafften Bogen auf,
 * jede Karte zeigt Zeit und Titel, Tippen holt sie nach vorn. Alles läuft über Federn („Physik … organisch“).
 * Kurz halten und ziehen bleibt wie bisher: rechts erledigt, links abbrechen, oben später.
 */

/** So weit schauen die hinteren Karten zugeklappt unten hervor, höchstens drei */
/** Wie weit sich eine Karte beim Zeigen aus dem Stapel hochschiebt */
const LIFT = 12;
const PEEK = 8;
const PEEK_MAX = 3;
/** Aufgefächert: Abstand unter Zeit und Titel bis zur nächsten Karte */
const ROW_PAD = 14 + 8;
/** Aufgefächert mit Platz (Desktop): Abstand zwischen zwei ganzen Karten */
const ROOMY_GAP = space[16];
/** Wie weit der Bogen zur Seite ausschlägt */
const ARC = 12;
/** Ab hier löst seitliches Wischen aus (oder schnell genug) */
const SWIPE_AT = 70;
const SWIPE_SPEED = 0.5;
/** Wie weit man nach unten zieht, bis der Stapel ganz offen ist */
const FAN_PULL = 220;
/** Federn: leicht nachschwingend, nicht wabbelig */
const SPRING = { stiffness: 240, damping: 22, mass: 1 };
/** Die Karte ist hinausgeflogen, jetzt wechselt sie die Lage */
const SWAP_MS = 170;
/** Höhe ohne Grenze für die vordere und für aufgefächerte Karten */
const OPEN_H = 10000;
/** Rand des Fachs oben und unten zusammen (Mono): Die Karte darin ist um so viel niedriger als das Fach */
const SLOT_EDGE = 2 * (((StyleSheet.flatten(styles.slot) as { borderWidth?: number }).borderWidth) ?? 0);

/** `c`: größte Höhe der Karte (zugeklappt so hoch wie die vordere), `f`: Sichtbarkeit ihres Inhalts */
type Vals = { x: Animated.Value; y: Animated.Value; r: Animated.Value; s: Animated.Value; o: Animated.Value; c: Animated.Value; f: Animated.Value };
type Target = { x: number; y: number; r: number; s: number; o: number; c: number; f: number };

const keyOf = (c: ReactElement) => String(c.key);

export function DayStack({
  cards,
  enter = 0,
  head,
  radius,
}: {
  cards: ReactElement[];
  /** Rundung der Fächer, wenn die Karten eine eigene haben (Abzeichen, Daria, 2026-12-02: „Ecken schärfer“) */
  radius?: number;
  enter?: -1 | 0 | 1;
  /**
   * Eigene Kopfzeile über dem Stapel (Stapel unter „Deine Stapel“, Daria, 2026-11-30). Bekommt `toggle` zum Auffächern
   * und Zuklappen, bei nur einer Karte keins. Mit Kopf steht unter dem Stapel nur aufgefächert „Zuklappen“ mit Pfeil
   * nach oben (Daria, 2026-12-01: „Collapse ergänzend unten neben dem Pfeil nach oben“).
   */
  head?: (toggle: (() => void) | undefined, open: boolean) => ReactNode;
}) {
  const motion = useContext(Motion);
  const reduce = useReduceMotion();
  const page = useContext(PageLock);
  const moving = motion && !reduce;
  const movingRef = useRef(moving);
  movingRef.current = moving;

  const incoming = cards.map(keyOf);
  const sequence = incoming.join('|');
  // Entwurf (Daria, 2026-11-30: „So viel Platz! Hätte viel mehr vertragen“): Steht am Desktop nur eine Erinnerung am
  // Tag, liegt sie gleich ausgeklappt da, mit Kater und Woche, statt als kurzer Streifen über einer leeren halben Seite.
  // Einmal je Tag und Karte: Klappt man sie zu, bleibt sie zu.
  const { desktop: roomyDay } = useDesktop();
  const autoOpened = useRef<string | null>(null);
  useEffect(() => {
    const only = incoming.length === 1 ? incoming[0] : null;
    if (!roomyDay || !only || !only.startsWith('r:') || autoOpened.current === only) return;
    autoOpened.current = only;
    if (getExpandedCard() === null) setExpandedCard(only.slice(2));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sequence, roomyDay]);
  // Reihenfolge des Stapels, order[0] liegt vorn. Ändert sich der Tag (Karte erledigt, neue Karte), fängt er neu an.
  const [order, setOrder] = useState(incoming);
  const orderRef = useRef(order);
  useEffect(() => {
    orderRef.current = incoming;
    setOrder(incoming);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sequence]);
  const [open, setOpenState] = useState(false);
  const { desktop } = useDesktop();
  const roomyRef = useRef(desktop);
  roomyRef.current = desktop;
  const openRef = useRef(0);

  const width = useRef(360);
  const heights = useRef(new Map<string, number>());
  const heads = useRef(new Map<string, number>());
  const vals = useRef(new Map<string, Vals>());
  const valsOf = (key: string): Vals => {
    let v = vals.current.get(key);
    if (!v) {
      const from = movingRef.current ? enter : 0;
      v = {
        x: new Animated.Value(from * (width.current + 40)),
        y: new Animated.Value(0),
        r: new Animated.Value(from * 8),
        s: new Animated.Value(1),
        o: new Animated.Value(1),
        c: new Animated.Value(OPEN_H),
        f: new Animated.Value(1),
      };
      vals.current.set(key, v);
    }
    return v;
  };
  const stackH = useRef(new Animated.Value(0)).current;
  /** Zuletzt gesetzte Höhengrenze je Karte */
  const clipOf = useRef(new Map<string, number>());
  /** Fester Wert je Karte für CardVeil, damit die Karte nicht bei jedem Zeichnen neu rendert */
  const veils = useRef(new Map<string, { veil: Animated.Value; clip: Animated.Value }>());
  const veilOf = (key: string, v: Vals) => {
    let x = veils.current.get(key);
    if (!x) {
      x = { veil: v.f, clip: v.c };
      veils.current.set(key, x);
    }
    return x;
  };

  /** Ziel jeder Karte bei Auffächer-Grad `t` (0 zu, 1 offen) */
  // Reihen des aufgefächerten Stapels, von oben nach unten. Leer: beim nächsten Öffnen neu aus der Reihenfolge.
  const rowsRef = useRef<string[]>([]);
  const rowsOf = (keys: string[]) => {
    const kept = rowsRef.current.filter((k) => keys.includes(k));
    if (!kept.length) {
      rowsRef.current = keys.length ? [...keys.slice(1), keys[0]] : [];
      return rowsRef.current;
    }
    // Neue Karten (z. B. gerade angelegt) kommen oben dazu, wie hintere Karten
    rowsRef.current = [...keys.filter((k) => !kept.includes(k)), ...kept];
    return rowsRef.current;
  };
  const targets = useCallback((fan: number) => {
    const keys = orderRef.current;
    const n = keys.length;
    const h = (k: string) => heights.current.get(k) ?? 0;
    const frontH = n ? h(keys[0]) : 0;
    // Am Desktop ist Platz (Daria, 2026-11-30: „Da grad viel Platz, gern etwas luftiger“): aufgefächert liegen die
    // Karten ganz nebeneinander untereinander, mit `ROOMY_GAP` dazwischen. Am Handy bleibt der geraffte Bogen.
    const roomy = roomyRef.current;
    const row = (k: string) => (roomy ? h(k) + ROOMY_GAP : (heads.current.get(k) ?? 48) + ROW_PAD);
    const out = new Map<string, Target>();
    // Aufgefächert: beim Öffnen hintere Karten oben in ihrer Reihenfolge, die vordere unten. Diese Reihen bleiben, solange
    // der Stapel offen ist: Eine angetippte Karte kommt an ihrem Platz nach vorn und klappt dort ganz auf, die Karten
    // darunter rücken nach unten (Daria, 2026-11-30: „dort nach vorn kommen wo die ist, also war sie in der Mitte dann
    // mittig“, „nichts gegen das vollständige Ausklappen im selben Zug“).
    const rows = rowsOf(keys);
    let top = 0;
    const fanY = new Map<string, number>();
    rows.forEach((k) => {
      fanY.set(k, top);
      top += k === keys[0] && k !== rows[rows.length - 1] ? h(k) + ROW_PAD : row(k);
    });
    const last = rows[rows.length - 1];
    const fannedH = n ? (fanY.get(last) ?? 0) + h(last) : 0;
    let closedH = frontH;
    keys.forEach((k, pos) => {
      const depth = Math.min(pos, PEEK_MAX);
      // Zu: Hintere Karten sind leere Blätter, höchstens so hoch wie die vordere, unten bündig, je eine Stufe tiefer und
      // kleiner (Daria, 2026-11-30: „Hier again ein Alignment Problem“). Vorher ragte eine höhere Karte samt Inhalt unten
      // heraus, ihr Text stand durch die Verkleinerung eingerückt.
      // Jede Stufe genau `PEEK` tiefer: Die Karte schrumpft um ihre Mitte, deshalb rechnet die Lage die Verkleinerung ein.
      const sc = 1 - depth * 0.035;
      const vis = pos === 0 ? h(k) : Math.min(h(k), frontH);
      const ch = pos === 0 || !h(k) ? OPEN_H : vis;
      const cy = pos === 0 ? 0 : frontH + depth * PEEK - (vis * (1 + sc)) / 2;
      if (pos <= PEEK_MAX && pos > 0) closedH = Math.max(closedH, frontH + depth * PEEK);
      const closed = { x: pos === 0 ? 0 : shiftOf(k), y: cy, r: pos === 0 ? 0 : tiltOf(k) * 0.6, s: sc, o: pos > PEEK_MAX ? 0 : 1, c: ch, f: pos === 0 ? 1 : 0 };
      // Offen: gerafter Bogen, in der Mitte am weitesten zur Seite, oben leicht nach links, unten nach rechts geneigt.
      // Alle Karten in voller Breite: Gleiche Bausteine sind gleich breit (Designprinzipien 2026-11-29, Abweichung 5).
      // Nur zu, im Stapel, werden die hinteren kleiner, damit man die Tiefe sieht.
      const k2 = rows.indexOf(k);
      const u = n > 1 ? k2 / (n - 1) : 1;
      const bow = Math.sin(u * Math.PI);
      // Mit Platz ohne Bogen: Alle Karten stehen auf derselben linken und rechten Kante, nur die eigene leichte Neigung bleibt
      const fanned = roomy
        ? { x: 0, y: fanY.get(k) ?? 0, r: tiltOf(k) * 0.3, s: 1, o: 1, c: pos === 0 || !h(k) ? OPEN_H : h(k), f: 1 }
        : { x: bow * ARC + shiftOf(k) * 0.6, y: fanY.get(k) ?? 0, r: (u - 0.5) * 4 - bow + tiltOf(k) * 0.3, s: 1, o: 1, c: pos === 0 || !h(k) ? OPEN_H : h(k), f: 1 };
      const mix = (a: number, b: number) => a + (b - a) * fan;
      out.set(k, {
        x: mix(closed.x, fanned.x),
        y: mix(closed.y, fanned.y),
        r: mix(closed.r, fanned.r),
        s: mix(closed.s, fanned.s),
        o: mix(closed.o, fanned.o),
        // Ganz offen ohne Grenze, damit eine Karte, die man aufklappt, nicht abgeschnitten wird
        c: fan >= 1 ? OPEN_H : mix(closed.c, fanned.c),
        // Der Inhalt erscheint erst in der zweiten Hälfte des Auffächerns
        f: Math.max(closed.f, Math.min(1, Math.max(0, (fan - 0.35) / 0.5))),
      });
    });
    return { out, height: closedH + (fannedH - closedH) * fan + PEEK };
  }, []);

  /** Alle Karten an ihr Ziel: mit Feder (`animate`) oder sofort, beim Ziehen mit dem Finger */
  const place = useCallback(
    (fan: number, animate: boolean, skip?: string) => {
      const { out, height } = targets(fan);
      const keys = orderRef.current;
      const spring = (v: Animated.Value, to: number, delay: number) =>
        Animated.sequence([Animated.delay(delay), Animated.spring(v, { toValue: to, ...SPRING, useNativeDriver: false })]);
      const anims: Animated.CompositeAnimation[] = [];
      keys.forEach((k, pos) => {
        if (k === skip) return;
        const v = valsOf(k);
        const to = out.get(k);
        if (!to) return;
        if (!animate || !movingRef.current) {
          v.x.setValue(to.x);
          v.y.setValue(to.y);
          v.r.setValue(to.r);
          v.s.setValue(to.s);
          v.o.setValue(to.o);
          v.c.setValue(to.c);
          v.f.setValue(to.f);
          clipOf.current.set(k, to.c);
          return;
        }
        // Gestaffelt, damit sich der Stapel wie Papier bewegt und nicht wie ein Block
        const delay = (fan > 0.5 ? pos : keys.length - pos) * 22;
        anims.push(spring(v.x, to.x, delay), spring(v.y, to.y, delay), spring(v.r, to.r, delay), spring(v.s, to.s, delay));
        v.o.setValue(to.o);
        // Höhe und Inhalt ohne Nachschwingen: Ein Blatt, das über seine Höhe hinausfedert, zeigte kurz zu viel
        const ease = { duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: false };
        // Ohne Grenze startet das Schließen bei der wirklichen Höhe der Karte, sonst schrumpfte es unsichtbar von 10000
        if (to.c >= OPEN_H) v.c.setValue(OPEN_H);
        else {
          if ((clipOf.current.get(k) ?? OPEN_H) >= OPEN_H) v.c.setValue(heights.current.get(k) ?? to.c);
          anims.push(Animated.sequence([Animated.delay(delay), Animated.timing(v.c, { toValue: to.c, ...ease })]));
        }
        clipOf.current.set(k, to.c);
        anims.push(Animated.sequence([Animated.delay(delay), Animated.timing(v.f, { toValue: to.f, ...ease })]));
      });
      if (animate && movingRef.current) anims.push(Animated.spring(stackH, { toValue: height, ...SPRING, useNativeDriver: false }));
      else stackH.setValue(height);
      Animated.parallel(anims).start();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [targets, stackH],
  );
  // Wechselt das Fenster zwischen Handy und Desktop, legen sich die Karten neu
  useEffect(() => {
    place(openRef.current, true);
  }, [desktop, place]);

  // Aufgefächert darf der Stapel den ganzen Bildschirm füllen. Danach scrollt die Seite sanft nach unten, bis
  // „Zusammenschieben“ zu sehen ist (Daria, 2026-11-28: „behutsam ganz nach unten gescrollt werden“).
  const scrollTo = useContext(ScrollToView);
  const foot = useRef<View>(null);
  // Karten des Stapels, zum Hinscrollen nach dem Antippen
  const slots = useRef(new Map<string, View>());
  const footTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const revealFoot = useCallback(() => {
    if (footTimer.current) clearTimeout(footTimer.current);
    // Warten, bis die Karten fast liegen und die Seite lang genug ist
    footTimer.current = setTimeout(() => {
      // Ohne Fußzeile (eigene Kopfzeile): bis zum Ende des Stapels selbst
      const end = foot.current ?? node.current;
      if (end) scrollTo?.(end, 'bottom');
    }, movingRef.current ? 380 : 30);
  }, [scrollTo]);
  useEffect(() => () => {
    if (footTimer.current) clearTimeout(footTimer.current);
  }, []);

  const setOpen = useCallback(
    (on: boolean) => {
      // Zu und wieder auf: Reihen neu aus der Reihenfolge, die vordere unten
      if (!on || !openRef.current) rowsRef.current = [];
      openRef.current = on ? 1 : 0;
      setOpenState(on);
      place(openRef.current, true);
      if (on) revealFoot();
    },
    [place, revealFoot],
  );

  // Neue Reihenfolge oder neue Maße: alles an seinen Platz
  useEffect(() => {
    place(openRef.current, true);
  }, [order, place]);
  const relayout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const measured = () => {
    if (relayout.current) clearTimeout(relayout.current);
    relayout.current = setTimeout(() => place(openRef.current, true), 16);
  };
  useEffect(() => () => {
    if (relayout.current) clearTimeout(relayout.current);
  }, []);

  const reorder = (next: string[]) => {
    orderRef.current = next;
    setOrder(next);
  };
  /** `keepOpen`: aufgefächert bleibt der Stapel offen (Daria, 2026-11-28: „Karte nach oben holen, aber nicht komplett einklappen“) */
  const bringToFront = (key: string, keepOpen = false) => {
    const next = [key, ...orderRef.current.filter((k) => k !== key)];
    if (keepOpen) {
      // Offen: Die Karte gleitet unter den anderen ein Stück zur Seite heraus, kommt nach vorn und legt sich an ihrem
      // Platz ganz aufgeklappt hin. Danach nur so weit scrollen, dass ihr Ende zu sehen ist.
      const reveal = () => {
        if (footTimer.current) clearTimeout(footTimer.current);
        footTimer.current = setTimeout(() => {
          const slot = slots.current.get(key);
          if (slot) scrollTo?.(slot, 'bottom');
        }, movingRef.current ? 420 : 30);
      };
      if (!movingRef.current) {
        reorder(next);
        reveal();
        return;
      }
      const v = valsOf(key);
      Animated.timing(v.x, { toValue: (width.current + 40) * 0.12, duration: 140, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(() => {
        reorder(next);
        reveal();
      });
      return;
    }
    reorder(next);
    openRef.current = 0;
    setOpenState(false);
  };
  /** Nach links: vordere Karte fliegt hinaus und legt sich unter den Stapel */
  const sendBack = (vx = 0) => {
    const keys = orderRef.current;
    if (keys.length < 2) return place(openRef.current, true);
    const [front, ...rest] = keys;
    const v = valsOf(front);
    if (!movingRef.current) return reorder([...rest, front]);
    Animated.parallel([
      Animated.spring(v.x, { toValue: -(width.current + 40), velocity: vx, ...SPRING, useNativeDriver: false }),
      Animated.spring(v.r, { toValue: -12, ...SPRING, useNativeDriver: false }),
    ]).start();
    setTimeout(() => reorder([...rest, front]), SWAP_MS);
  };
  /** Nach rechts: die unterste Karte kommt rechts heraus und legt sich oben drauf */
  const pullFront = (vx = 0) => {
    const keys = orderRef.current;
    if (keys.length < 2) return place(openRef.current, true);
    const last = keys[keys.length - 1];
    if (!movingRef.current) return reorder([last, ...keys.slice(0, -1)]);
    const front = valsOf(keys[0]);
    Animated.spring(front.x, { toValue: 0, velocity: vx, ...SPRING, useNativeDriver: false }).start();
    const v = valsOf(last);
    v.o.setValue(1);
    Animated.parallel([
      Animated.spring(v.x, { toValue: width.current + 40, ...SPRING, useNativeDriver: false }),
      Animated.spring(v.r, { toValue: 12, ...SPRING, useNativeDriver: false }),
    ]).start();
    setTimeout(() => reorder([last, ...keys.slice(0, -1)]), SWAP_MS);
  };

  // Angehobene Karte (Halten und Ziehen): Der Stapel lässt sie in Ruhe
  const lifted = useRef(false);
  const lock = useCallback(
    (on: boolean) => {
      lifted.current = on;
      page(on);
    },
    [page],
  );

  const mode = useRef<'side' | 'down' | null>(null);
  const actions = useRef({ sendBack, pullFront, setOpen, place });
  actions.current = { sendBack, pullFront, setOpen, place };
  const decide = (g: PanResponderGestureState) => {
    if (lifted.current || openRef.current > 0.5 || orderRef.current.length < 2) return false;
    if (Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy)) mode.current = 'side';
    else if (g.dy > 10 && g.dy >= Math.abs(g.dx)) mode.current = 'down';
    else return false;
    return true;
  };
  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_e, g) => decide(g),
        onMoveShouldSetPanResponder: (_e, g) => decide(g),
        onPanResponderGrant: () => page(true),
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: (_e, g) => {
          if (mode.current === 'side') {
            // Die Karte hängt am Finger und dreht sich mit, wie an einer Ecke gehalten
            const v = valsOf(orderRef.current[0]);
            v.x.setValue(g.dx);
            v.y.setValue(Math.abs(g.dx) * 0.05 + g.dy * 0.15);
            v.r.setValue(g.dx * 0.05);
          } else if (mode.current === 'down') {
            // Auffächern folgt dem Finger, mit Widerstand am Ende
            let fan = g.dy / FAN_PULL;
            if (fan > 1) fan = 1 + (fan - 1) * 0.25;
            openRef.current = Math.max(0, fan);
            actions.current.place(openRef.current, false);
          }
        },
        onPanResponderRelease: (_e, g) => {
          page(false);
          const a = actions.current;
          if (mode.current === 'side') {
            if (g.dx <= -SWIPE_AT || g.vx <= -SWIPE_SPEED) a.sendBack(g.vx);
            else if (g.dx >= SWIPE_AT || g.vx >= SWIPE_SPEED) a.pullFront(g.vx);
            else a.place(openRef.current, true);
          } else if (mode.current === 'down') a.setOpen(openRef.current > 0.35 || g.vy > SWIPE_SPEED);
          mode.current = null;
        },
        onPanResponderTerminate: () => {
          page(false);
          mode.current = null;
          actions.current.place(openRef.current, true);
        },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [page],
  );

  // Im Browser entscheidet die erste Fingerbewegung, ob die Seite scrollt. Seitlich und nach unten gehört sie dem
  // Stapel, nach oben scrollt die Seite. Aufgefächert scrollt die Seite in beide Richtungen.
  const node = useRef<View>(null);

  // „Neue Erinnerung“ in der Spalte offen (Daria, 2026-11-30: „die Termine aufgefächert“): Der Tag liegt offen da,
  // schließt sie, fällt der Stapel wieder zu. Die Liste zeigt nur den gewählten Tag, das ist der Tag des Formulars.
  const composing = !!useComposeDay();
  const fannedForCompose = useRef(false);
  useEffect(() => {
    if (composing && !openRef.current) {
      fannedForCompose.current = true;
      setOpen(true);
    } else if (!composing && fannedForCompose.current) {
      fannedForCompose.current = false;
      setOpen(false);
    }
  }, [composing, setOpen]);

  // Tippen auf einen Termin in der kurzen Liste (Daria, 2026-11-28): Karte nach vorn holen und hinscrollen
  const focus = useFocusCard();
  useEffect(() => {
    if (!focus || !incoming.includes(focus)) return;
    setFocusCard(null);
    if (orderRef.current[0] !== focus) bringToFront(focus);
    // Ohne Aufräumen: `setFocusCard(null)` rendert gleich neu und würde den Sprung sonst abbrechen
    setTimeout(() => node.current && scrollTo?.(node.current), 60);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus, sequence]);
  useEffect(() => {
    const el = node.current as unknown as HTMLElement | null;
    if (Platform.OS !== 'web' || !el?.addEventListener) return;
    let sx = 0;
    let sy = 0;
    let mine: boolean | null = null;
    const start = (e: TouchEvent) => {
      sx = e.touches[0].clientX;
      sy = e.touches[0].clientY;
      mine = null;
    };
    const move = (e: TouchEvent) => {
      if (mine === null) {
        const dx = e.touches[0].clientX - sx;
        const dy = e.touches[0].clientY - sy;
        if (Math.hypot(dx, dy) < 6) return;
        mine = openRef.current < 0.5 && orderRef.current.length > 1 && (Math.abs(dx) > Math.abs(dy) || dy > 0);
      }
      if (mine && e.cancelable) e.preventDefault();
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    return () => {
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
    };
  }, []);

  // Desktop (Daria, 2026-11-28): Aufgefächert holt die Maus eine verdeckte Karte nach vorn, damit ihre zweite Zeile
  // lesbar ist. Nur der Blick, die Reihenfolge bleibt; Tippen holt sie wie bisher wirklich nach vorn.
  const [hovered, setHovered] = useState<string | null>(null);
  // Beim Zeigen schiebt sich die Karte aus dem Stapel hoch und gleitet zurück an ihren Platz, dabei liegt sie obenauf
  // (Daria, 2026-11-30: „karte schiebt sich hoch und dann wieder an ihren Platz zurück aber mit dem temporär
  // notwendigen z-index“). Ruhig wie die Post-Karte: 160 ms hinauf, etwas langsamer zurück.
  const lift = useRef(new Animated.Value(0)).current;
  const hoverIn = (key: string) => {
    setHovered(key);
    lift.stopAnimation();
    lift.setValue(0);
    Animated.sequence([
      Animated.timing(lift, { toValue: -LIFT, duration: 160, easing: Easing.out(Easing.cubic), useNativeDriver: false }),
      Animated.timing(lift, { toValue: 0, duration: 240, easing: Easing.inOut(Easing.cubic), useNativeDriver: false }),
    ]).start();
  };
  const n = order.length;
  const frontIndex = n ? incoming.indexOf(order[0]) + 1 : 0;
  return (
    <View style={styles.wrap}>
      {head ? head(n > 1 ? () => setOpen(!open) : undefined, open) : null}
      <View
        ref={node}
        onStartShouldSetResponderCapture={markCardSwipe}
        onLayout={(e: LayoutChangeEvent) => {
          width.current = e.nativeEvent.layout.width;
        }}
        {...pan.panHandlers}
      >
        <DragLock.Provider value={lock}>
          <Animated.View style={[styles.stack, { height: stackH }]}>
            {order.map((key, pos) => {
              const card = cards.find((c) => keyOf(c) === key);
              if (!card) return null;
              const v = valsOf(key);
              // Zu: vorn oben. Offen: von oben nach unten übereinander, die vordere unten und ganz oben drauf.
              const lifted = open && hovered === key;
              // Offen: weiter unten liegt oben drauf, die vordere über allen
              const z = lifted ? 200 : open ? (pos === 0 ? 100 : 10 + Math.max(0, rowsRef.current.indexOf(key))) : 100 - pos;
              return (
                <Animated.View
                  key={key}
                  ref={(r: View | null) => {
                    if (r) slots.current.set(key, r);
                    else slots.current.delete(key);
                  }}
                  style={[
                    styles.slot,
                    radius !== undefined && { borderRadius: radius },
                    !appLook.handDrawn && pos > 0 && styles.slotBehind,
                    {
                      zIndex: z,
                      elevation: appLook.handDrawn ? z / 10 : 0,
                      opacity: v.o,
                      // Grenze gilt für die Karte, das Fach hat zusätzlich seinen Rand (Mono)
                      maxHeight: SLOT_EDGE ? Animated.add(v.c, SLOT_EDGE) : v.c,
                      transform: [
                        { translateX: v.x },
                        { translateY: lifted ? Animated.add(v.y, lift) : v.y },
                        { rotate: v.r.interpolate({ inputRange: [-90, 90], outputRange: ['-90deg', '90deg'] }) },
                        { scale: v.s },
                      ],
                    },
                  ]}
                  accessibilityElementsHidden={!open && pos > 0}
                  importantForAccessibility={!open && pos > 0 ? 'no-hide-descendants' : 'auto'}
                >
                  {/* Gemessen wird der Inhalt, nicht das Fach: Zugeklappt ist das Fach höchstens so hoch wie die vordere Karte */}
                  <View
                    onLayout={(e: LayoutChangeEvent) => {
                      const h = e.nativeEvent.layout.height;
                      // Gekappt gemessen zählt nicht: Die Karte ist dann nur so hoch wie ihre Grenze
                      const clip = clipOf.current.get(key) ?? OPEN_H;
                      if (clip < OPEN_H && h >= clip - 0.5) return;
                      if (Math.abs((heights.current.get(key) ?? 0) - h) > 0.5) {
                        heights.current.set(key, h);
                        measured();
                      }
                    }}
                  >
                  <HeadReport
                    onHead={(h) => {
                      if (Math.abs((heads.current.get(key) ?? 0) - h) > 0.5) {
                        heads.current.set(key, h);
                        measured();
                      }
                    }}
                  >
                    <CardVeil.Provider value={pos > 0 ? veilOf(key, v) : null}>
                      <CardHumble.Provider value={!appLook.handDrawn && pos > 0}>{card}</CardHumble.Provider>
                    </CardVeil.Provider>
                  </HeadReport>
                  </View>
                  {/* Hintere Karten: Tippen fächert auf, aufgefächert holt Tippen die Karte nach vorn */}
                  {pos > 0 ? (
                    <Pressable
                      style={[styles.cover, radius !== undefined && { borderRadius: radius }]}
                      onPress={() => (open ? bringToFront(key, true) : setOpen(true))}
                      onHoverIn={() => hoverIn(key)}
                      onHoverOut={() => setHovered((h) => (h === key ? null : h))}
                      accessibilityRole="button"
                      accessibilityLabel={open ? t('Karte nach vorn holen') : t('Stapel auffächern')}
                    />
                  ) : null}
                </Animated.View>
              );
            })}
          </Animated.View>
        </DragLock.Provider>
      </View>
      {head && open && n > 1 ? (
        <View ref={foot} style={styles.foot}>
          <Pressable
            onPress={() => setOpen(false)}
            accessibilityRole="button"
            accessibilityState={{ expanded: true }}
            hitSlop={8}
            style={({ pressed }) => [styles.toggle, pressed && styles.pressed]}
          >
            <Text style={styles.toggleText}>Zuklappen</Text>
            <View style={{ transform: [{ rotate: '-90deg' }] }}>
              <Icon name="chevron-right" size={16} color={color.icon.trail ?? color.text.secondary} />
            </View>
          </Pressable>
        </View>
      ) : null}
      {n > 1 && !head ? (
        <View ref={foot} style={styles.foot}>
          <Pressable
            onPress={() => setOpen(!open)}
            accessibilityRole="button"
            accessibilityState={{ expanded: open }}
            hitSlop={8}
            style={({ pressed }) => [styles.toggle, pressed && styles.pressed]}
          >
            {/* Icon nach dem Label (Daria, 2026-12-01) */}
            <Text style={styles.toggleText}>{open ? 'Zusammenschieben' : 'Auffächern'}</Text>
            <View style={{ transform: [{ rotate: open ? '-90deg' : '90deg' }] }}>
              <Icon name="chevron-right" size={16} color={color.icon.trail ?? color.text.secondary} />
            </View>
          </Pressable>
          <Text noTranslate style={styles.count}>
            {t('{n} von {all}', { n: frontIndex, all: n })}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/** Reicht die Höhe von Zeit und Titel aus der Karte an den Stapel weiter */
function HeadReport({ onHead, children }: { onHead: (h: number) => void; children: ReactElement }) {
  const ref = useRef(onHead);
  ref.current = onHead;
  const report = useCallback((h: number) => ref.current(h), []);
  return <StackHead.Provider value={report}>{children}</StackHead.Provider>;
}

/**
 * Kopf über dem Stapel: Tag und Pfeile, darunter Punkte für die Tage. Waagerecht wischen auf der Zeile wechselt den
 * Tag, denn Wischen auf dem Stapel blättert durch die Karten (Daria, 2026-11-28).
 */
/**
 * Rechts in der Kopfzeile des Tages, z. B. „Tag | Monat“ am Desktop. Ist etwas gesetzt, steht der Kopf wie im Monat in
 * einer Zeile auf der linken Kante: Datum, Pfeile, rechts das Extra (Daria, 2026-11-29: „Sehr seltsames Layout“ zu
 * vier Zeilen mit vier Ausrichtungen). Die Punkte entfallen dort, die Pfeile und das Datum sagen schon, wo man ist.
 */
export const DayHeadExtra = createContext<ReactNode>(null);

export function DayHead({ label, index, count, onDay }: { label: string; index: number; count: number; onDay: (i: number, dir: -1 | 1) => void }) {
  const extra = useContext(DayHeadExtra);
  const go = (dir: -1 | 1) => {
    const i = index + dir;
    if (i >= 0 && i < count) onDay(i, dir);
  };
  const goRef = useRef(go);
  goRef.current = go;
  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 20 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
        onPanResponderRelease: (_e, g) => {
          if (Math.abs(g.dx) > 50) goRef.current(g.dx < 0 ? 1 : -1);
        },
      }),
    [],
  );
  if (extra) {
    return (
      <View
        style={styles.headWide}
        onStartShouldSetResponderCapture={markCardSwipe}
        {...pan.panHandlers}
        onLayout={(e) => setDayHeadHeight(Math.round(e.nativeEvent.layout.height))}
      >
        <Text noTranslate style={styles.dayWide} accessibilityRole="header">
          {label}
        </Text>
        <Pressable
          onPress={() => go(-1)}
          disabled={index === 0}
          accessibilityRole="button"
          accessibilityLabel={t('Vorheriger Tag')}
          style={({ pressed }) => [styles.arrowWide, index === 0 && styles.arrowOff, pressed && styles.pressed]}
        >
          <Icon name="chevron-left" size={14} color={color.text.primary} />
        </Pressable>
        <Pressable
          onPress={() => go(1)}
          disabled={index >= count - 1}
          accessibilityRole="button"
          accessibilityLabel={t('Nächster Tag')}
          style={({ pressed }) => [styles.arrowWide, index >= count - 1 && styles.arrowOff, pressed && styles.pressed]}
        >
          <Icon name="chevron-right" size={14} color={color.text.primary} />
        </Pressable>
        <View style={styles.flex} />
        {extra}
      </View>
    );
  }
  return (
    <View style={styles.head} onStartShouldSetResponderCapture={markCardSwipe} {...pan.panHandlers}>
      <View style={styles.headRow}>
        <Pressable
          onPress={() => go(-1)}
          disabled={index === 0}
          accessibilityRole="button"
          accessibilityLabel={t('Vorheriger Tag')}
          style={({ pressed }) => [styles.arrow, index === 0 && styles.arrowOff, pressed && styles.pressed]}
        >
          <Icon name="chevron-left" size={18} color={color.text.primary} />
        </Pressable>
        <Text noTranslate style={styles.day} accessibilityRole="header">
          {label}
        </Text>
        <Pressable
          onPress={() => go(1)}
          disabled={index >= count - 1}
          accessibilityRole="button"
          accessibilityLabel={t('Nächster Tag')}
          style={({ pressed }) => [styles.arrow, index >= count - 1 && styles.arrowOff, pressed && styles.pressed]}
        >
          <Icon name="chevron-right" size={18} color={color.text.primary} />
        </Pressable>
      </View>
      {count > 1 ? (
        <View style={styles.dots}>
          {Array.from({ length: count }, (_, i) => (
            <Pressable
              key={i}
              onPress={() => i !== index && onDay(i, i > index ? 1 : -1)}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityState={{ selected: i === index }}
              accessibilityLabel={t('Tag {n}', { n: i + 1 })}
              style={[styles.dot, i === index && styles.dotOn]}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

/**
 * „Nach Typ sortieren“ (Daria, 2026-11-28): zweitrangiger Knopf mit Umriss, leicht schräg am rechten Rand. Er schwirrt
 * langsam ein paar Punkte hin und her; mit „Bewegung reduzieren“ steht er still. Sortiert heißt er „Alles zusammen“
 * und kippt zur anderen Seite.
 */
export function SortButton({ on, onPress }: { on: boolean; onPress: () => void }) {
  return (
    <Drifting tilt={on ? 1 : 0} angles={['-5deg', '4deg']} style={styles.sort}>
      <HandButton label={on ? 'Alles zusammen' : 'Nach Typ sortieren'} onPress={onPress} tone={color.text.primary} glyph={(ink) => <SortGlyph up={on} ink={ink} />} />
    </Drifting>
  );
}

/**
 * Schräger Knopf, der langsam ein paar Punkte hin und her schwirrt (Daria, 2026-11-28, für „Nach Typ sortieren“; seit
 * 2026-11-30 auch „Neu anfangen“: „einer dieser runden schrägen, die rumschweben“). `tilt` 0 oder 1 wählt die Neigung
 * aus `angles` und federt dazwischen. `reach` vergrößert den Weg, z. B. für einen Knopf, der am Handy über den Rand
 * hinausschwebt. `phase` versetzt den Weg, damit zwei Knöpfe auf einer Seite nicht im Gleichschritt schwirren. Mit
 * „Bewegung reduzieren“ steht er still.
 */
export function Drifting({
  tilt: tiltTo = 0,
  angles,
  reach = 1,
  phase = 0,
  style,
  children,
}: {
  tilt?: number;
  angles: [string, string];
  reach?: number;
  phase?: number;
  style?: object;
  children: ReactNode;
}) {
  const reduce = useReduceMotion();
  const drift = useRef(new Animated.Value(0)).current;
  const tilt = useRef(new Animated.Value(tiltTo)).current;
  useEffect(() => {
    if (reduce) return;
    const step = (to: number, ms: number) => Animated.timing(drift, { toValue: to, duration: ms, useNativeDriver: Platform.OS !== 'web' });
    const steps = [step(1, 1600), step(-0.6, 1400), step(0.4, 1300), step(0, 1500)];
    const loop = Animated.loop(Animated.sequence([...steps.slice(phase), ...steps.slice(0, phase)]));
    loop.start();
    return () => loop.stop();
  }, [reduce, drift, phase]);
  useEffect(() => {
    Animated.spring(tilt, { toValue: tiltTo, ...SPRING, useNativeDriver: Platform.OS !== 'web' }).start();
  }, [tiltTo, tilt]);
  const transform = [
    { translateX: drift.interpolate({ inputRange: [-1, 1], outputRange: [-3 * reach, 3 * reach] }) },
    { translateY: drift.interpolate({ inputRange: [-1, 1], outputRange: [2 * reach, -3 * reach] }) },
    { rotate: tilt.interpolate({ inputRange: [0, 1], outputRange: angles }) },
  ];
  return <Animated.View style={[style, { transform }]}>{children}</Animated.View>;
}

/**
 * Zeichen im Knopf (aus dem Entwurf, Daria, 2026-11-28: „süßes Icon, das für Aus- und Einklappen gut passt“): drei
 * Striche und ein Pfeil. Sortieren: längster Strich oben, Pfeil nach unten. Zusammen: Pfeil nach oben, längster Strich
 * unten.
 */
function SortGlyph({ up, ink }: { up: boolean; ink: string }) {
  // Pfeil mit etwas Abstand zu den Strichen (Daria, 2026-11-28)
  const d = up ? 'M2 4h3M2 8h5M2 12h8M15 13V3M12.5 5.5 15 3l2.5 2.5' : 'M2 4h8M2 8h5M2 12h3M15 3v10M12.5 10.5 15 13l2.5-2.5';
  return (
    <Svg width={19} height={16} viewBox="0 0 19 16" fill="none">
      <Path d={d} stroke={ink} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
