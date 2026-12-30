import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';

import { t } from '@kiezcoins/sprache/texts';
import { Icon } from '@kiezcoins/ui/components/icons/Icon';
import { Segments, segmentFrame, soloSegmentWidth, type SegmentTab } from '@kiezcoins/ui/components/Segments';
import { MAX_FONT_SCALE, Text } from '@kiezcoins/ui/components/T';
import { useDesktop } from '@kiezcoins/ui/theme/layout';

import { labelScaleToFit } from '../lib/switchScale';
import { color, size, space, text, themed } from '@kiezcoins/ui/theme/tokens';

export type CalendarView = '1' | '3' | '7' | 'stapel' | 'habits' | 'stats' | 'feed';

/**
 * Switch des Kalenders (Maria, 2026-12-28): „1 · 3 · 7 | Stapel · Habits · Stats | Feed“, drei Spuren im Bereich „Me &
 * Myself“, Feed als eigene Spur (Bildkarte 28.12., 16:49). Ziel sind die Entwürfe (Maria, 2026-12-29, 10:22), der Feed
 * gehört dazu.
 */
const TABS: SegmentTab<CalendarView>[] = [
  { key: '1', label: '1', space: 'me', track: 'tage' },
  { key: '3', label: '3', space: 'me', track: 'tage' },
  { key: '7', label: '7', space: 'me', track: 'tage' },
  { key: 'stapel', label: 'Stapel', space: 'me', track: 'themen' },
  { key: 'habits', label: 'Habits', space: 'me', track: 'themen' },
  { key: 'stats', label: 'Stats', space: 'me', track: 'themen' },
  { key: 'feed', label: 'Feed', space: 'me', track: 'feed' },
];
const READY = new Set<CalendarView>(['1', '3', '7', 'stapel', 'habits', 'stats', 'feed']);

/** Nach 12 Sekunden ohne Berührung blendet der Switch am Handy aus (Maria, 2026-12-28, Blatt D) */
const HIDE_AFTER = 12_000;

/** Offen: die ganze Switch. Zu: nur der gewählte Reiter, daneben der Pfeil nach unten, der sie zurückholt. */
export function useViewSwitch(held = false) {
  const { desktop } = useDesktop();
  const [open, setOpen] = useState(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Solange ein Eintrag gegriffen ist, geht die Switch nicht weg: Sonst rückte der Tag unter dem Finger nach oben
  const hold = useRef({ held, due: false });
  hold.current.held = held;
  const touch = useCallback(() => {
    setOpen(true);
    hold.current.due = false;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => (hold.current.held ? (hold.current.due = true) : setOpen(false)), HIDE_AFTER);
  }, []);
  useEffect(() => {
    if (held || !hold.current.due) return;
    hold.current.due = false;
    setOpen(false);
  }, [held]);
  useEffect(() => {
    touch();
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [touch]);
  // Am Desktop ist Platz: Die Switch bleibt stehen
  return { open: open || desktop, touch };
}

const DAYS = TABS.filter((tab) => tab.track === 'tage');
const TOPICS = TABS.filter((tab) => tab.track === 'themen');
const FEED = TABS.filter((tab) => tab.track === 'feed');
const REST = [...TOPICS, ...FEED];
/**
 * Der gewählte Tag-Reiter sagt, was er zeigt, wenn die Reihe dafür Platz hat (Maria, 2026-12-30: „1 Tag (für den
 * ausgewählten Knopf und wenn Platz reicht“). Sonst bleibt die Zahl: Für das längere Wort wird kein anderer Reiter
 * gekürzt und keine zweite Zeile aufgemacht.
 */
const WIDE: Partial<Record<CalendarView, string>> = { '1': '1 Tag', '3': '3 Tage', '7': '7 Tage' };
const GAP = space[8];
/** Rahmen der ganzen Reihe ohne Beschriftung: drei Spuren mit 3, 3 und 1 Reitern */
const FRAME = segmentFrame([DAYS.length, TOPICS.length, FEED.length]);
/** Pfeil neben der eingeklappten Switch, wenn es für „1 Tag“ eng wird: schmaler, die Tippfläche bleibt (`hitSlop`) */
const ARROW_TIGHT = 24;
/** Platz der eingeklappten Switch neben ihrer Pille: Pfeil und Abstand rechts */
export const CLOSED_ARROW = size.touchTarget + space[8];
export const ARROW_SAVE = size.touchTarget - ARROW_TIGHT;

export function ViewSwitch({
  view,
  onChange,
  touch,
  onFullWidth,
}: {
  view: CalendarView;
  onChange: (v: CalendarView) => void;
  touch: () => void;
  onFullWidth?: (width: number) => void;
}) {
  const [room, setRoom] = useState(0);
  const [least, setLeast] = useState(0);
  // Volle Breite je Spur: Tage, Themen, Feed
  const [full, setFull] = useState<[number, number, number]>([0, 0, 0]);
  const fromAll = useCallback((w: number[]) => setFull((old) => (old.join() === w.join() ? old : [w[0], w[1], w[2]])), []);
  const fromRest = useCallback((w: number[]) => setFull((old) => (old[1] === w[0] && old[2] === w[1] ? old : [old[0], w[0], w[1]])), []);
  // Ganze Reihe ungekürzt mit den Zahlen, wie Segments sie meldet (hängt nicht vom Platz ab), und wie viel breiter
  // der gewählte Reiter mit Wort ist
  const [shortFull, setShortFull] = useState(0);
  const wideLabel = WIDE[view];
  // Große Systemschrift: Breite aller Beschriftungen bei normaler Größe, einmal gemessen mit der vollen Schrift. Daraus
  // folgt, wie weit die Schrift wachsen darf, damit die Reihe in eine Zeile passt (`labelScaleToFit`).
  const { fontScale } = useWindowDimensions();
  const cap = Platform.OS === 'web' ? 1 : Math.min(Math.max(fontScale, 1), MAX_FONT_SCALE);
  const [labels, setLabels] = useState<{ at: number; width: number } | null>(null);
  const measured = cap <= 1 || labels?.at === cap;
  const scale = cap <= 1 ? MAX_FONT_SCALE : measured && room > 0 ? labelScaleToFit(room, FRAME, labels!.width, cap) : cap;
  const { labels: probeLabels, probe } = useWideExtra(view, scale);
  const extra = probeLabels ? Math.ceil(probeLabels.wide) - Math.ceil(probeLabels.short) : 0;
  const change = (key: CalendarView) => {
    touch();
    if (READY.has(key)) onChange(key);
  };
  // Passt die Reihe auch gekürzt nicht (größte Systemschrift, sehr schmales Fenster), steht „1 · 3 · 7“ in einer
  // eigenen Zeile über den übrigen Spuren. Sonst ragte „Feed“ über den Rand (iPhone-Simulator, 2026-12-30). Reicht auch
  // die zweite Zeile nicht für ganze Wörter, steht „Feed“ in einer dritten: Gekürzt stand dort „H…“ und „S…“, mit Feed
  // gewählt sogar zweimal „St…“. Bei normaler Schrift bleibt alles in einer Zeile wie immer (Daria, 2026-12-12).
  const split = room > 0 && least > 0 && room < least;
  const third = split && full[1] > 0 && full[1] + GAP + full[2] > room;
  const wide = !split && extra > 0 && shortFull > 0 && shortFull + extra <= room;
  // Meldungen kommen nach dem Zeichnen: Gezählt wird nur, was mit Zahlen gezeichnet war
  const shownWide = useRef(false);
  shownWide.current = wide;
  const tabs = wide ? TABS.map((tab) => (tab.key === view ? { ...tab, label: wideLabel! } : tab)) : TABS;
  const measuring = useRef(cap);
  measuring.current = measured ? 0 : cap;
  const reportFull = useCallback(
    (w: number) => {
      if (!shownWide.current) setShortFull(w);
      // Nur die Messung mit voller Schrift zählt; danach wächst die Schrift nur noch so weit, wie es passt
      const at = measuring.current;
      if (at > 1 && !shownWide.current) setLabels({ at, width: Math.max(1, (w - FRAME) / at) });
      onFullWidth?.(w);
    },
    [onFullWidth],
  );
  const line = (tabs: SegmentTab<CalendarView>[], width?: number, report?: (w: number[]) => void) => (
    <View style={width ? { width, maxWidth: '100%' } : null}>
      <Segments key={scale} tabs={tabs} selectedKey={view} accent fitTracks allowNone onChange={change} onTrackWidths={report} maxScale={scale} />
    </View>
  );
  return (
    // Bis die Schrift feststeht, unsichtbar: sonst stünde für einen Augenblick „S… H… S…“ da
    <View style={[styles.room, !measured && styles.hidden]} onLayout={(e) => setRoom(Math.floor(e.nativeEvent.layout.width))}>
      {split ? (
        <View style={styles.lines}>
          {line(DAYS, full[0])}
          {third ? (
            <>
              {line(TOPICS, full[1])}
              {line(FEED, full[2])}
            </>
          ) : (
            line(REST, undefined, fromRest)
          )}
        </View>
      ) : (
        // Neu aufgebaut, wenn die Schrift ihre Größe ändert: Dann gelten die alten Breiten nicht mehr, und mit ihnen stand
        // bei größter Schrift zwei Bilder lang „St… Ha… St…“ (Simulator am Mac, 2026-12-30). Bis zur neuen Messung wartet
        // die Reihe unsichtbar.
        <Segments key={scale} tabs={tabs} selectedKey={view} accent fitTracks onChange={change} onFullWidth={reportFull} onMinWidth={setLeast} onTrackWidths={fromAll} maxScale={scale} />
      )}
      {probe}
    </View>
  );
}

/** Ausgeblendet: der gewählte Reiter als eigene Spur, der Pfeil nach unten wie bei „Auffächern“ */
export function ViewSwitchClosed({
  view,
  onOpen,
  wide,
  tight,
  pillWidth,
}: {
  view: CalendarView;
  onOpen: () => void;
  /** Mit Wort („1 Tag“) statt Zahl; entscheidet der Kopf, der den Platz kennt (`useWideExtra`) */
  wide?: boolean;
  /** Pfeil schmaler (`ARROW_SAVE`), damit „1 Tag“ Platz hat; die Tippfläche bleibt gleich groß */
  tight?: boolean;
  /**
   * Breite der Pille, vorab gerechnet (`soloSegmentWidth`). Dann steht sie vom ersten Bild an da. Sonst fehlte sie beim
   * Zuklappen für ein Bild, und die Pfeile daneben sprangen (Video aus dem Simulator, 2026-12-30).
   */
  pillWidth?: number;
}) {
  const wideLabel = WIDE[view];
  const base = TABS.find((x) => x.key === view) ?? TABS[0];
  const tab = wide ? { ...base, label: wideLabel! } : base;
  // Die Switch füllt sonst die Zeile: so breit wie ihr Reiter, gemeldet von `onFullWidth`
  const [width, setWidth] = useState(0);
  return (
    <View style={styles.closed}>
      <View style={{ width: pillWidth || width || size.touchTarget, opacity: pillWidth || width ? 1 : 0 }}>
        <Segments tabs={[tab]} selectedKey={view} accent onChange={onOpen} onFullWidth={setWidth} />
      </View>
      <Pressable onPress={onOpen} accessibilityRole="button" accessibilityLabel={t('Ansichten zeigen')} hitSlop={tight ? ARROW_SLOP : 8} style={[styles.arrow, tight && styles.arrowTight]}>
        <View style={{ transform: [{ rotate: '90deg' }] }}>
          <Icon name="chevron-right" size={12} color={color.text.primary} />
        </View>
      </Pressable>
    </View>
  );
}

/**
 * Breite der Beschriftung mit Wort und mit Zahl, gemessen von einer unsichtbaren Probe in der Schrift der Reiter.
 * Der offene Umschalter rechnet daraus die Differenz zweier Reiter, der eingeklappte die zweier Kreise
 * (`closedWordExtra`).
 */
export function useWideExtra(view: CalendarView, scale: number = MAX_FONT_SCALE) {
  const [probe, setProbe] = useState({ wide: 0, short: 0 });
  const wideLabel = WIDE[view];
  const labels = wideLabel && probe.wide > probe.short && probe.short > 0 ? probe : null;
  return { labels, probe: wideLabel ? <LabelProbe wide={wideLabel} short={view} scale={scale} onMeasure={setProbe} /> : null };
}

/** Wie viel breiter die eingeklappte Switch mit Wort ist: „1“ ist ein Kreis von 48 pt (`soloSegmentWidth`) */
export function closedWordExtra(labels: { wide: number; short: number } | null): number {
  return labels ? soloSegmentWidth(labels.wide) - soloSegmentWidth(labels.short) : 0;
}

type Probe = { wide: number; short: number };

/**
 * Unsichtbar: misst die Beschriftung mit Wort und mit Zahl, so wie `Segments` misst. In einer breiten Zeile, und am
 * iPhone über `onTextLayout`: Dort meldet `onLayout` eines Texts nicht die Breite der Schrift. Deshalb erschien
 * „1 Tag“ am iPhone gar nicht oder erst nach Sekunden (Simulator am Mac, 2026-12-30).
 */
function LabelProbe({ wide, short, scale, onMeasure }: { wide: string; short: string; scale: number; onMeasure: (f: (p: Probe) => Probe) => void }) {
  const set = (key: keyof Probe, w: number) => {
    if (w > 0) onMeasure((p) => (p[key] === w ? p : { ...p, [key]: w }));
  };
  const one = (key: keyof Probe, label: string) => (
    <Text
      noTranslate
      numberOfLines={1}
      maxFontSizeMultiplier={scale}
      style={styles.probeText}
      onTextLayout={Platform.OS === 'web' ? undefined : (e) => set(key, Math.max(0, ...e.nativeEvent.lines.map((l) => l.width)))}
      onLayout={Platform.OS === 'web' ? (e) => set(key, e.nativeEvent.layout.width) : undefined}
    >
      {label}
    </Text>
  );
  return (
    <View pointerEvents="none" style={styles.probe} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={styles.probeRow}>{one('wide', t(wide))}</View>
      <View style={styles.probeRow}>{one('short', short)}</View>
    </View>
  );
}

const ARROW_SLOP = { top: 8, bottom: 8, left: 4, right: ARROW_SAVE - 4 };

const styles = themed(() =>
  StyleSheet.create({
    room: { alignSelf: 'stretch' },
    lines: { gap: GAP },
    probe: { position: 'absolute', left: 0, top: 0, width: 0, height: 0, overflow: 'hidden', opacity: 0 },
    probeRow: { width: 4000, flexDirection: 'row', alignItems: 'flex-start' },
    hidden: { opacity: 0 },
    probeText: { ...text.labelSm },
    closed: { flexDirection: 'row', alignItems: 'center', marginRight: CLOSED_ARROW - size.touchTarget },
    arrow: { minWidth: size.touchTarget, minHeight: size.touchTarget, alignItems: 'center', justifyContent: 'center' },
    arrowTight: { minWidth: ARROW_TIGHT, width: ARROW_TIGHT },
  }),
);
