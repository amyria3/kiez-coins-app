import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Animated, Easing, I18nManager, Platform, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Defs, G, Mask, Path, Rect } from 'react-native-svg';

import { MAX_FONT_SCALE, Text, withKarlaSpacing } from './T';
import { fitShape, SWITCH_KNOB, SWITCH_TRACK } from './handSwitch';
import { isRtl, t } from '@kiezcoins/sprache/texts';
import { fitSpacing, fullWidth, labelCap, restLayouts, trackWidths, tracksOf, type SegmentMetrics, type SegmentSpace } from '../lib/segmentTracks';
import { DESKTOP_SWITCH_WIDTH, useDesktop } from '@kiezcoins/ui/theme/layout';
import { useAccentColor, usePrivateSignal } from '@kiezcoins/ui/theme/signal';
import { themed, color, motion, radius, space, stroke, text, shapes } from '@kiezcoins/ui/theme/tokens';

/**
 * Der eine Umschalter der App (2026-11-30, Daria: „zentral klären, nicht random an dieser einen Stelle“).
 * Feed, Standard unter „Funktionen“, Erstellen und Bearbeiten (`TypeSwitch`), Meine Posts, Kontakte, Deine Bilanz
 * und die Tour nutzen ihn. Form: Spur und geneigter Knopf aus Darias Icon „Switch“. Verhalten: Der Knopf gleitet
 * in der Bewegung „Schranke“, beim Tippen kurz lila.
 *
 * Trennregel (`lib/segmentTracks.ts`): Eine neue Spur beginnt nur, wo der Bereich wechselt, also zwischen
 * „Me & Myself“ und den geteilten Modi. Über den Spalt springt der Knopf unter dem Papier hindurch. Jede Spur
 * folgt denselben Maßen, auch eine mit nur einem Eintrag.
 */

/**
 * Eintrag vor den Reitern mit eigener Wahl und eigener Aktion, z. B. „Me & Myself“ im Feed: Er ist nicht
 * `selectedKey`, sondern sagt selbst, ob er gewählt ist. Er liegt im Bereich `me` und bekommt deshalb eine eigene Spur.
 */
export type SegmentLead = {
  label: string;
  active: boolean;
  onPress: () => void;
  /** Der Eintrag ist „Privat“: gewählt gelb statt hell (Daria, 2026-11-12) */
  private?: boolean;
};

export type SegmentTab<K extends string> = {
  key: K;
  label: string;
  planned?: boolean;
  /** Bereich; ohne Angabe ist `private` in `me`, alles andere `shared` */
  space?: SegmentSpace;
  /** Eigene Spur im selben Bereich (`tracksOf`) */
  track?: string;
};

export type SegmentsProps<K extends string> = {
  tabs: SegmentTab<K>[];
  selectedKey: K;
  onChange: (key: K) => void;
  /**
   * Lage beim Wischen zwischen den Seiten, 0 = erster Eintrag, 1 = zweiter usw. (ein `lead` zählt mit).
   * Damit folgt der Knopf dem Finger. Ohne: Der Knopf gleitet nach dem Tippen zum Reiter.
   */
  progress?: Animated.Value | Animated.AnimatedInterpolation<number>;
  /** Auswahl in der Akzentfarbe des Bereichs statt papierweiß: zeigt, was eingestellt ist (Daria, 2026-11-15) */
  accent?: boolean;
  lead?: SegmentLead;
  /** Meldet, wie breit der Umschalter ohne Kürzen ist (`fullWidth`), sobald alle Beschriftungen gemessen sind */
  onFullWidth?: (width: number) => void;
  /**
   * Spuren teilen die Zeile nach ihrer vollen Breite statt nach der Zahl der Reiter (`trackWidths`). Für Spuren mit sehr
   * ungleich langen Wörtern, etwa „1 · 3 · 7“ neben „Stapel · Habits · Stats“ im Kalender. Ohne bleibt es wie bisher.
   */
  fitTracks?: boolean;
  /**
   * Meldet mit `fitTracks`, wie breit die Zeile mindestens sein muss, wenn alles Kürzbare gekürzt ist. Ist der Platz
   * schmaler, kann die App die Spuren auf zwei Umschalter in zwei Zeilen verteilen (Kalender, 2026-12-30).
   */
  onMinWidth?: (width: number) => void;
  /** Meldet die volle Breite jeder Spur einzeln, ohne Kürzen, in der Reihenfolge der Spuren */
  onTrackWidths?: (widths: number[]) => void;
  /** Steht `selectedKey` nicht in diesem Umschalter, ist nichts gewählt und kein Knopf zu sehen (zweite Zeile) */
  allowNone?: boolean;
  /**
   * Wie weit die Beschriftung höchstens mit der Systemschrift wächst; ohne Angabe `MAX_FONT_SCALE`. Der Kalender gibt
   * hier weniger, damit die offene Switch bei großer Schrift in eine Zeile passt (`labelScaleToFit`), statt ihre Reiter
   * auf einen Buchstaben zu kürzen.
   */
  maxScale?: number;
};

/**
 * Seitliche Polsterung je Reiter (8), Zuschlag für den gewählten Reiter (8), Rand der Spur. Beides bleibt immer gleich,
 * auch wenn es eng wird (Daria, 2026-12-12: „der Text muss nicht automatisch kleiner werden, die Abstände müssen nicht
 * kleiner werden … nur der ausgewählte Button der Switch muss vollständig angezeigt werden“). Fehlt Platz, kürzt
 * `labelCap` die nicht gewählten Reiter; der gewählte steht immer ganz da. Deshalb ist „eng“ hier dasselbe wie normal,
 * und `fitSpacing` gibt nichts ab.
 */
const METRICS: SegmentMetrics = { pad: space[8], tightPad: space[8], extra: space[8], tightExtra: space[8], barPad: space[4] };
/** Spalt zwischen zwei Spuren, durch den der Knopf unter dem Papier springt */
const TRACK_GAP = space[8];
const BAR_PAD = METRICS.barPad;
/** Reiter mindestens so breit wie hoch (`segment.minHeight` 40): Beschriftung plus Polsterung und Zuschlag beidseits */
const SEGMENT_MIN = 40;
const SOLO_LABEL_MIN = SEGMENT_MIN - 2 * (METRICS.pad + METRICS.extra);
/** Lila bleibt kurz stehen, während der Knopf noch gleitet, dann geht er zurück zu Papier */
const GLOW_HOLD = 250;
const GLOW_FADE = 550;
/** Weicher Übergang, wenn der Bereich die Farbe des Knopfs ändert */
const FILL_FADE = 260;
const LEAD_KEY = '__lead';

/**
 * Volle Breite eines Umschalters mit einem einzigen Reiter, aus der Breite seiner Beschriftung, so wie `Segments` sie
 * rechnet (aufgerundet, 1 pt Luft, nie schmaler als hoch). Für die eingeklappte Switch im Kalender: „1“ ist ein Kreis
 * von 48 pt, „1 Tag“ ist so viel breiter, wie diese Rechnung ergibt.
 */
export function soloSegmentWidth(label: number): number {
  return fullWidth([[Math.max(Math.ceil(label) + 1, SOLO_LABEL_MIN)]], TRACK_GAP, METRICS);
}

/**
 * Was an einer Reihe von Umschaltern nicht von der Beschriftung abhängt: Rand jeder Spur, Polsterung jedes Reiters,
 * Zuschlag je Spur, Spalten dazwischen. `counts` ist die Zahl der Reiter je Spur.
 */
export function segmentFrame(counts: number[]): number {
  const entries = counts.reduce((a, c) => a + c, 0);
  return counts.length * (2 * METRICS.barPad + 2 * METRICS.extra) + entries * 2 * METRICS.pad + TRACK_GAP * Math.max(0, counts.length - 1);
}

type Box = { x: number; width: number; height: number };
const sameBox = (a: Box | undefined, b: Box) => !!a && a.x === b.x && a.width === b.width && a.height === b.height;
type Entry = { key: string; label: string; planned?: boolean; space?: SegmentSpace; track?: string; lead?: boolean };
type Pos = Animated.Value | Animated.AnimatedInterpolation<number>;

export function Segments<K extends string>({ tabs, selectedKey, onChange, progress, accent = false, lead, onFullWidth, fitTracks = false, onMinWidth, onTrackWidths, allowNone = false, maxScale = MAX_FONT_SCALE }: SegmentsProps<K>) {
  const signal = usePrivateSignal();
  const spaceAccent = useAccentColor();
  const maskId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  // Am Desktop nicht über die ganze Spalte: Die Pillen verzerren sonst und stehen weit von ihrer Beschriftung
  const { desktop } = useDesktop();

  // Alle Einträge in Lesereihenfolge; ein `lead` steht vorn im Bereich `me`
  const entries: Entry[] = useMemo(
    () => [...(lead ? [{ key: LEAD_KEY, label: lead.label, space: 'me' as const, lead: true }] : []), ...tabs.map((tab) => ({ ...tab, label: t(tab.label) }))],
    [lead, tabs],
  );
  const tracks = useMemo(() => tracksOf(entries), [entries]);
  const trackOf = useMemo(() => {
    const of: number[] = [];
    tracks.forEach((members, n) => members.forEach((i) => (of[i] = n)));
    return of;
  }, [tracks]);
  const found = entries.findIndex((e) => !e.lead && e.key === selectedKey);
  const none = !!allowNone && !lead?.active && found < 0;
  const selectedIndex = lead?.active ? 0 : none ? -1 : Math.max(0, found);
  const isSelected = (i: number) => i === selectedIndex;

  // Eine Lage `pos` (Index, auch Zwischenwerte) steuert Polsterung, Knopf und Schriftfarbe gemeinsam.
  // Der Knopf gleitet in der Bewegung „Schranke“ zum gewählten Eintrag.
  const own = useRef(new Animated.Value(selectedIndex)).current;
  const pos = progress ?? own;
  const placed = useRef(false);
  const shownFrom = useRef(selectedIndex);
  useEffect(() => {
    if (progress) return;
    // Aus „nichts gewählt“ springt der Knopf an seinen Platz, statt von außerhalb hereinzugleiten
    if (!placed.current || selectedIndex < 0 || shownFrom.current < 0) {
      shownFrom.current = selectedIndex;
      own.setValue(selectedIndex);
      placed.current = true;
      return;
    }
    shownFrom.current = selectedIndex;
    Animated.timing(own, {
      toValue: selectedIndex,
      duration: motion.tabSwitch.duration,
      easing: Easing.bezier(...motion.barrier.bezier),
      useNativeDriver: false,
    }).start();
  }, [selectedIndex, own, progress]);

  /**
   * Berührung (Daria, 2026-11-13): Der gewählte Knopf ist papierweiß. Beim Tippen wird er sofort lila und geht nach
   * dem Loslassen in gut einer halben Sekunde sichtbar zurück zu Papier. Gilt für jeden Eintrag gleich.
   */
  const glow = useRef(new Animated.Value(0)).current;
  const pressIn = () => {
    glow.stopAnimation();
    glow.setValue(1);
  };
  const pressOut = () => {
    Animated.timing(glow, { toValue: 0, duration: GLOW_FADE, delay: GLOW_HOLD, easing: Easing.out(Easing.quad), useNativeDriver: false }).start();
  };

  const [rowWidth, setRowWidth] = useState(0);
  const [boxes, setBoxes] = useState<Record<number, Box>>({});
  const [content, setContent] = useState<Record<string, number>>({});
  // Aufgerundet und 1 px Luft: Gemessen wird in Pixelbruchteilen, und schon ein Bruchteil zu wenig macht aus „Habits“
  // „Habi…“ (Kalender auf Englisch, 2026-12-29). Alle Rechnungen nehmen dieselbe Breite.
  // Allein auf einer Spur nie schmaler als hoch: Die Spur ist dann ein Kreis um den runden Knopf. Am iPhone meldet
  // „1“ nur gut 5 pt, Spur und Knopf wurden schmaler als hoch, und der Kreis war links abgeschnitten (Maria,
  // 2026-12-29, eingeklappte Switch im Kalender).
  const widths = entries.map((e, i) =>
    content[e.key] === undefined
      ? undefined
      : Math.max(Math.ceil(content[e.key]) + 1, tracks[trackOf[i]].length === 1 ? SOLO_LABEL_MIN : 0),
  );
  const allMeasured = widths.every((w) => w !== undefined);
  const single = entries.length < 2;

  // Raumregel: Polsterung und Zuschlag für die ganze Zeile, alle Spuren geben gleich ab (2026-12-02)
  const spacing =
    allMeasured && rowWidth > 0
      ? fitSpacing(tracks.map((members) => members.map((i) => widths[i]!)), rowWidth, TRACK_GAP, METRICS)
      : { pad: METRICS.pad, extra: METRICS.extra };
  const extra = spacing.extra;
  const fitWidths =
    fitTracks && allMeasured && rowWidth > 0
      ? trackWidths(
          tracks.map((members) => members.map((i) => widths[i]!)),
          rowWidth,
          TRACK_GAP,
          spacing,
          METRICS,
          selectedIndex >= 0 ? trackOf[selectedIndex] : undefined,
        )
      : undefined;
  // Mit `fitTracks` stehen Lage und Breite jeder Spur fest: Die Zeile reiht sie von links mit `TRACK_GAP`. Gemessen wird nur
  // die Höhe. Im Browser meldet `onLayout` nur Größenänderungen: Rückte „Feed“ nach links, ohne breiter zu werden, blieb
  // seine alte Lage stehen, und die Spur lag rechts neben der Schrift (Bild von Maria, Mac, 2026-12-30).
  const rtl = rtlLayout();
  const fitX = fitWidths?.map((_, n) => fitWidths.slice(0, n).reduce((a, w) => a + w + TRACK_GAP, 0));
  const trackBoxes = tracks.map((_, n) => {
    const b = boxes[n];
    if (!b || !fitWidths || !fitX) return b;
    // Von rechts nach links beginnt die Reihe am rechten Rand, Lagen zählen trotzdem von links
    return { ...b, x: rtl ? rowWidth - fitX[n] - fitWidths[n] : fitX[n], width: fitWidths[n] };
  });
  const ready = allMeasured && rowWidth > 0 && trackBoxes.every(Boolean);
  const metrics: SegmentMetrics = { ...METRICS, extra };
  const full = allMeasured ? fullWidth(tracks.map((members) => members.map((i) => widths[i]!)), TRACK_GAP, METRICS) : 0;
  useEffect(() => {
    if (full) onFullWidth?.(full);
  }, [full, onFullWidth]);
  // Kürzer geht es nicht: alles Kürzbare gekürzt (`trackWidths` bei Breite null), Abstände wie immer
  const least =
    fitTracks && allMeasured
      ? trackWidths(
          tracks.map((members) => members.map((i) => widths[i]!)),
          0,
          TRACK_GAP,
          { pad: METRICS.pad, extra: METRICS.extra },
          METRICS,
        ).reduce((a, b) => a + b, TRACK_GAP * Math.max(0, tracks.length - 1))
      : 0;
  useEffect(() => {
    if (least) onMinWidth?.(Math.ceil(least));
  }, [least, onMinWidth]);
  const eachFull = allMeasured ? tracks.map((members) => Math.ceil(fullWidth([members.map((i) => widths[i]!)], TRACK_GAP, METRICS))).join(',') : '';
  useEffect(() => {
    if (eachFull) onTrackWidths?.(eachFull.split(',').map(Number));
  }, [eachFull, onTrackWidths]);

  // Je Spur: Lagen der Reiter und Höchstbreite der Beschriftungen
  const layout = tracks.map((members, n) => {
    const box = trackBoxes[n];
    const measured = box && allMeasured ? members.map((i) => widths[i]!) : undefined;
    const solo = members.length === 1;
    const pad = spacing.pad;
    const rest = measured ? restLayouts(measured, box!.width, pad, metrics) : undefined;
    // Liegt die Wahl `g` auf einer anderen Spur, ist hier nichts gewählt, und kein Reiter braucht den Zuschlag
    const capAt = (g: number) => {
      if (!measured || solo) return Infinity;
      const k = members.indexOf(g);
      return labelCap(measured, k >= 0 ? k : null, box!.width, pad, metrics);
    };
    return { members, measured, solo, pad, rest, capAt };
  });

  /**
   * Breite jedes Reiters folgt der Lage des Knopfs (Daria, 2026-11-13): Die gekürzte Beschriftung wird im selben
   * Tempo länger, in dem der Knopf kommt.
   */
  const maxWidthOf = (i: number) => {
    const L = layout[trackOf[i]];
    if (!L.measured || L.solo || single) return undefined;
    const k = L.members.indexOf(i);
    const states = entries.map((_, g) => g);
    const labels = states.map((g) => (g === i ? L.measured![k] : Math.min(L.measured![k], L.capAt(g))));
    // Nie gekürzt: keine Höchstbreite, damit freier Platz wie bisher verteilt wird
    if (labels.every((w) => w >= L.measured![k] - 0.5)) return undefined;
    return pos.interpolate({
      inputRange: states,
      outputRange: states.map((g, n) => labels[n] + 2 * L.pad + (g === i ? 2 * extra : 0)),
      extrapolate: 'clamp',
    });
  };
  // Wie stark ein Eintrag gerade gewählt ist: 1 unter dem Knopf, 0 daneben
  const weight = (i: number) => (single ? 1 : pos.interpolate({ inputRange: [i - 1, i, i + 1], outputRange: [0, 1, 0], extrapolate: 'clamp' }));

  // Lagen des Knopfs in der ganzen Zeile, in Lesereihenfolge. Rechts nach links (Hebräisch, Arabisch) liegt der
  // Anfang einer Spur rechts; Spuren und Knopf werden aber von links gezeichnet (Daria, 2026-11-11).
  const knobRest = ready && !none
    ? entries.map((_, i) => {
        const L = layout[trackOf[i]];
        const box = trackBoxes[trackOf[i]]!;
        const l = L.rest![L.members.indexOf(i)];
        return { x: box.x + (rtl ? box.width - l.x - l.width : l.x), width: l.width };
      })
    : undefined;

  // „Privat“ gewählt: Knopf gelb, in jedem Umschalter, auch beim Erstellen (Daria, 2026-11-12)
  const privateOn = (lead?.active ? !!lead.private : selectedKey === 'private') || (signal && accent);
  // Schrift auf Akzentflächen in `text.onAccent`, auf dem papierweißen Knopf in der Farbe des Grunds (2026-11-25)
  const on = accent || privateOn ? color.text.onAccent : color.bg.screen;
  /**
   * Knopf im Ruhezustand: papierweiß nur im Umschalter des Feeds (Daria, 2026-11-12), dasselbe Weiß wie die Rahmen der
   * Posts (`color.segmentSelected`, 2026-11-29). Sonst (`accent`) in der Akzentfarbe des Bereichs (Daria, 2026-11-15).
   */
  const fill = privateOn ? color.accent.private : accent ? spaceAccent : color.segmentSelected;
  // Klartext: Spur mit Linie liegt im Weiß des Grunds, die dunklere Fläche gilt nur für randlose Flächen (2026-11-29)
  const trackFill = shapes.inkOutline ? color.bg.screen : color.bg.surface;
  const barHeight = trackBoxes[0]?.height ?? 0;

  const press = (entry: Entry) => (entry.lead ? lead!.onPress() : onChange(entry.key as K));

  return (
    <View
      // Mit `fitTracks` erst sichtbar, wenn die Breiten der Spuren feststehen: Sonst stand beim Aufklappen der Switch im
      // Kalender für einen Augenblick „St… Ha… St…“ (Video aus dem Simulator, 2026-12-30)
      style={[styles.row, desktop && { maxWidth: DESKTOP_SWITCH_WIDTH }, fitTracks && !ready && styles.waiting]}
      accessibilityRole="tablist"
      onLayout={(e) => {
        const rw = e.nativeEvent.layout.width;
        setRowWidth((old) => (old === rw ? old : rw));
      }}
    >
      {/* Spuren aus Darias Icon „Switch“ (Daria, 08.11.2026) */}
      {ready ? (
        <View pointerEvents="none" style={styles.physical}>
          <Svg width={rowWidth} height={barHeight}>
            {trackBoxes.map((box, n) => (
              <G key={n} transform={`translate(${box!.x} 0)`}>
                <Path d={fitShape(SWITCH_TRACK, box!.width, box!.height)} fill={trackFill} />
              </G>
            ))}
          </Svg>
        </View>
      ) : null}
      {knobRest ? (
        <View pointerEvents="none" style={styles.physical}>
          <HandKnob pos={pos} rest={knobRest} single={single} height={barHeight - 2 * BAR_PAD} fill={fill} glow={privateOn || accent ? undefined : glow} />
        </View>
      ) : null}
      {/* Zwischen den Spuren liegt der Bildschirm-Hintergrund wie Papier über dem Knopf */}
      {ready && tracks.length > 1 ? <Paper id={maskId} boxes={trackBoxes as Box[]} width={rowWidth} height={barHeight} /> : null}
      {/* Klartext: Spuren als gezeichnete Linie in Tinte, weiß auf Weiß wären sie unsichtbar (Daria, 2026-11-29).
          Liegt über Papier und Knopf, damit nichts sie verdeckt. */}
      {shapes.inkOutline && ready ? (
        <View pointerEvents="none" style={styles.physical}>
          <Svg width={rowWidth} height={barHeight}>
            {trackBoxes.map((box, n) => (
              <G key={n} transform={`translate(${box!.x + stroke.primary / 2} ${stroke.primary / 2})`}>
                <Path
                  d={fitShape(SWITCH_TRACK, box!.width - stroke.primary, box!.height - stroke.primary)}
                  fill="none"
                  stroke={color.text.primary}
                  strokeWidth={stroke.primary}
                />
              </G>
            ))}
          </Svg>
        </View>
      ) : null}
      {tracks.map((members, n) => {
        const L = layout[n];
        return (
          <View
            key={n}
            style={[
              styles.track,
              // Mit `fitTracks` nimmt auch die Spur mit einem Reiter ihre gerechnete Breite: Natürlich breiter als
              // gerechnet ragte „Feed“ über die Zeile hinaus unter den Profilkreis (Kalender am Desktop, 29.12.2026).
              // Als `width`, nicht als `flexBasis`: Am iPhone übernahm das Layout die nachgereichte `flexBasis` nicht, die
              // Spuren „1 · 3 · 7“ und „Stapel · Habits · Stats“ blieben 8 pt breit (Foto von Maria, 2026-12-30, im
              // iOS-Simulator nachgemessen).
              fitWidths
                ? { width: fitWidths[n], flexGrow: 0, flexShrink: 0 }
                : L.solo
                  ? styles.trackSolo
                  : { flexBasis: 0, flexGrow: members.length },
              // Ein einzelner Reiter (eingeklappte Switch im Kalender) zeigt seine Spur schon, bevor sie gezeichnet ist: Sonst
              // kam der helle Rand um die Pille beim Zuklappen ein Bild später (2026-12-30)
              single && !ready && { backgroundColor: trackFill, borderRadius: radius.full },
            ]}
            onLayout={(e) => {
              const { x, width: w, height: h } = e.nativeEvent.layout;
              const box = { x, width: w, height: h };
              setBoxes((old) => (sameBox(old[n], box) ? old : { ...old, [n]: box }));
            }}
          >
            {/* Unsichtbar: volle Breite jeder Beschriftung, immer in der Schrift des gewählten Reiters. Sonst änderten
                sich die Breiten beim Umschalten, und Knopf und Schrift sprangen (Daria, 2026-11-10 und 2026-11-13). */}
            {members.map((i) => (
              <View
                key={`measure-${entries[i].key}`}
                style={styles.measure}
                pointerEvents="none"
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
              >
                {/* Gemessen wird die Schrift in einer breiten Zeile, nicht die Hülle: Die war nur so breit wie die Spur, und
                    wurde die Spur schmaler, schrumpfte auch die Messung (2026-12-29) */}
                <View style={styles.measureRow}>
                  <Text
                    numberOfLines={1}
                    maxFontSizeMultiplier={maxScale}
                    style={[styles.label, styles.labelSelected]}
                    // Am iPhone und unter Android zählt die Breite der gesetzten Zeile (`onTextLayout`), nicht die Hülle des
                    // Texts: Die Hülle meldete dort nicht die Breite der Schrift, und die Spuren schrumpften auf einen Punkt
                    // (Maria, 2026-12-29, iPhone: „Was geht hier??“). Der Browser kennt `onTextLayout` nicht.
                    onTextLayout={
                      Platform.OS === 'web'
                        ? undefined
                        : (e) => {
                            const cw = Math.max(0, ...e.nativeEvent.lines.map((l) => l.width));
                            const key = entries[i].key;
                            if (cw > 0) setContent((c) => (c[key] === cw ? c : { ...c, [key]: cw }));
                          }
                    }
                    onLayout={
                      Platform.OS === 'web'
                        ? (e) => {
                            const cw = e.nativeEvent.layout.width;
                            const key = entries[i].key;
                            setContent((c) => (c[key] === cw ? c : { ...c, [key]: cw }));
                          }
                        : undefined
                    }
                  >
                    {entries[i].label}
                  </Text>
                </View>
              </View>
            ))}
            {members.map((i) => {
              const entry = entries[i];
              const selected = isSelected(i);
              const maxWidth = maxWidthOf(i);
              const cap = L.capAt(selectedIndex);
              // Allein auf der Spur: immer so breit, als wäre der Eintrag gewählt. So passt der Knopf genau hinein.
              const w = weight(i);
              // Mit `fitTracks` füllt ein einzelner Reiter seine Spur, die Schrift steht in der Mitte: Leiht die Spur ihren
              // Zuschlag der Spur mit der Wahl (`trackWidths`), wird sie schmaler, ohne dass „Feed“ aus der Mitte rückt
              const pad = L.solo
                ? fitWidths
                  ? L.pad
                  : L.pad + extra
                : typeof w === 'number'
                  ? L.pad + extra * w
                  : w.interpolate({ inputRange: [0, 1], outputRange: [L.pad, L.pad + extra] });
              return (
                <AnimatedPressable
                  key={entry.key}
                  accessibilityRole="tab"
                  accessibilityLabel={entry.planned ? t('{label}, kommt später', { label: entry.label }) : entry.label}
                  accessibilityState={{ selected }}
                  onPress={() => press(entry)}
                  onPressIn={pressIn}
                  onPressOut={pressOut}
                  style={[
                    styles.segment,
                    L.solo && (fitWidths ? styles.segmentSoloFit : styles.segmentSolo),
                    { paddingHorizontal: pad },
                    maxWidth
                      ? { maxWidth }
                      : selected || L.solo
                        ? styles.noShrink
                        : Number.isFinite(cap) && { maxWidth: Animated.add(Animated.multiply(pad, 2), cap) },
                    !ready && selected && styles.segmentSelected,
                  ]}
                >
                  <View style={styles.inner}>
                    <Animated.Text
                      numberOfLines={1}
                      maxFontSizeMultiplier={maxScale}
                      style={withKarlaSpacing([
                        styles.label,
                        (!selected || maxWidth) && styles.shrink,
                        selected && styles.labelSelected,
                        entry.planned && !selected && styles.planned,
                        // Schrift wird dunkel, während der Knopf darübergleitet
                        ready ? { color: labelColor(pos, i, on) } : null,
                      ])}
                    >
                      {entry.label}
                    </Animated.Text>
                  </View>
                </AnimatedPressable>
              );
            })}
          </View>
        );
      })}
    </View>
  );
}

/**
 * Bildschirm-Hintergrund in jedem Spalt zwischen zwei Spuren, über dem Knopf: Der Knopf gleitet darunter hindurch
 * und ist nur auf den Spuren zu sehen. Maske = Streifen um den Spalt ohne die Spuren.
 */
function Paper({ id, boxes, width, height }: { id: string; boxes: Box[]; width: number; height: number }) {
  const sorted = [...boxes].sort((a, b) => a.x - b.x);
  const gaps = sorted.slice(1).map((right, n) => {
    const left = sorted[n];
    return { from: left.x + left.width - Math.min(left.width / 2, 40), to: right.x + Math.min(right.width / 2, 40) };
  });
  return (
    <View pointerEvents="none" style={styles.physical}>
      <Svg width={width} height={height}>
        <Defs>
          <Mask id={`paper-${id}`} maskUnits="userSpaceOnUse" x={0} y={0} width={width} height={height}>
            {gaps.map((g, n) => (
              <Rect key={n} x={g.from} y={-4} width={g.to - g.from} height={height + 8} fill="white" />
            ))}
            {boxes.map((box, n) => (
              <G key={n} transform={`translate(${box.x} 0)`}>
                <Path d={fitShape(SWITCH_TRACK, box.width, box.height)} fill="black" />
              </G>
            ))}
          </Mask>
        </Defs>
        <Rect x={0} y={0} width={width} height={height} fill={color.bg.screen} mask={`url(#paper-${id})`} />
      </Svg>
    </View>
  );
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** Gezeichneter Knopf unter dem gewählten Eintrag. Folgt der Lage `pos` (auch beim Wischen) und passt seine Breite an. */
function HandKnob({
  pos,
  rest,
  single,
  height,
  fill,
  glow,
}: {
  pos: Pos;
  rest: { x: number; width: number }[];
  single: boolean;
  height: number;
  fill: string;
  /** 1 = lila (berührt), 0 = `fill`; ohne `glow` bleibt der Knopf in `fill` */
  glow?: Animated.Value;
}) {
  const [lit, setLit] = useState(0);
  useEffect(() => {
    if (!glow) return setLit(0);
    const id = glow.addListener(({ value }) => setLit(value));
    return () => glow.removeListener(id);
  }, [glow]);
  // Wechselt der Bereich (z. B. Gelb in „Me & Myself“, Lila beim Erstellen), geht die Farbe einmal weich über
  // statt zu springen (Daria, 2026-11-13)
  const [fade, setFade] = useState<{ from: string; t: number }>({ from: fill, t: 1 });
  const last = useRef(fill);
  useEffect(() => {
    if (last.current === fill) return;
    const from = last.current;
    last.current = fill;
    const v = new Animated.Value(0);
    const id = v.addListener(({ value }) => setFade({ from, t: value }));
    Animated.timing(v, { toValue: 1, duration: FILL_FADE, easing: Easing.out(Easing.quad), useNativeDriver: false }).start(() => {
      v.removeListener(id);
      setFade({ from: fill, t: 1 });
    });
    return () => v.removeListener(id);
  }, [fill]);
  const base = fade.t < 1 ? mixHex(fade.from, fill, fade.t) : fill;
  const shown = lit > 0 ? mixHex(base, color.accent.primary, lit) : base;
  const now = () => (pos as unknown as { __getValue?: () => number }).__getValue?.() ?? 0;
  const [at, setAt] = useState(now);
  useEffect(() => {
    const id = pos.addListener(({ value }) => setAt(value));
    setAt(now());
    return () => pos.removeListener(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pos]);
  const v = single ? 0 : Math.min(Math.max(at, 0), rest.length - 1);
  const i = Math.min(Math.floor(v), rest.length - 2 < 0 ? 0 : rest.length - 2);
  const f = single ? 0 : v - i;
  const a = rest[i];
  const b = rest[Math.min(i + 1, rest.length - 1)];
  const left = a.x + (b.x - a.x) * f;
  const width = Math.round(a.width + (b.width - a.width) * f);
  const d = useMemo(() => fitShape(SWITCH_KNOB, width, height), [width, height]);
  const m = 3;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: left - m, top: BAR_PAD - m }}>
      <Svg width={width + 2 * m} height={height + 2 * m}>
        {/* Knopf 2° im Uhrzeigersinn geneigt (Daria, 08.11.2026) */}
        <G transform={`translate(${m} ${m}) rotate(${shapes.tilted ? 2 : 0} ${width / 2} ${height / 2})`}>
          <Path d={d} fill={shown} />
        </G>
      </Svg>
    </View>
  );
}

/** Mischt zwei Farben „#RRGGBB“, `t` = 0 ergibt `a`, 1 ergibt `b` */
function mixHex(a: string, b: string, t: number): string {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  if (!/^#[0-9a-f]{6}$/i.test(a) || !/^#[0-9a-f]{6}$/i.test(b)) return t < 0.5 ? a : b;
  const [x, y] = [p(a), p(b)];
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
}

/**
 * true, wenn Zeilen gerade von rechts nach links laufen. Web: Sprache der Seite; iOS/Android: Richtung der App
 * (wechselt erst mit dem Neustart, siehe `needsRestartForDirection`).
 */
const rtlLayout = () => (Platform.OS === 'web' ? isRtl() : I18nManager.isRTL);

/** Farbe eines Eintrags je nach Lage des Knopfs: dunkel darunter, grau daneben. */
const labelColor = (pos: Pos, i: number, on: string) =>
  pos.interpolate({
    inputRange: [i - 0.6, i, i + 0.6],
    outputRange: [color.text.secondary, on, color.text.secondary],
    extrapolate: 'clamp',
  });

const styles = themed(() => StyleSheet.create({
  // Darf schrumpfen: Am Desktop steht die Switch in einer Zeile mit Pfeilen und Profilkreis, bei schmalem Fenster ragte
  // sie sonst mit 460 px über den Rand (Bild von Maria, Mac, 2026-12-30)
  row: { flexDirection: 'row', alignItems: 'stretch', gap: TRACK_GAP, width: '100%', flexShrink: 1, minWidth: 0 },
  // Ebene für Spur, Knopf und Strich: Lagen zählen von links, auch bei Rechts nach links
  // iOS/Android tauschen sonst links und rechts; im Browser zählt `left` ohnehin von links
  physical: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, ...(Platform.OS === 'web' ? null : { direction: 'ltr' as const }) },
  // Jede Spur: Rand `barPad` rundum. Mehrere Einträge teilen den freien Platz nach ihrer Zahl.
  track: { flexDirection: 'row', padding: BAR_PAD, flexShrink: 1, minWidth: 0 },
  // Ein Eintrag allein: Die Spur ist so breit wie der Eintrag
  trackSolo: { flexBasis: 'auto', flexGrow: 0, flexShrink: 0 },
  // Breite nach Inhalt, damit vier Reiter neben die Kamera passen
  segment: { flexGrow: 1, flexShrink: 1, minWidth: 0, minHeight: SEGMENT_MIN, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  segmentSolo: { flexGrow: 0, minWidth: SEGMENT_MIN },
  waiting: { opacity: 0 },
  segmentSoloFit: { flexGrow: 1, minWidth: SEGMENT_MIN },
  segmentSelected: { backgroundColor: color.segmentSelected },
  label: { ...text.bodySm, color: color.text.secondary },
  labelSelected: { ...text.labelSm, color: color.bg.screen },
  inner: { flexDirection: 'row', alignItems: 'center', gap: space[4], flexShrink: 1, minWidth: 0, maxWidth: '100%' },
  shrink: { flexShrink: 1 },
  // Der gewählte Reiter wird nie gekürzt (Daria, 2026-11-10)
  noShrink: { flexShrink: 0 },
  measure: { position: 'absolute', left: 0, top: 0, width: 0, height: 0, overflow: 'hidden', opacity: 0 },
  measureRow: { width: 4000, flexDirection: 'row', alignItems: 'flex-start' },
  planned: { opacity: 0.6 },
}));
