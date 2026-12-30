import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Pressable, StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { MAX_FONT_SCALE, Text } from './T';

import { themed, color, radius, size, space, stroke, text, shapes } from '@kiezcoins/ui/theme/tokens';
import { useTexts } from '@kiezcoins/sprache/texts';
import { Glass, glassControls } from './Glass';
import { handShapePath } from './handShape';
import { GearsLoader, SMALL_GEARS } from './GearsLoader';
import { Icon } from './icons/Icon';
import { useSubmitTarget } from './Nudge';
import { useAccentColor } from '@kiezcoins/ui/theme/signal';
import { useDesktop } from '@kiezcoins/ui/theme/layout';
import type { IconName } from './icons/svgs';

// Figma „Button“ (Primary, Secondary). Die übrigen Varianten sind Überschreibungen in Screens:
// `signal` („Aufgabe zurückschicken“, „Muss ich noch machen“), `signalOutline` („Rückgängig machen“),
// `danger` („Missbrauch melden“).
export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'signal' | 'signalOutline' | 'danger';

type ButtonProps = {
  label: string;
  /**
   * Höchstens so stark wächst die Beschriftung mit der Systemschrift (`maxFontSizeMultiplier`). Ohne Angabe
   * `MAX_FONT_SCALE`: Bei größter Schrift brach „Neue Sperrzeit“ sonst in zwei riesige Zeilen und der Knopf deckte die
   * halbe Seite (Digital Detox im Simulator, 2026-12-30). `0` hebt die Grenze auf.
   */
  maxScale?: number;
  onPress?: () => void;
  /** Sobald der Finger aufliegt, vor dem Loslassen: z. B. eine Animation früher starten (Herzen im Willkommen) */
  onPressIn?: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  /**
   * Tippen auf den deaktivierten Button: zeigt, was fehlt (zum Feld scrollen und Hinweis, siehe Nudge.tsx)
   * oder erklärt per Meldung, warum es gerade nicht geht. Ohne diese Funktion passiert nichts.
   */
  whyDisabled?: () => void;
  /** Läuft gerade: kleine Zahnräder vor der Beschriftung, Tippen ohne Wirkung */
  busy?: boolean;
  /**
   * Icon hinter der Beschriftung, in ihrer Farbe: „Icon immer nach dem Label“ (Daria, 01.12.2026). Ausnahme: das
   * gespiegelte Icon (`iconFlip`, Hand zurück bei „Zurück zum Feed“) zeigt nach hinten und steht davor.
   */
  icon?: IconName;
  /** Icon waagerecht spiegeln (Hand nach links für „Zurück zum Feed“) */
  iconFlip?: boolean;
  /** Für Screenreader: Der Knopf klappt etwas auf oder zu und es ist gerade offen (true) oder zu (false) */
  expanded?: boolean;
  /**
   * Icon hinter der Beschriftung (2026-11-23): zeigt, dass der Knopf weiterführt. `chevron-right` bleibt in der App,
   * `external` öffnet den Browser.
   */
  iconEnd?: IconName;
  style?: StyleProp<ViewStyle>;
  /** Fokus beim Erscheinen auf diesen Button (Tastatur und Screenreader), z. B. „Weiter“ in der Tour */
  autoFocus?: boolean;
  /**
   * Der Knopf drückt sich gleich von selbst (Daria, 2026-11-30, „Nur abhaken“): Seine Form läuft von 0 bis 1 von links
   * blass voll, wie ein Strich im Wochenbalken. Nur für Konturknöpfe.
   */
  progress?: Animated.Value;
  /**
   * Knöpfe untereinander mit gleich breitem Inhalt (Maria Arkadieff, 2026-12-21, „alle Divs mit Icon und Text gleich
   * breit“): Beschriftung links, Icon rechts in einem festen Platz, sodass die Icons eine Spalte bilden. Die Breite kommt
   * bewusst vom Container (der ganze Knopf ohne Polsterung), nicht von der Beschriftung: So stimmt sie bei jeder
   * Schrift und Sprache ohne Messen. Passt die Beschriftung nicht in eine Zeile, bricht sie um wie in jedem Knopf, statt
   * mit „…“ gekürzt zu werden: Bei großer Systemschrift war sie sonst genau für die unlesbar, die sie gewählt haben
   * (2026-12-24).
   */
  aligned?: boolean;
};

export function Button({ label: original, onPress: press, onPressIn, variant = 'primary', disabled: off, whyDisabled, busy, icon, iconFlip, expanded, iconEnd, style, autoFocus, progress, aligned, maxScale = MAX_FONT_SCALE }: ButtonProps) {
  // Icon immer nach dem Label (Daria, 01.12.2026); nur das gespiegelte („Zurück“) zeigt nach hinten und steht davor
  const iconAfter = !!icon && !iconFlip;
  // Mit Erklärung bleibt der Button tippbar, sieht aber deaktiviert aus
  const explains = !!off && !!whyDisabled;
  const disabled = (off && !explains) || !!busy;
  const onPress = explains ? whyDisabled : press;
  // Unter „Privat“ / „Me & Myself“ gelb statt lila (Daria, 2026-11-12)
  const accent = useAccentColor();
  const { desktop } = useDesktop();
  const v = recolor(variants[variant], accent);
  // Größe für die handgezeichnete Form, siehe HandShape
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  const onLayout = (e: LayoutChangeEvent) => {
    const { width: w, height: h } = e.nativeEvent.layout;
    setBox((b) => (b && b.w === w && b.h === h ? b : { w, h }));
  };
  // Beschriftung aus dem CMS (Tabelle app_texts), sonst wie im Code
  const label = useTexts()(original);
  // Ziel nach dem letzten Formularfeld (Nudge.tsx). Ghost-Buttons sind Nebenwege und zählen nicht.
  const ref = useRef<View>(null);
  useSubmitTarget(ref, variant !== 'ghost');
  useEffect(() => {
    if (!autoFocus) return;
    const id = setTimeout(() => (ref.current as unknown as { focus?: () => void } | null)?.focus?.(), 50);
    return () => clearTimeout(id);
  }, [autoFocus]);
  // Versuch: Buttons aus Liquid Glass (iOS 26). Gefüllte Varianten bekommen ihre Farbe als Tönung.

  if (glassControls && variant !== 'ghost') {
    const g = recolor(glassVariants[variant], accent);
    return (
      <Glass
        variant="regular"
        tint={g.tint}
        interactive={!disabled}
        style={[styles.glass, off && styles.disabled, style]}
      >
        <Pressable
          ref={ref}
          accessibilityRole="button"
          accessibilityState={{ disabled: off }}
          disabled={disabled}
          onPress={onPress}
          onPressIn={onPressIn}
          style={styles.glassInner}
        >
          <View style={styles.row}>
            <Text maxFontSizeMultiplier={maxScale} style={[g.tint ? text.buttonDarkOnLight : text.buttonLightOnDark, styles.label, { color: g.label }]}>{label}</Text>
            {iconEnd ? <Icon name={iconEnd} size={20} color={g.label} /> : null}
          </View>
        </Pressable>
      </Glass>
    );
  }
  return (
    <Pressable
      ref={ref}
      accessibilityRole="button"
      accessibilityState={{ disabled: off, busy, expanded }}
      disabled={disabled}
      onPress={onPress}
      onPressIn={onPressIn}
      onLayout={onLayout}
      style={({ pressed }) => [styles.base, desktop && (variant === 'ghost' ? styles.deskGhost : styles.desk), pressed && styles.pressed, off && !busy && styles.disabled, style]}
    >
      {box && (v.fill || v.line) ? <HandShape w={box.w} h={box.h} fill={v.fill} line={v.line} /> : null}
      {box && progress && !v.fill ? <ShapeFill w={box.w} h={box.h} color={v.label} progress={progress} /> : null}
      <View style={[styles.row, aligned && styles.rowAligned]}>
        {busy ? (
          <IconSlot size={22}><GearsLoader size={22} tint={v.label} only={SMALL_GEARS} /></IconSlot>
        ) : icon && !iconAfter ? (
          <IconSlot size={22}><Icon name={icon} size={22} color={v.label} flip={iconFlip} /></IconSlot>
        ) : null}
        <Text
          maxFontSizeMultiplier={maxScale}
          style={[v.filled ? text.buttonDarkOnLight : text.buttonLightOnDark, styles.label, aligned && styles.labelAligned, { color: v.label }]}
        >
          {label}
        </Text>
        {iconAfter && !busy ? <IconSlot size={22} width={aligned ? ALIGNED_ICON : undefined}><Icon name={icon} size={22} color={v.label} /></IconSlot> : null}
        {iconEnd ? <IconSlot size={20}><Icon name={iconEnd} size={20} color={v.label} /></IconSlot> : null}
      </View>
    </Pressable>
  );
}

/**
 * Knöpfe sind immer 52 hoch, mit und ohne Icon (Daria, 01.12.2026, „unklar wieso unterschiedliche Breite“, Höhe
 * gleich mit angeglichen): Das Icon zählt nicht zur Höhe der Zeile, es steht mittig über ihr und darf in die
 * Polsterung ragen. Seine Breite bleibt Teil der Zeile.
 */
/** Breite einer Spalte aus Knöpfen am Desktop (Knopfregel, Daria, 2026-12-01). Auch der Fan nimmt sie (Fan.tsx). */
export const COLUMN_WIDTH = 320;
/** Mindestbreite eines Knopfs in einer Reihe am Desktop (Knopfregel, Daria, 2026-12-02). ActionBar rechnet damit, ob eine Reihe passt. */
export const ROW_MIN_WIDTH = 200;

/** Platz für das Icon in einer Knopfspalte mit gleich breitem Inhalt. Breitere Icons (Kamera, 36) ragen mittig in den Abstand. */
const ALIGNED_ICON = 28;

/**
 * Das Icon zählt nicht zur Höhe der Zeile: Negative Ränder in halber Icongröße nehmen ihm die Höhe, die Zeile zentriert
 * es trotzdem auf ihrer Mitte. Vorher stand es in einem Rahmen mit Höhe 0 und `justifyContent: 'center'`; auf iOS
 * (Yoga) zentriert das einen höheren Inhalt nicht, das Icon hing unter der Zeile (iPhone, 03.12.2026, „Einladen •••“).
 */
function IconSlot({ size, width, children }: { size: number; width?: number; children: ReactNode }) {
  return <View style={[styles.iconKeep, { marginVertical: -size / 2 }, width !== undefined && { width, alignItems: 'center' }]}>{children}</View>;
}

/**
 * Kiez-Look: handgezeichnete Form statt Pille (Daria, 2026-11-11). Gefüllte Varianten als Fläche,
 * die übrigen als Kontur derselben Form. Ghost bleibt reiner Text.
 */
const variants: Record<ButtonVariant, { fill?: string; line?: string; label: string; filled?: boolean }> = themed(() => ({
  // Light-Modus: Fläche mit Rand in Tinte (`accent.primaryLine`, Daria, 2026-11-25); im Kiez-Look ohne Rand
  primary: { fill: color.accent.primary, line: color.accent.primaryLine, label: color.text.onAccent, filled: true },
  // Secondary und Ghost in Lila (Daria, 2026-11-11)
  // Ruhiger Look (2026-11-25): Rand und Schrift in Tinte über `accent.outline`, im Kiez-Look derselbe Wert wie der Akzent
  secondary: { line: color.accent.outline, label: color.accent.outline },
  // Upgrade „Nachtschicht“: Text ohne Rahmen, für die zweite Wahl unter einem Primary
  ghost: { label: color.accent.outline },
  signal: { fill: color.accent.signal, label: color.bg.screen, filled: true },
  signalOutline: { line: color.accent.signal, label: color.accent.signal },
  danger: { line: color.accent.error, label: color.accent.error },
}));

/** Ersetzt Lila durch die Akzentfarbe an dieser Stelle */
function recolor<T extends Record<string, string | boolean | undefined>>(v: T, accent: string): T {
  if (accent === color.accent.primary) return v;
  const out: Record<string, unknown> = {};
  for (const [k, x] of Object.entries(v)) out[k] = x === color.accent.primary ? accent : x;
  return out as T;
}

/** Konturbreite der Form: etwas kräftiger als die alte Haarlinie, damit die Zeichnung erkennbar bleibt */
const SHAPE_LINE = 1.5;

/** Die Form liegt hinter der Beschriftung und füllt den Button ganz aus. Auch für Senden in der Chat-Eingabe. */
export function HandShape({ w, h, fill: ownFill, line: ownLine }: { w: number; h: number; fill?: string; line?: string }) {
  // Bei Nacht steht die Kontur als Fläche (`shapes`, Daria, 2026-11-30)
  const fill = !shapes.outlined && ownLine && !ownFill ? shapes.fill : ownFill;
  const line = shapes.outlined ? ownLine : undefined;
  // Fläche mit Rand (Primary im Light-Modus) rückt wie die Kontur um die halbe Linie ein
  const width = fill && line ? stroke.primary : SHAPE_LINE;
  const d = handShapePath(w, h, line ? width / 2 : 0);
  return (
    // `key` nach der Größe: Auf iOS zeichnete das Svg nach einer Größenänderung nicht neu, dem Knopf auf dem
    // Willkommensbildschirm fehlte die Fläche (Simulator, 03.12.2026). Mit neuer Größe entsteht ein neues Svg.
    <Svg key={`${w}x${h}`} width={w} height={h} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Path d={d} fill={fill ?? 'none'} stroke={line} strokeWidth={line ? width : 0} />
    </Svg>
  );
}

/**
 * Blasse Füllung in der Form des Knopfs, von links bis `progress` (0 bis 1). Die Form bleibt ganz, nur ihr Ausschnitt
 * wächst, so folgt die Füllung der gezeichneten Kante.
 */
function ShapeFill({ w, h, color: ink, progress }: { w: number; h: number; color: string; progress: Animated.Value }) {
  const d = handShapePath(w, h, SHAPE_LINE / 2);
  const width = progress.interpolate({ inputRange: [0, 1], outputRange: [0, w], extrapolate: 'clamp' });
  return (
    <Animated.View pointerEvents="none" style={[styles.shapeFill, { width, height: h }]}>
      <Svg width={w} height={h}>
        <Path d={d} fill={ink} opacity={0.16} />
      </Svg>
    </Animated.View>
  );
}

/** Glas-Buttons: Tönung statt Fläche, kein Rahmen. Die Kante zeichnet das Glas selbst. */
const glassVariants: Record<Exclude<ButtonVariant, 'ghost'>, { tint?: string; label: string }> = themed(() => ({
  primary: { tint: color.accent.primary, label: color.text.onAccent },
  secondary: { label: color.text.primary },
  signal: { tint: color.accent.signal, label: color.bg.screen },
  signalOutline: { label: color.accent.signal },
  danger: { label: color.accent.error },
}));

const styles = themed(() => StyleSheet.create({
  glass: { minHeight: size.control, borderRadius: radius.full },
  glassInner: {
    flex: 1,
    minHeight: size.control,
    paddingHorizontal: space[24],
    paddingVertical: space[12],
    alignItems: 'center',
    justifyContent: 'center',
  },
  base: {
    minHeight: size.control,
    paddingHorizontal: space[24],
    paddingVertical: space[12],
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[8] },
  // Sonst schrumpft das Icon in der Zeile ohne Höhe auf null
  iconKeep: { flexShrink: 0 },
  shapeFill: { position: 'absolute', left: 0, top: 0, overflow: 'hidden' },
  /**
   * Beschriftung steht mittig, waagerecht und senkrecht, auch wenn sie zweizeilig umbricht
   * (Daria, 2026-11-29: „gern zentriert“). `flexShrink` lässt sie innerhalb der Form umbrechen statt herauszuragen.
   */
  label: { textAlign: 'center', flexShrink: 1 },
  // In der gemeinsamen Breite steht die Beschriftung links und füllt den Platz bis zum Icon
  labelAligned: { textAlign: 'left', flexGrow: 1 },
  rowAligned: { alignSelf: 'stretch' },
  /**
   * Am Desktop haben Knöpfe eine feste Breite statt der ganzen Spalte (Designprinzipien 2026-11-29, Abweichung 8 und 9):
   * In einer Spalte stehen sie 320 breit an der linken Linie, in einer Reihe nach ihrer Beschriftung, mindestens 200.
   * Die gezeichnete Form verzerrt so nicht mehr. `style` der Seite geht vor.
   */
  desk: { minWidth: ROW_MIN_WIDTH, maxWidth: COLUMN_WIDTH },
  /**
   * Ghost ist reiner Text ohne Form. Am Desktop so breit wie die Beschriftung, wie ein Textlink: In einer festen
   * Mindestbreite stand das Wort mittig in einer unsichtbaren Fläche und schwebte neben der linken Linie
   * (Daria, 01.12.2026, „Zur KiezCoins App“ und „Abmelden“). Die halbe Polsterung gibt in einer Reihe zusammen mit
   * der Lücke den Abstand einer Form; in einer Spalte rückt die Seite den Knopf um sie nach links (`ghostLine`).
   */
  deskGhost: { maxWidth: COLUMN_WIDTH, paddingHorizontal: space[12] },
  pressed: { opacity: 0.8 },
  disabled: { opacity: 0.5 },
}));
