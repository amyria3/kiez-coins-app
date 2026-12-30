import { Children, Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, StyleSheet, View, type LayoutChangeEvent, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import * as Clipboard from 'expo-clipboard';
import { HEADING_SCALE, MAX_FONT_SCALE, Text } from '@kiezcoins/ui/components/T';
import { useWordScale } from '@kiezcoins/ui/components/WordFit';

import { themed, bubbles, color, pair, radius, space, stroke, text, withAlpha } from '@kiezcoins/ui/theme/tokens';
import { useColumnGap } from '@kiezcoins/ui/theme/layout';
import { isRtl, t as translate, useTexts } from '@kiezcoins/sprache/texts';
import { openLink } from '@kiezcoins/ui/lib/places';
import { type CatMood } from '@kiezcoins/ui/components/icons/Brand';
import { Icon, type IconName } from '@kiezcoins/ui/components/icons/Icon';
import Svg, { Path, Rect } from 'react-native-svg';
import { IconButton } from '@kiezcoins/ui/components/IconButton';
import { useSectionHeading } from '@kiezcoins/ui/components/SectionIndex';
import { HandFrame } from './HandFrame';
import { SaveMark, type SaveState } from '@kiezcoins/ui/components/SaveMark';
import { FancyFill, useKaterBreath } from './FancyFill';

import { KaterCircle } from '@kiezcoins/ui/components/icons/KaterCircle';
/**
 * Farben und Formen der Blasen aus dem Look. In `themed`, damit sie einem Wechsel des Looks folgen (2026-11-30);
 * gelesen wird beim Zeichnen, z. B. `tone.drawn`.
 */
const tone = themed(() => ({
  /** Jede Blase in gezeichneter Form (`bubbles.frame`) */
  drawn: bubbles.frame === 'drawn',
  // Systemmeldungen als hellblaue Chatblase der App, wie die Antworten auf die Fragen; Icon dunkel wie der Text, nur bei Warnungen (Daria, 2026-11-09)
  skyText: color.system.text,
  /** Fläche der Systemmeldungen im Kiez-Look: Grün des Systems wie die Herzen in der Brille des Katers (Daria, 2026-11-17; vorher Gelbgrün, davor Himmelblau) */
  skyBg: color.system.bg,
  /**
   * Nur Hinweise im Feed: grau in der Kartenfarbe, ohne Rand, helle Schrift (Daria, 2026-11-12). Das Gelbgrün mit 80 %
   * wurde dort neben dem hellen Switch zu Olive. Alle übrigen Systemblasen haben die Farbe des Systems.
   */
  feedText: color.text.primary,
  feedBg: color.bg.surface,
  // Aus dem Token statt fest eingetragen: Vorher stand hier das Gelbgrün, die Blasen blieben nach dem Wechsel aufs
  // Grün des Systems gelbgrün bzw. oliv (Daria, 2026-11-17: „Theming funktioniert offenbar immer noch nicht“)
  skyRgb: rgbOf(color.system.bg),
  feedRgb: rgbOf(color.bg.surface),
  /** Eigene Nachricht wird lila (gefragt, „Ja, los!“): leuchtet wie die Systemblasen auf, 70 → 100 → 80 % (Daria, 2026-11-09) */
  accentRgb: rgbOf(color.accent.primary),
  /** Lila hell in der Farbe des Katers, nicht grün wie die Systemblasen der Krabbe (Daria, 2026-11-11) */
  katerBubble: color.kater.bubble ?? withAlpha(color.accent.primary, 0.22),
  /** Derselbe Ton deckend, für Blasen, die über anderem Inhalt schweben (lila hell auf dem Grund #232326) */
  katerBubbleSolid: color.kater.bubbleSolid,
  katerClose: color.kater.close,
}));

/**
 * Einblenden der Nachrichten im Kiez-Look (Daria, 2026-11-09). Erscheinen mehrere zugleich, kommen sie nacheinander
 * im Abstand von MESSAGE_STAGGER. Systemblasen kommen mit 70 % Deckkraft, leuchten kurz auf 100 % auf und bleiben
 * bei 80 %, die grauen im Feed bleiben bei 100 %. Dabei wachsen sie aus der Ecke beim Avatar. Bei „Bewegung reduzieren“ steht alles sofort im Endzustand.
 */
/** „r, g, b“ aus einer Hex-Farbe, für die Deckkraft-Animation */
function rgbOf(hexColor: string) {
  const hex = hexColor.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ');
}
const MESSAGE_STAGGER = 320;
let nextMessageAt = 0;
/** Reserviert den nächsten freien Zeitpunkt und gibt die Wartezeit bis dahin zurück */
function messageDelay(): number {
  const now = Date.now();
  const start = Math.max(now, nextMessageAt);
  nextMessageAt = start + MESSAGE_STAGGER;
  return start - now;
}

/**
 * Pause nach einer eigenen Nachricht (Daria, 2026-11-10: „Verzögerung bis zur nächsten Bubble grundsätzlich einbauen“):
 * Fragt man etwas oder tippt „Ja, los!“, kommt die Antwort erst nach REPLY_PAUSE, wie wenn jemand tippt.
 */
const REPLY_PAUSE = 700;
function pauseAfterOwnMessage() {
  nextMessageAt = Math.max(nextMessageAt, Date.now() + REPLY_PAUSE);
}

function useMessageIn(feed = false) {
  const shown = useRef(new Animated.Value(0)).current;
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {

    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduce) => {
        if (!alive) return;
        if (reduce) {
          shown.setValue(1);
          t.setValue(2);
          return;
        }
        timer = setTimeout(() => {
          Animated.parallel([
            Animated.timing(shown, { toValue: 1, duration: 140, easing: Easing.out(Easing.quad), useNativeDriver: false }),
            Animated.sequence([
              Animated.timing(t, { toValue: 1, duration: 200, easing: Easing.out(Easing.cubic), useNativeDriver: false }),
              Animated.timing(t, { toValue: 2, duration: 460, easing: Easing.inOut(Easing.quad), useNativeDriver: false }),
            ]),
          ]).start();
        }, messageDelay());
      });
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
    };
  }, [shown, t]);
  return {
    opacity: shown,
    backgroundColor: t.interpolate({
      inputRange: [0, 1, 2],
      outputRange: feed
        ? [`rgba(${tone.feedRgb}, 0.7)`, `rgba(${tone.feedRgb}, 1)`, `rgba(${tone.feedRgb}, 1)`]
        : [`rgba(${tone.skyRgb}, 0.7)`, `rgba(${tone.skyRgb}, 1)`, `rgba(${tone.skyRgb}, 0.8)`],
    }),
    scale: t.interpolate({ inputRange: [0, 1, 2], outputRange: [0.9, 1.04, 1] }),
  };
}

/** Eigene Nachricht wird lila (gefragt, „Ja, los!“): leuchtet wie die Systemblasen auf, 70 → 100 → 80 % (Daria, 2026-11-09) */
function useSentGlow(on: boolean) {
  const t = useRef(new Animated.Value(on ? 2 : 0)).current;
  const was = useRef(on);
  useEffect(() => {
    if (was.current === on) return;
    was.current = on;
    if (!on) {
      t.setValue(0);
      return;
    }
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduce) => {
        if (!alive) return;
        if (reduce) {
          t.setValue(2);
          return;
        }
        t.setValue(0);
        Animated.sequence([
          Animated.timing(t, { toValue: 1, duration: 200, easing: Easing.out(Easing.cubic), useNativeDriver: false }),
          Animated.timing(t, { toValue: 2, duration: 460, easing: Easing.inOut(Easing.quad), useNativeDriver: false }),
        ]).start();
      });
    return () => {
      alive = false;
    };
  }, [on, t]);
  return {
    backgroundColor: t.interpolate({
      inputRange: [0, 1, 2],
      outputRange: [`rgba(${tone.accentRgb}, 0.7)`, `rgba(${tone.accentRgb}, 1)`, `rgba(${tone.accentRgb}, 0.8)`],
    }),
    scale: t.interpolate({ inputRange: [0, 1, 2], outputRange: [0.9, 1.04, 1] }),
  };
}

/** Eigene Nachricht rechts (Frage oder Antwort zum Antippen); `purple`: gefragt bzw. gesendet */
function UserBubble({
  children,
  purple,
  onPress,
  disabled,
  accessibilityState,
}: {
  children: string;
  purple: boolean;
  onPress: () => void;
  disabled?: boolean;
  accessibilityState?: { expanded?: boolean; disabled?: boolean };
}) {
  const on = purple && true;
  const glow = useSentGlow(on);
  // Große Systemschrift (2026-12-30, „Vertrauen/spersonen“): wächst nur so weit, dass das längste Wort in die Blase passt
  const words = useWordScale([children], [styles.questionText, on && styles.questionTextOpen]);
  const maxScale = words.scaleFor(words.space * 0.85 - 28 - 4);
  // Läuft vor dem Einblenden der Antwort, die erst nach dem Prüfen von „Bewegung reduzieren“ ihren Platz bucht
  useEffect(() => {
    if (purple) pauseAfterOwnMessage();
  }, [purple]);
  return (
    <View onLayout={words.onSpace}>
      {words.probe}
    <Animated.View
      style={[
        styles.question,
        on && styles.questionOpen,
        on && { backgroundColor: glow.backgroundColor, transform: [{ scale: glow.scale }] },
        tone.drawn && styles.bubbleDrawn,
      ]}
    >
      {/* Klartext: jede Blase in derselben gezeichneten Form (Daria, 2026-11-29: „Wieder nicht einheitlich. Das nervt.“).
          Frage weiß mit Linie, gestellt in Tinte gefüllt wie eine eigene Nachricht im Chat. Spitze rechts. */}
      {tone.drawn ? <HandFrame fill={on ? color.text.primary : color.bg.screen} line={color.text.primary} seed={children.length} tail="right" /> : null}
      <Pressable
        accessibilityRole="button"
        accessibilityState={accessibilityState}
        disabled={disabled}
        onPress={onPress}
        style={({ pressed }) => [styles.questionInner, pressed && styles.questionPressed]}
      >
        <Text maxFontSizeMultiplier={maxScale} style={[styles.questionText, on && styles.questionTextOpen]}>{children}</Text>
      </Pressable>
    </Animated.View>
    </View>
  );
}

/**
 * Überschrift eines Abschnitts (Daria, 2026-11-10): feierlich statt technisch, daher im Kiez-Look in der Unbounded
 * der großen Überschriften, 18 pt, hell. Steht 12 über dem Inhalt (`SectionBlock`).
 */
/**
 * Eine Linie trennt den Abschnitt vom vorigen. `first`: erster Abschnitt unter einem Seitenkopf mit eigener Fläche, ohne Linie.
 * Meldet sich wie `FieldGroup heading` für den Schnellsprung an (SectionIndex.tsx): Ab 1200 px stehen die Abschnitte
 * von „Was Du so machst“ als „Auf dieser Seite“ in der rechten Spalte (2026-11-29).
 */
export function SectionLabel({ children, first }: { children: string; first?: boolean }) {
  const ref = useSectionHeading(children, true);
  return (
    <Text maxFontSizeMultiplier={HEADING_SCALE} ref={ref} style={[styles.sectionLabel, !first && styles.sectionLine]} accessibilityRole="header">
      {children}
    </Text>
  );
}

/** Abschnitt mit Überschrift, 8 Abstand darunter */
export function SectionBlock({ label, children, first }: { label: string; children: ReactNode; first?: boolean }) {
  // Abstand zwischen Überschrift und Inhalt aus der Rolle `item` (Designprinzipien 2026-11-29)
  const g = useColumnGap();
  return (
    <View style={[styles.sectionBlock, { gap: g.item }]}>
      <SectionLabel first={first}>{label}</SectionLabel>
      {children}
    </View>
  );
}

/**
 * Pfeil für aufklappbare Abschnitte: der Pfeil nach rechts, gedreht. Zu zeigt er nach unten, offen nach oben
 * (Daria, 2026-11-23). Der Pfeil nach rechts allein bleibt Knöpfen, die eine andere Seite öffnen.
 */
export function CollapseArrow({ open, color: tint }: { open: boolean; color: string }) {
  return (
    <View style={open ? styles.arrowUp : styles.arrowDown}>
      {/* In Arabisch und Hebräisch nicht spiegeln, sonst zeigt der gedrehte Pfeil in die Gegenrichtung */}
      <Icon name="chevron-right" size={20} color={tint} flip={isRtl()} />
    </View>
  );
}

/** Adressen im Text: mit https:// oder als Domain wie developers.facebook.com, nicht Teil eines @-Handles */
const LINK = /https?:\/\/[^\s]+|(?:[a-z0-9-]+\.)+(?:com|de|org|net|social|app|io|eu)(?:\/[^\s]*)?/gi;

function linkParts(value: string): (string | { label: string; url: string })[] {
  const parts: (string | { label: string; url: string })[] = [];
  let rest = 0;
  for (const m of value.matchAll(LINK)) {
    const start = m.index ?? 0;
    const before = value[start - 1];
    if (before === '@' || before === '.' || (before && /[\w/]/.test(before))) continue;
    // Satzzeichen am Ende gehören nicht zur Adresse
    const label = m[0].replace(/[.,;:!?)»“]+$/, '');
    if (start > rest) parts.push(value.slice(rest, start));
    parts.push({ label, url: /^https?:/i.test(label) ? label : `https://${label}` });
    rest = start + label.length;
  }
  if (rest < value.length) parts.push(value.slice(rest));
  return parts;
}

/**
 * Text mit Adressen als Links (Daria, 2026-11-09): unterstrichen, ein Tipp öffnet sie. Ohne Adresse ganz normaler
 * Text. Übersetzt wird vor dem Aufteilen, damit die Übersetzung den ganzen Satz findet.
 */
export function LinkedText({ value, style, own = false, maxScale }: { value: string; style?: StyleProp<TextStyle>; own?: boolean; maxScale?: number }) {
  useTexts();
  // `own`: eigener Text der Person (z. B. Notiz an einer Erinnerung), wird nicht übersetzt
  const text = own ? value : translate(value);
  const parts = linkParts(text);
  // Systemnachrichten lassen sich kopieren, z. B. Namen und Befugnisse aus Anleitungen (Daria, 2026-11-09)
  if (parts.length === 1 && typeof parts[0] === 'string') return <Text maxFontSizeMultiplier={maxScale} style={style} noTranslate={own} selectable>{value}</Text>;
  return (
    <Text maxFontSizeMultiplier={maxScale} style={style} noTranslate selectable>
      {parts.map((part, i) =>
        typeof part === 'string' ? (
          part
        ) : (
          <Text key={i} noTranslate accessibilityRole="link" style={styles.link} onPress={() => openLink(part.url)}>
            {part.label}
          </Text>
        ),
      )}
    </Text>
  );
}

/**
 * Rolle „System“ (Daria, 2026-11-09): Absender der gelbgrünen Systemnachrichten, links neben jeder Blase wie ein Absender im Chat.
 * Avatar als eigene Pixel-Krabbe im Sticker-Stil statt Emoji 👾 im schwarzen Kreis (Daria, 2026-11-10): Grüner Körper (seit 2026-11-11),
 * dunkle Kontur und helle Sticker-Kante, damit sie sich auf dem dunklen Grund abhebt. Ohne Kreis dahinter.
 */
// P = Körper, E = Auge. Die dunkle Kontur und die helle Kante entstehen darum herum (je ein Pixel, auch über Eck).
const KRABBE = [
  '.PP.......PP.',
  'P.....P.....P',
  'P...PPPPP...P',
  'PP.PPPPPPP.PP',
  '.PPPPPPPPPPP.',
  '..PPEPPPEPP..',
  '...PPPPPPP...',
  '...P.P.P.P...',
  '..PP.....PP..',
];
const KRABBE_PIXEL = (() => {
  const h = KRABBE.length + 4;
  const w = KRABBE[0].length + 4;
  // 0 leer, 1 Kante, 2 Kontur, 3 Körper
  const g = Array.from({ length: h }, () => Array<number>(w).fill(0));
  KRABBE.forEach((row, y) => [...row].forEach((c, x) => (g[y + 2][x + 2] = c === 'P' ? 3 : c === 'E' ? 2 : 0)));
  const ring = (from: number, value: number) => {
    const add: [number, number][] = [];
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        if (g[y][x]) continue;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) if ((g[y + dy]?.[x + dx] ?? 0) >= from) add.push([x, y]);
      }
    add.forEach(([x, y]) => (g[y][x] = value));
  };
  ring(2, 2);
  ring(1, 1);
  const pixels: { x: number; y: number; v: number }[] = [];
  g.forEach((row, y) => row.forEach((v, x) => v && pixels.push({ x, y, v })));
  return { w, h, pixels };
})();
/**
 * Klartext: Kante als gezeichnete Linie statt Pixeltreppe, innen bleiben die Pixel (R = 1: Einbuchtungen deutlicher, Daria, 2026-11-29: „einbuchtung bisschen mehr“; vorher Daria, 2026-11-29: „Variante der
 * Krabbe mit gezeichnetem (leicht unregelmäßigen) Rand, innendrin weiter Pixel“). Die äußere Kante der Pixel wird
 * abgefahren und geglättet, eine langsame Welle macht sie leicht unregelmäßig, damit die Linie wie von Hand wirkt.
 */
const KRABBE_RAND = (() => {
  const { pixels } = KRABBE_PIXEL;
  const filled = new Set(pixels.map(({ x, y }) => `${x},${y}`));
  const on = (x: number, y: number) => filled.has(`${x},${y}`);
  const next = new Map<string, [number, number]>();
  pixels.forEach(({ x, y }) => {
    // Kanten im Uhrzeigersinn, nur wo der Nachbar leer ist
    if (!on(x, y - 1)) next.set(`${x},${y}`, [x + 1, y]);
    if (!on(x + 1, y)) next.set(`${x + 1},${y}`, [x + 1, y + 1]);
    if (!on(x, y + 1)) next.set(`${x + 1},${y + 1}`, [x, y + 1]);
    if (!on(x - 1, y)) next.set(`${x},${y + 1}`, [x, y]);
  });
  // Oberster linker Punkt liegt sicher auf der Außenkante
  const startKey = [...next.keys()].sort((a, b) => {
    const [ax, ay] = a.split(',').map(Number);
    const [bx, by] = b.split(',').map(Number);
    return ay - by || ax - bx;
  })[0];
  let loop: [number, number][] = [];
  let key = startKey;
  for (let n = 0; n < next.size + 1; n++) {
    const p = next.get(key);
    if (!p) break;
    loop.push(p);
    key = `${p[0]},${p[1]}`;
    if (key === startKey) break;
  }
  // Treppen glätten: jeder Punkt wird zum Mittel seiner Nachbarn auf der Kante, danach eine langsame Welle
  const n = loop.length;
  const R = 1;
  const smooth = loop.map((_, i) => {
    let sx = 0;
    let sy = 0;
    for (let k = -R; k <= R; k++) {
      const [x, y] = loop[(i + k + n) % n];
      sx += x;
      sy += y;
    }
    return [sx / (2 * R + 1), sy / (2 * R + 1)] as [number, number];
  });
  // Linie nach außen schieben, die Welle nur nach außen: Sie schneidet nie in die weiße Kante um die Pixel
  // (Daria, 2026-11-29: „cool nur bitte nicht abschneiden“)
  const out = (i: number) => 0.45 + 0.12 * (1 + Math.sin((i / n) * Math.PI * 2 * 3));
  return (
    smooth
      .map(([x, y], i) => {
        const [ax, ay] = smooth[(i - 1 + n) % n];
        const [bx, by] = smooth[(i + 1) % n];
        const dx = bx - ax;
        const dy = by - ay;
        const len = Math.hypot(dx, dy) || 1;
        // Kante läuft im Uhrzeigersinn, außen liegt rechts davon: (dy, -dx)
        const px = x + (dy / len) * out(i);
        const py = y + (-dx / len) * out(i);
        return `${i ? 'L' : 'M'}${px.toFixed(2)} ${py.toFixed(2)}`;
      })
      .join('') + 'Z'
  );
})();
/** Etwas kleiner als ein Profilbild (Daria, 2026-11-10) */
const KRABBE_WIDTH = 28;
/**
 * Grüner Körper statt Lila (Daria, 2026-11-11): Lila tragen die eigenen Nachrichten, die Krabbe hebt sich davon ab.
 * Seit 2026-11-17 dasselbe Grün wie die Systemblase: eine Farbe fürs ganze System (Daria).
 */
const KRABBE_COLOR: Record<number, string> = themed(() => ({
  1: color.text.primary,
  2: color.bg.screen,
  3: color.system.crab,
}));

export function SystemAvatar() {
  const { w, h, pixels } = KRABBE_PIXEL;
  return (
    <View style={styles.systemAvatar} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {/* Klartext: ein Pixel Rand rundum, damit die nach außen geschobene Linie nicht abgeschnitten wird. Die Krabbe
          bleibt gleich groß, der Rand ragt über den Platz hinaus. */}
      <Svg
        width={bubbles.crabOutline ? (KRABBE_WIDTH * (w + 2)) / w : KRABBE_WIDTH}
        height={bubbles.crabOutline ? (KRABBE_WIDTH * (h + 2)) / w : (KRABBE_WIDTH * h) / w}
        viewBox={bubbles.crabOutline ? `-1 -1 ${w + 2} ${h + 2}` : `0 0 ${w} ${h}`}
        style={bubbles.crabOutline ? { margin: -KRABBE_WIDTH / w } : undefined}
      >
        {bubbles.crabOutline ? <Path d={KRABBE_RAND} fill={color.bg.screen} /> : null}
        {pixels.map(({ x, y, v }) =>
          // Klartext: die äußere Pixelkante ersetzt die gezeichnete Linie
          bubbles.crabOutline && v === 1 ? null : (
            // etwas überlappend, damit beim Skalieren keine Haarlinien zwischen den Pixeln entstehen
            <Rect key={`${x}-${y}`} x={x} y={y} width={1.04} height={1.04} fill={KRABBE_COLOR[v]} />
          ),
        )}
        {bubbles.crabOutline ? (
          <Path d={KRABBE_RAND} fill="none" stroke={color.text.primary} strokeWidth={(stroke.primary * w) / KRABBE_WIDTH} strokeLinejoin="round" />
        ) : null}
      </Svg>
    </View>
  );
}

/** Kiez-Look: Systemnachricht mit Avatar links, unten bündig wie im Chat */
function FromSystem({
  children,
  style,
  opacity,
  avatarSlot,
  stacked,
  onLayout,
  probe,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Avatar und Blase erscheinen gemeinsam (useMessageIn) */
  opacity?: Animated.Value;
  /** Breite des Platzes für den Avatar, z. B. so breit wie der Kater darüber, damit die Blasen untereinander bündig stehen */
  avatarSlot?: number;
  /** Große Schrift: Passt das längste Wort neben dem Avatar nicht, steht er über der Blase (`useWordScale`) */
  stacked?: boolean;
  onLayout?: (e: LayoutChangeEvent) => void;
  probe?: ReactNode;
}) {

  return (
    <Animated.View onLayout={onLayout} style={[styles.systemRow, stacked && styles.systemRowStacked, style, opacity ? { opacity } : null]}>
      {probe}
      {avatarSlot ? <View style={[styles.systemAvatarSlot, { width: avatarSlot }]}><SystemAvatar /></View> : <SystemAvatar />}
      {children}
    </Animated.View>
  );
}

/**
 * Figma „Notice“: `info` für Erklärungen, `warning` für Dinge mit Folgen. Mit `onClose` ein Kreuz rechts.
 * Jede Blase hat unten links die spitze Ecke wie eine Sprechblase, da jede ihren Avatar hat (Daria, 2026-11-09).
 * `tail` ist deshalb ohne Wirkung. `feed` macht die Blase grau statt gelbgrün, nur für Hinweise im Feed (Daria, 2026-11-12).
 */
/** „https://www.facebook.com/v21.0/dialog/oauth?client_id=…“ → „facebook.com/v21.0/dialog/oauth…“ */
export function shortAddress(link: string): string {
  try {
    const url = new URL(link);
    const path = url.pathname.replace(/\/$/, '');
    return `${url.hostname.replace(/^www\./, '')}${path}${url.search || url.hash ? '…' : ''}`;
  } catch {
    return link;
  }
}

export function Notice({
  message,
  variant = 'info',
  onClose,
  feed = false,
  action,
  link,
  children,
  avatarSlot,
  inline,
}: {
  message: string;
  /**
   * Adresse unter dem Text, gekürzt angezeigt, mit Kopieren-Icon daneben; kopiert wird die volle Adresse
   * (Maria Arkadieff, 2026-12-21: „kopieren-Icon … Adresse abkürzen, wie auf guten Plattformen“)
   */
  link?: string;
  variant?: 'info' | 'warning';
  /** Siehe `FromSystem` */
  avatarSlot?: number;
  onClose?: () => void;
  tail?: boolean;
  feed?: boolean;
  /** Link unter dem Text, z. B. „Im Kiez ansehen“ (Daria, 2026-11-16) */
  action?: { label: string; onPress: () => void };
  /** Inhalt unter dem Text in derselben Blase, z. B. die Belohnung eines Rätsels (Daria, 2026-12-12) */
  children?: ReactNode;
  /**
   * Worte im Text als Link, z. B. „in den Einstellungen“ (Maria Arkadieff, 2026-12-28: Nennt ein Text eine Einstellung,
   * ist er ein Link dorthin, „immer!“)
   */
  inline?: { words: string; onPress: () => void };
}) {
  const t = useTexts();
  const [copied, setCopied] = useState(false);
  const sky = useMessageIn(feed);
  const ink = feed ? tone.feedText : tone.skyText;
  // Große Systemschrift (2026-12-30): Passt das längste Wort neben der Krabbe nicht, steht sie über der Blase. Passt es
  // auch über die volle Breite nicht, wächst die Schrift nur so weit, dass es passt (`useWordScale`)
  // Gemessen in derselben Schrift wie der Text (vorher nur `noticeText`, die kleinere Grundschrift: Die Rechnung kam zu
  // klein heraus und „Datenschutzbeschränk/ungen“ brach trotzdem, Simulator 2026-12-30)
  const words = useWordScale([t(message)], [styles.noticeText, styles.noticeTextSky, feed && styles.noticeTextFeed]);
  const inside = 28 + (variant === 'warning' ? 25 : 0) + (onClose ? KATER_CLOSE_ROOM : 0);
  const beside = Math.min(words.space * 0.88, words.space - (avatarSlot ?? KRABBE_WIDTH) - space[8]) - inside;
  const stacked = words.measured && !words.fits(beside);
  const maxScale = words.scaleFor(stacked ? words.space - inside : beside);
  return (
    <FromSystem opacity={sky.opacity} avatarSlot={avatarSlot} stacked={stacked} onLayout={words.onSpace} probe={words.probe}>
    <Animated.View
      style={[
        styles.notice,
        styles.noticeSky,
        stacked ? styles.noticeStacked : null,
        children ? styles.noticeFull : null,
        { backgroundColor: tone.drawn ? 'transparent' : sky.backgroundColor, transform: [{ scale: sky.scale }] },
      ]}
      accessibilityRole={variant === 'warning' ? 'alert' : undefined}
    >
      {/* Klartext: Blase als gezeichnete Linie, weiß auf Weiß war sie unsichtbar (Daria, 2026-11-29: „seltsames Layout, vlt Blase als Linie“) */}
      {tone.drawn ? <HandFrame fill={color.bg.screen} line={ink} seed={message.length} tail /> : null}
      {/* Kiez-Look: Icon nur bei Warnungen, sonst sähen Warnung und Info gleich aus (Daria, 2026-11-09).
          Feste Größe, sonst schrumpft das Icon neben langem Text. */}
      {variant === 'warning' ? (
        <View style={styles.noticeIcon}>
          <Icon
            name="info-filled"
            size={17}
            color={ink}
          />
        </View>
      ) : null}
      {action ? (
        <View style={styles.noticeWithAction}>
          <LinkedText maxScale={maxScale} style={[styles.noticeText, styles.noticeTextSky, feed && styles.noticeTextFeed]} value={message} />
          <Text maxFontSizeMultiplier={maxScale} accessibilityRole="link" onPress={action.onPress} style={[styles.noticeText, styles.noticeTextSky, feed && styles.noticeTextFeed, styles.noticeAction, { color: ink }]}>
            {t(action.label)}
          </Text>
        </View>
      ) : link ? (
        <View style={styles.noticeWithAction}>
          <LinkedText maxScale={maxScale} style={[styles.noticeText, styles.noticeTextSky, feed && styles.noticeTextFeed]} value={message} />
          <View style={styles.noticeLinkRow}>
            <Text
              noTranslate
              numberOfLines={1}
              accessibilityRole="link"
              onPress={() => openLink(link)}
              style={[styles.noticeText, styles.noticeTextSky, feed && styles.noticeTextFeed, styles.noticeAction, styles.noticeLinkText, { color: ink }]}
            >
              {shortAddress(link)}
            </Text>
            <IconButton
              icon={copied ? 'check' : 'copy'}
              iconSize={18}
              iconColor={ink}
              accessibilityLabel={t(copied ? 'Kopiert' : 'Adresse kopieren')}
              onPress={() =>
                Clipboard.setStringAsync(link).then(() => {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                })
              }
              style={styles.noticeCopy}
            />
          </View>
        </View>
      ) : inline ? (
        <Text noTranslate selectable maxFontSizeMultiplier={maxScale} style={[styles.noticeText, styles.noticeTextSky, feed && styles.noticeTextFeed]}>
          {(() => {
            const full = t(message);
            const words = t(inline.words);
            const at = full.indexOf(words);
            if (at < 0) return full;
            return [
              full.slice(0, at),
              <Text key="link" noTranslate accessibilityRole="link" style={styles.link} onPress={inline.onPress}>
                {words}
              </Text>,
              full.slice(at + words.length),
            ];
          })()}
        </Text>
      ) : children ? (
        <View style={styles.noticeWithContent}>
          <LinkedText maxScale={maxScale} style={[styles.noticeText, styles.noticeTextSky, feed && styles.noticeTextFeed]} value={message} />
          {children}
        </View>
      ) : (
        <LinkedText maxScale={maxScale} style={[styles.noticeText, styles.noticeTextSky, feed && styles.noticeTextFeed]} value={message} />
      )}
      {onClose ? (
        <IconButton
          icon="close"
          iconSize={14}
          iconColor={ink}
          accessibilityLabel={t('Hinweis schließen')}
          onPress={onClose}
          style={styles.noticeClose}
        />
      ) : null}
    </Animated.View>
    </FromSystem>
  );
}

/**
 * Abstände im Chat (Daria, 2026-11-09): zwischen Nachrichten derselben Seite klein, beim Wechsel zwischen Frage
 * und App etwas größer. Wechsel von 12 auf 6 verringert (Daria, 2026-11-11: „reduce spacing between bubbles“).
 */
export const CHAT_GAP_SAME = space[4];
/** Rundung der Chatblasen (Frage, Antwort, Systemmeldung): so rund wie Dialoge (Daria, 2026-11-13) */
const CHAT_RADIUS = radius.xl;
export const CHAT_GAP_CHANGE = space[6];

/**
 * Hinweis als Frage (Daria, 2026-11-09): blasse Chatnachricht rechts, wie selbst gefragt. Ein Tipp zeigt darunter
 * links die Antwort als Chatnachricht, ein zweiter Tipp blendet sie wieder aus.
 * `then`: weitere Nachrichten der App (z. B. eine Warnung). Sie folgen dicht auf die Antwort, bei zugeklappter
 * Frage mit dem größeren Abstand. Offen bekommt das Ganze unten Luft, da danach meist wieder eine Frage folgt.
 */
export function QuestionHint({ question, answer, then }: { question: string; answer: string; then?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const shown = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!open) return;
    shown.setValue(0);
    // Nur im Fashionable Look, im Kiez-Look blendet SkyAnswer selbst ein
    Animated.timing(shown, { toValue: 1, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [open, shown]);
  return (
    <View style={open ? styles.qaOpen : undefined}>
      <UserBubble purple={open} accessibilityState={{ expanded: open }} onPress={() => setOpen((o) => !o)}>
        {question}
      </UserBubble>
      {open ? (
        (
          <SkyAnswer answer={answer} />
        )
      ) : null}
      {then ? <View style={open ? styles.afterSame : styles.afterChange}>{then}</View> : null}
    </View>
  );
}

/** Antwort im Kiez-Look: blendet ein und leuchtet auf wie die übrigen Systemblasen (useMessageIn) */
function SkyAnswer({ answer }: { answer: string }) {
  const sky = useMessageIn();
  const tx = useTexts();
  // Große Systemschrift wie bei `Notice`: Krabbe über der Blase, Schrift nur so groß, dass das längste Wort passt
  const words = useWordScale([tx(answer)], [styles.answerText, styles.answerTextSky]);
  const inside = 28;
  const beside = Math.min(words.space * 0.88, words.space - KRABBE_WIDTH - space[8]) - inside;
  const stacked = words.measured && !words.fits(beside);
  const maxScale = words.scaleFor(stacked ? words.space - inside : beside);
  return (
    <FromSystem style={styles.afterChange} opacity={sky.opacity} stacked={stacked} onLayout={words.onSpace} probe={words.probe}>
      <Animated.View
        style={[styles.answer, styles.answerSky, stacked ? styles.noticeStacked : null, { backgroundColor: sky.backgroundColor, transform: [{ scale: sky.scale }] }, tone.drawn && styles.bubbleDrawn]}
      >
        {/* Klartext: Antwort der Krabbe wie jede Systemblase, weiß mit gezeichneter Linie (Daria, 2026-11-29) */}
        {tone.drawn ? <HandFrame fill={color.bg.screen} line={color.text.primary} seed={answer.length} tail /> : null}
        <LinkedText maxScale={maxScale} style={[styles.answerText, styles.answerTextSky]} value={answer} />
      </Animated.View>
    </FromSystem>
  );
}

/**
 * Frage, mit der eine Erklärung beginnt (Daria, 2026-11-11): rechts wie eine eigene Nachricht. Erst blass, die
 * Person stellt sie mit einem Tipp, dann wird sie lila wie gesendet und bleibt so stehen. Was danach kommt, zeigt der
 * Aufrufer erst mit `asked` (Daria, 2026-11-11: „bei einer Frage immer auf den Tipp warten“).
 * Für Anleitungen (`SetupSteps`, Weiterposten) und `Explanation`. Zum Auf- und Zuklappen dient `QuestionHint`.
 */
export function AskedQuestion({ question, asked, onAsk }: { question: string; asked: boolean; onAsk: () => void }) {
  return (
    <UserBubble purple={asked} disabled={asked} accessibilityState={{ disabled: asked }} onPress={onAsk}>
      {question}
    </UserBubble>
  );
}

/**
 * Erklärung oben auf einem Screen (Daria, 2026-11-11): rechts die Frage, nach einem Tipp darauf links die Antwort
 * der App mit der Krabbe. Ersetzt die graue Kater-Karte überall dort, wo sie erklärt, was der Screen tut
 * (Designsystem › So schreibt die App Erklärungen, Regel 1).
 */
export function Explanation({ question, answer }: { question: string; answer: string }) {
  const [asked, setAsked] = useState(false);
  return (
    <View>
      <AskedQuestion question={question} asked={asked} onAsk={() => setAsked(true)} />
      {asked ? (
        <View style={styles.afterChange}>
          <Notice message={answer} />
        </View>
      ) : null}
    </View>
  );
}

/**
 * Antwort zum Antippen (Daria, 2026-11-09): rechts wie eine eigene Nachricht, z. B. „Ja, los!“. Angetippt wird sie
 * lila wie gesendet und bleibt so stehen.
 */
/**
 * `toggle` (2026-12-30, Digital Detox): Die Antwort bleibt antippbar und zeigt nur, ob sie gilt (z. B. „Vorwarnung 5
 * Minuten vor der Sperre“ an und aus). Vorher war sie gesendet gesperrt, und die Bedienungshilfe meldete „deaktiviert“.
 */
export function ChatReply({ label, sent, onPress, toggle }: { label: string; sent: boolean; onPress: () => void; toggle?: boolean }) {
  const tx = useTexts();
  // Kommt nach den Systemnachrichten davor an die Reihe (useMessageIn)
  const { opacity } = useMessageIn();
  const locked = sent && !toggle;
  return (
    <Animated.View style={{ opacity }}>
      <UserBubble purple={sent} accessibilityState={{ disabled: locked }} disabled={locked} onPress={onPress}>
        {tx(label)}
      </UserBubble>
    </Animated.View>
  );
}

/**
 * Gesagtes der Person rechts, nicht zum Antippen, z. B. der gesprochene Satz beim Sprechen im Kalender (Maria
 * Arkadieff, 2026-12-29). Solange er noch ankommt (`done` false), steht er hell mit Linie; angekommen färbt er sich wie
 * eine gesendete Antwort (dasselbe Aufleuchten wie `ChatReply`).
 */
export function SaidBubble({ said, done }: { said: string; done: boolean }) {
  if (done) return <UserBubble purple disabled accessibilityState={{ disabled: true }} onPress={() => {}}>{said}</UserBubble>;
  // Noch nicht angekommen: gestrichelt wie ein Entwurf und in Tinte statt Grau, damit es nicht wie eine Antwort zum
  // Antippen aussieht
  return (
    <View style={[styles.question, styles.saidLive]}>
      <HandFrame fill={color.bg.screen} line={color.text.primary} seed={1} tail="right" dashed />
      <View style={styles.questionInner}>
        <Text noTranslate style={[styles.questionText, styles.saidLiveText]}>{said}</Text>
      </View>
    </View>
  );
}

/** Figma „InfoRow“: Wert links, Icon rechts in einer 24er-Box. */
/** `placeholder`: graue, kursive Zeile für eine fehlende Angabe, z. B. im leeren Schaufenster (Daria, 2026-11-11) */
export function InfoRow({ icon, value, placeholder }: { icon: IconName; value: string; placeholder?: boolean }) {
  return (
    <View style={styles.infoRow}>
      <Text style={[styles.infoText, placeholder && styles.infoPlaceholder]}>{value}</Text>
      <View style={styles.iconBox}>
        <Icon name={icon} size={icon === 'map-pin' ? 22 : 24} />
      </View>
    </View>
  );
}

/** Etwas größer als ein Profilbild in der Liste (Daria, 2026-11-11) */
export const KATER_AVATAR = 44;
/** Innenabstand der Kater-Blase links und rechts */
const BUBBLE_PADDING_X = 14;
/** Platz, den das Kreuz in der Blase braucht (14 Icon, 4 Abstand, Rest im Innenabstand) */
const KATER_CLOSE_ROOM = 28;

/**
 * Der Kater spricht (Daria, 2026-11-11). Eine Komponente für alles, was der Kater sagt.
 * Kiez-Look: Sprechblase wie im Chat, lila hell, Kater im Kreis links unten bündig, die spitze Ecke unten links
 * zeigt auf ihn. Optional mit fetter Überschrift. Ein Tipp auf die Blase führt weiter (`onPress`), das Kreuz
 * schließt sie (`onClose`).
 * Fashionable Look bleibt wie bisher: Blase mit Spitze, Kater nach `mood` in der Kachel daneben (Daria, 30.10.2026).
 * Erklärungen, was ein Screen tut, schreibt nicht der Kater, sondern die Krabbe (`Explanation`, `Notice`).
 */
export function KaterCard({
  children,
  title,
  mood = 'default',
  onPress,
  onClose,
  accessibilityHint,
  floating,
  then,
  face,
  avatar: ownAvatar,
}: {
  children: ReactNode;
  title?: string;
  mood?: CatMood;
  onPress?: () => void;
  onClose?: () => void;
  accessibilityHint?: string;
  /** Schwebt über anderem Inhalt: Blase deckend statt durchscheinend */
  floating?: boolean;
  /**
   * Weitere Nachrichten des Katers, je eine eigene Blase darunter, die nacheinander erscheinen wie im Chat. Der Kater
   * sitzt einmal neben der letzten (Daria, 2026-11-30: „3 Nachrichten“ auf „Neu anfangen“).
   */
  then?: string[];
  /**
   * Statt des Katers spricht ein Mensch mit eigenem Bild, z. B. Maria Arkadieff im Onboarding
   * (Maria, 2026-12-20: „mein Avatar aus meiner Visitenkarte“). Gleiche Blase, gleicher Platz, runder Ausschnitt.
   */
  face?: { source: number; label: string };
  /** Eigenes Bild statt des runden Katers, z. B. sein Profilbild im Gespräch mit ihm */
  avatar?: ReactNode;
}) {
  // Texte aus dem CMS (Tabelle app_texts). Nur reiner Text lässt sich ersetzen; Texte mit Namen
  // setzen die Screens selbst über t() mit Platzhaltern zusammen.
  const tx = useTexts();
  if (typeof children === 'string') children = tx(children);
  if (title) title = tx(title);
  const role = onPress ? ('button' as const) : undefined;
  // Mono (Daria, 2026-11-28: „Same moving gradient for bubble and icon? Otherwise it's same color like calendar card“):
  // Die Blase bekommt den Verlauf der Bildmarke und atmet. Der runde Kater daneben trägt seit 2026-12-20 in jedem Look
  // dieselbe ruhige Fläche im Ring (Maria: „ÜBERALL in diesem Look“).
  const katerFancy = bubbles.kater === 'fancy';
  const breath = useKaterBreath(katerFancy);
  // Große Systemschrift (2026-12-24): Passt das längste Wort neben dem Kater nicht in die Blase, sitzt der Kater über ihr
  // und die Blase nimmt die ganze Breite. Sonst brach „hinbringen?“ mitten im Wort. Gemessen in der Schrift der Blase.
  // Gemessen werden auch die weiteren Nachrichten (`then`). Passt das längste Wort auch über die volle Breite nicht,
  // wächst die Schrift nur so weit, dass es passt (`useWordScale`, 2026-12-30).
  const fit = useWordScale([...(typeof children === 'string' ? [children] : []), ...(then ?? []).map((line) => tx(line))], styles.katerText);
  const inside = BUBBLE_PADDING_X * 2 + 4 + (onClose ? KATER_CLOSE_ROOM : 0);
  const beside = Math.min(fit.space * 0.88, fit.space - KATER_AVATAR - space[8]) - inside;
  const stacked = fit.measured && !fit.fits(beside);
  const maxScale = fit.scaleFor(stacked ? fit.space - inside : beside);
  const bubble = (content: ReactNode, opts: { title?: string; close?: boolean; tail: boolean; seed: number; wide: boolean }) => (
    <Pressable accessibilityRole={role} accessibilityHint={accessibilityHint} onPress={onPress} disabled={!onPress} style={[styles.katerBubble, (opts.wide || stacked) && styles.katerBubbleInColumn, floating && styles.katerBubbleSolid, katerFancy && styles.katerBubbleGradient, tone.drawn && styles.katerBubbleDrawn]}>
      {/* Klartext: Blase mit gezeichneter Linie wie die Hinweise (Daria, 2026-11-29: „Bewusste abweichung, dass diese Sprechblase keinen Rand hat?“).
          Weiß statt Gelb: Gelb mit Linie wirkte wie ein Klebezettel neben dem lila Kater („nicht zufrieden, irgendwie“) */}
      {tone.drawn ? <HandFrame fill={color.bg.screen} line={color.text.primary} seed={opts.seed} tail={opts.tail && !stacked} /> : null}
      {katerFancy ? <FancyFill pulse={breath} /> : null}
      <View style={styles.speechTexts}>
        {opts.title ? <Text style={styles.speechTitle}>{opts.title}</Text> : null}
        <Text maxFontSizeMultiplier={maxScale} style={styles.katerText}>{content}</Text>
      </View>
      {opts.close && onClose ? (
        <IconButton
          icon="close"
          iconSize={14}
          iconColor={tone.katerClose}
          accessibilityLabel={tx('Hinweis schließen')}
          onPress={onClose}
          style={styles.katerClose}
        />
      ) : null}
    </Pressable>
  );

  const avatar = ownAvatar ? (
    ownAvatar
  ) : face ? (
    <Image source={face.source} accessibilityLabel={tx(face.label)} style={styles.face} contentFit="cover" />
  ) : (
    <KaterCircle size={KATER_AVATAR} />
  );
  if (!then?.length) {
    return (
      <View style={[styles.katerRow, stacked && styles.katerRowStacked]} onLayout={fit.onSpace}>
        {fit.probe}
        {avatar}
        {bubble(children, { title, close: true, tail: true, seed: 1, wide: false })}
      </View>
    );
  }
  return (
    <View style={[styles.katerRow, stacked && styles.katerRowStacked]} onLayout={fit.onSpace}>
      {fit.probe}
      {avatar}
      <View style={[styles.katerColumn, stacked && styles.katerColumnStacked]}>
        {bubble(children, { title, close: true, tail: false, seed: 1, wide: true })}
        {then.map((line, i) => (
          <KaterLaterIn key={i}>{bubble(tx(line), { tail: i === then.length - 1, seed: i + 2, wide: true })}</KaterLaterIn>
        ))}
      </View>
    </View>
  );
}

/** Nächste Nachricht des Katers: erscheint nach der davor (useMessageIn) */
function KaterLaterIn({ children }: { children: ReactNode }) {
  const { opacity } = useMessageIn();
  // Volle Breite der Spalte, die Blase darin so breit wie ihr Text (alignItems). Vorher passte sich die Hülle selbst an
  // die Blase an (alignSelf flex-start), und deren maxWidth 100 % bezog sich auf eine noch unbestimmte Breite: Yoga maß
  // den Text am iPhone mit fast null Platz, die Blasen standen leer und 52 pt schmal (Simulator, 2026-12-30). Im Web
  // fiel das nicht auf.
  return <Animated.View style={{ opacity, alignSelf: 'stretch', alignItems: 'flex-start' }}>{children}</Animated.View>;
}

/** Figma „OperationTag“: Operationsname oben links auf dem Foto, nur für die annehmende Person. */
export function OperationTag({ name }: { name: string }) {
  return (
    <View style={styles.tag}>
      <Text style={styles.tagText} numberOfLines={1}>
        {name}
      </Text>
    </View>
  );
}

/**
 * Label und Wert nebeneinander, als Regel für alle solchen Zeilen (Daria, 02.12.2026): Die Zeile bricht um (flex-wrap),
 * sobald neben dem Label weniger als `pair.valueMin` für den Wert bleibt. Dann steht der Wert unter dem Label. Ein Wort
 * bricht so nie mitten drin. `row` an die Zeile, `label` ans Label (behält seine Breite), `value` an die Zelle des Werts.
 */
export const pairStyles = themed(() => StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space[16], rowGap: space[4] },
  label: { flexShrink: 0 },
  value: { flexGrow: 1, flexShrink: 1, flexBasis: pair.valueMin, minWidth: 0 },
}));

/**
 * Einstellungsseite in Abschnitten (Daria, 2026-12-02: „Prüfe … woher Inkonsistenzen kommen“): 40 zwischen den
 * Abschnitten, dazu die 20 über jeder Überschrift (`FieldGroup heading`). Ein Rahmen für Funktionen, Gruppe,
 * Benachrichtigungen und Schaufenster, damit keine Seite eigene Abstände erfindet. Schalterzeilen: `SwitchRow`.
 */
export const SECTION_GAP = space[40];
export function SettingsSections({ children }: { children: ReactNode }) {
  return <View style={styles.sections}>{children}</View>;
}

/**
 * Abschnitt mit kleiner Überschrift (z. B. „Coins (optional)“, „Notiz“). `large`: etwas größere Überschrift für
 * Seiten aus mehreren Abschnitten (Daria, 2026-11-09). `heading`: Abschnittsüberschrift auf Einstellungsseiten wie
 * Funktionen und Kalender, deutlich größer und mit mehr Luft darüber (Daria, 2026-11-10).
 */
export function FieldGroup({
  label,
  children,
  large,
  heading,
  blocks,
  open,
  onToggle,
  closedHint,
  saveState,
}: {
  label: string;
  children: ReactNode;
  large?: boolean;
  heading?: boolean;
  /**
   * Abschnitt aus Blöcken statt aus gleichförmigen Zeilen (Daria, 02.12.2026: „zweites Teil-Layout für komplexere
   * Einstellungsblöcke“). Jedes Kind ist ein Block: eine Zeile samt allem, was an ihr hängt (Frage, Knopf, Feld,
   * Unter-Schalter). Zwischen den Blöcken steht eine Haarlinie, darüber und darunter je 16 bis zur Schrift. So gilt
   * überall dieselbe Leiter: 16 zwischen Zeilen, 20 Überschrift zur ersten Zeile, 32 zwischen Blöcken, 40 zwischen
   * Abschnitten. Ohne Anhänge sieht ein Block aus wie eine Zeile auf „Funktionen“.
   */
  blocks?: boolean;
  /** Einklappbar (2026-11-23, Statistik im Schaufenster): mit `onToggle` wird die Überschrift ein Knopf mit Pfeil */
  open?: boolean;
  onToggle?: () => void;
  /** Eingeklappt: eine Zeile unter der Überschrift, z. B. die wichtigsten Zahlen */
  closedHint?: string;
  /** Live speichern (Maria Arkadieff, 2026-12-21): „✓ Gespeichert“ rechts neben der Überschrift, wie bei `TextField` */
  saveState?: SaveState;
}) {
  // Abschnittsüberschriften melden sich beim Schnellsprung im Kopf an (SectionIndex.tsx, 2026-11-18)
  const sectionRef = useSectionHeading(label, !!heading);
  if (onToggle) {
    return (
      <View style={styles.group}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: !!open }}
          accessibilityLabel={translate(label)}
          onPress={onToggle}
          style={({ pressed }) => [styles.groupToggle, pressed && { opacity: 0.6 }]}
        >
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} ref={heading ? sectionRef : undefined} style={[styles.groupLabel, large && styles.groupLabelLarge, heading && styles.groupHeading, styles.flex]}>
            {label}
          </Text>
          <View style={[styles.groupToggleIcon, heading && styles.groupToggleIconHeading]}>
            <CollapseArrow open={!!open} color={color.text.secondary} />
          </View>
        </Pressable>
        {open ? children : closedHint ? <Text style={styles.groupHint}>{closedHint}</Text> : null}
      </View>
    );
  }
  return (
    <View style={styles.group}>
      {/* Überschrift und „Gespeichert“ in einer Zeile (Maria Arkadieff, 2026-12-30: „jedes Item … flex oder grid“) */}
      <View style={[styles.groupLabelRow, large && styles.groupLabelLargeSpace, heading && styles.groupHeadingSpace]}>
        <Text
          ref={heading ? sectionRef : undefined}
          style={[styles.groupLabel, large && styles.groupLabelLarge, heading && styles.groupHeading, styles.groupLabelText]}
          accessibilityRole={large || heading ? 'header' : undefined}
        >
          {label}
        </Text>
        {saveState ? (
          <View pointerEvents="none">
            <SaveMark state={saveState} />
          </View>
        ) : null}
      </View>
      {blocks
        ? Children.toArray(children)
            .filter(Boolean)
            .map((block, i) => (
              <Fragment key={i}>
                {i > 0 ? <View style={styles.blockLine} /> : null}
                {block}
              </Fragment>
            ))
        : children}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  sectionLabel: { ...text.displaySm, color: color.text.primary, marginTop: space[16] },
  sectionLine: { borderTopWidth: 1, borderTopColor: color.line.section, paddingTop: space[24], marginTop: space[8] },
  sectionBlock: {},
  arrowDown: { transform: [{ rotate: '90deg' }] },
  arrowUp: { transform: [{ rotate: '-90deg' }] },
  groupToggle: { flexDirection: 'row', alignItems: 'center', gap: space[12] },
  groupHint: { ...text.caption, color: color.text.secondary },
  groupToggleIcon: {},
  groupToggleIconHeading: { marginTop: space[20] - space[4] },
  qaOpen: { paddingBottom: CHAT_GAP_CHANGE - CHAT_GAP_SAME },
  afterSame: { marginTop: CHAT_GAP_SAME },
  afterChange: { marginTop: CHAT_GAP_CHANGE },
  // Rahmen und Fläche außen, damit sie aufleuchten können; der Innenabstand gehört zur Tippfläche
  question: {
    alignSelf: 'flex-end',
    maxWidth: '85%',
    transformOrigin: 'right bottom',
    borderRadius: CHAT_RADIUS,
    borderBottomRightRadius: space[4],
    borderWidth: stroke.ultraThin,
    borderColor: color.line.hairline,
  },
  questionInner: { paddingVertical: space[8], paddingHorizontal: 14 },
  questionPressed: { opacity: 0.6 },
  questionText: { ...text.body, color: color.text.secondary },
  answer: {
    alignSelf: 'flex-start',
    maxWidth: '88%',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: CHAT_RADIUS,
    borderBottomLeftRadius: space[4],
    backgroundColor: color.bg.surface,
  },
  answerText: { ...text.body, color: color.text.primary },
  notice: {
    flexDirection: 'row',
    gap: space[8],
    padding: space[12],
    borderRadius: radius.md,
    backgroundColor: color.bg.surface,
  },
  // Ohne `flex: 1` (2026-12-03): Auf iOS (Fabric) fiel ein Text mit `flex` auf Breite null, die Hinweise der Krabbe
  // standen im iPhone-Build leer da, nur mit dem Kreuz. Wachsen und Schrumpfen setzt `noticeTextSky`, das immer dabei ist.
  noticeText: { ...text.caption, color: color.text.primary },
  // Gestellte Frage lila wie eine eigene Nachricht, die Antwort der App helles Himmelblau (Daria, 2026-11-09)
  questionOpen: { backgroundColor: color.accent.primary, borderColor: color.accent.primary },
  questionTextOpen: { ...text.bodyDarkOnColor, color: color.text.onAccent },
  answerSky: { backgroundColor: tone.skyBg, flexShrink: 1, transformOrigin: 'left bottom' },
  noticeSky: {
    alignSelf: 'flex-start',
    transformOrigin: 'left bottom',
    flexShrink: 1,
    maxWidth: '88%',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: CHAT_RADIUS,
    borderBottomLeftRadius: space[4],
    backgroundColor: tone.skyBg,
  },
  // Avatar unten bündig mit der Blase, die Blase schrumpft um seine Breite
  systemRow: { flexDirection: 'row', alignItems: 'flex-end', gap: space[8] },
  systemRowStacked: { flexDirection: 'column', alignItems: 'flex-start' },
  noticeStacked: { maxWidth: '100%' },
  systemAvatar: { flexShrink: 0 },
  systemAvatarSlot: { flexShrink: 0, alignItems: 'center' },
  // Kreuz ragt in den Innenabstand, damit die Blase nicht höher wird als der Text
  noticeIcon: { flexShrink: 0 },
  link: { textDecorationLine: 'underline' },
  noticeClose: { marginVertical: -10, marginRight: -10, marginLeft: -4 },
  noticeWithAction: { flexShrink: 1, gap: space[2] },
  // Mit Inhalt (Belohnung) nimmt die Blase die ganze Zeile, sonst hätte das Blatt darin keine Breite
  // Blase mit Inhalt darunter (Belohnung eines Rätsels) füllt die Zeile bis zur Kante der Spalte. Die 88 % gelten
  // nur für Blasen, die sich nach ihrem Text richten; sonst endet sie vor der Kante, an der Kopfzeile und Feld darüber
  // und darunter enden (Maria, 2026-12-28: „rechts nicht aligned“)
  noticeFull: { flexGrow: 1, maxWidth: '100%' },
  noticeWithContent: { flexShrink: 1, flexGrow: 1, gap: space[8] },
  noticeAction: { textDecorationLine: 'underline' },
  noticeLinkRow: { flexDirection: 'row', alignItems: 'center', gap: space[8] },
  noticeLinkText: { flexShrink: 1 },
  // Wie das Kreuz: ragt in den Innenabstand, damit die Zeile nicht höher wird als der Text
  noticeCopy: { marginVertical: -10, marginRight: -6 },
  noticeTextSky: { ...text.bodyDarkOnColor, color: tone.skyText, flexGrow: 0, flexShrink: 1, flexBasis: 'auto' },
  /** Hinweise im Feed: helle Schrift auf Grau, daher wieder der leichte Fließtext */
  noticeTextFeed: { fontFamily: text.body.fontFamily, color: tone.feedText },
  answerTextSky: { ...text.bodyDarkOnColor, color: tone.skyText },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: space[8], minHeight: 24 },
  iconBox: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  // Lange Links ohne Leerzeichen brechen um, statt das Icon aus der Spalte zu schieben (Daria, 2026-11-17)
  infoText: {
    ...text.body,
    color: color.text.primary,
    flex: 1,
    minWidth: 0,
    ...(Platform.OS === 'web' ? ({ overflowWrap: 'anywhere' } as object) : null),
  },
  infoPlaceholder: { color: color.text.secondary, fontStyle: 'italic' },
  flex: { flex: 1 },
  tag: {
    position: 'absolute',
    top: space[12],
    left: space[12],
    maxWidth: '80%',
    paddingVertical: space[4],
    paddingHorizontal: space[12],
    borderRadius: radius.full,
    backgroundColor: color.accent.signal,
  },
  tagText: { ...text.tag, color: color.bg.screen },
  speechBubble: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[12],
    paddingVertical: space[12],
    paddingLeft: space[16],
    paddingRight: space[12],
    borderRadius: radius.md,
    backgroundColor: color.bg.surface,
    borderWidth: stroke.thin,
    borderColor: color.line.raised,
  },
  speechTexts: { flex: 1, gap: space[4] },
  katerRow: { flexDirection: 'row', alignItems: 'flex-end', gap: space[8] },
  katerRowStacked: { flexDirection: 'column', alignItems: 'flex-start' },
  katerColumnStacked: { maxWidth: '100%', alignSelf: 'stretch' },
  // Mehrere Nachrichten: Spalte statt Blase nimmt die 88 %, dazwischen der kleine Abstand derselben Seite
  face: { width: KATER_AVATAR, height: KATER_AVATAR, borderRadius: KATER_AVATAR / 2 },
  // flexGrow: Die Spalte nimmt den Platz neben dem Kater bis 88 %, die Blasen darin bleiben so breit wie ihr Text
  // (alignItems). Die leeren Blasen am iPhone kamen aus KaterLaterIn (2026-12-30).
  katerColumn: { flexGrow: 1, flexShrink: 1, maxWidth: '88%', gap: CHAT_GAP_SAME, alignItems: 'flex-start' },
  katerBubbleInColumn: { maxWidth: '100%' },
  katerBubble: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
    maxWidth: '88%',
    paddingVertical: 10,
    paddingHorizontal: BUBBLE_PADDING_X,
    borderRadius: CHAT_RADIUS,
    borderBottomLeftRadius: space[4],
    backgroundColor: tone.katerBubble,
    ...(color.kater.bubbleLine ? { borderWidth: 1.5, borderColor: color.kater.bubbleLine } : null),
  },
  // Größer als der Fließtext, der Kater spricht laut (Daria, 2026-11-11)
  katerBubbleSolid: { backgroundColor: tone.katerBubbleSolid },
  katerBubbleDrawn: { backgroundColor: 'transparent', borderWidth: 0 },
  /** Klartext: Fläche und Rand zeichnet `HandFrame` */
  bubbleDrawn: { backgroundColor: 'transparent', borderWidth: 0 },
  saidLive: { backgroundColor: 'transparent', borderWidth: 0 },
  saidLiveText: { color: color.text.primary },
  katerBubbleGradient: { overflow: 'hidden' },
  katerText: { ...text.readingLarge, color: color.kater.bubbleText ?? color.text.primary, flexShrink: 1 },
  // Kreuz ragt in den Innenabstand, damit die Blase nicht höher wird als der Text
  katerClose: { marginVertical: -10, marginRight: -10, marginLeft: space[4] },
  speech: { flexDirection: 'row', alignItems: 'center', gap: space[16] },
  speechTail: {
    position: 'absolute',
    right: -7,
    top: '50%',
    marginTop: -8,
    width: 16,
    height: 16,
    borderRadius: 3,
    backgroundColor: color.bg.surface,
    transform: [{ rotate: '45deg' }],
  },
  speechTitle: { ...text.cardTitleCompact, color: color.kater.bubbleText ?? color.text.primary },
  speechText: { ...text.reading, color: color.text.primary },
  group: { gap: space[8] },
  // Linie zwischen Blöcken: 8 Abstand der Gruppe + 4 Polster der Zeile + 4 = 16 bis zur Schrift, auf beiden Seiten
  blockLine: { height: stroke.ultraThin, backgroundColor: color.line.hairline, marginVertical: space[4] },
  sections: { gap: SECTION_GAP },
  groupLabel: { ...text.caption, color: color.text.secondary },
  // Überschrift links, „Gespeichert“ rechts auf ihrer Mittellinie (vorher absolut oben rechts, bei `heading` über dem
  // Abstand der Überschrift). Die Abstände der Überschrift trägt die Zeile, damit beide auf derselben Linie stehen.
  groupLabelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[8] },
  groupLabelText: { flexShrink: 1, minWidth: 0, marginTop: 0, marginBottom: 0 },
  groupLabelLargeSpace: { marginBottom: space[4] },
  groupHeadingSpace: { marginTop: space[20], marginBottom: space[8] },
  groupLabelLarge: { ...text.label, marginBottom: space[4] },
  // 20 mehr Luft darüber: mit dem Abstand von 40 zwischen den Abschnitten 60, also 50 % mehr (Daria, 2026-11-10)
  // Kiez: Unbounded in Hauptschrift wie die Abschnitte in „Was Du so machst“ (Daria, 2026-11-28)
  // Immer in Textfarbe, auch in Light und Mono (Audit A2, 2026-11-29): Die Überschrift war in Grau das schwächste
  // Element ihres Abschnitts, die Zeilen darunter standen in Schwarz. Nebenschrift bleibt für Nebensachen.
  // Unten 8: Überschrift zur ersten Zeile 8 + 8 + 4 = 20, etwas mehr als zwischen den Zeilen (16, Daria, 2026-12-02)
  groupHeading: { ...text.settingsHeading, color: color.text.primary, marginTop: space[20], marginBottom: space[8] },
}));
