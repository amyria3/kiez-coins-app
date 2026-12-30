import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { t } from '@kiezcoins/sprache/texts';
import { Icon } from '@kiezcoins/ui/components/icons/Icon';
import { Segments, type SegmentTab } from '@kiezcoins/ui/components/Segments';
import { MAX_FONT_SCALE, Text } from '@kiezcoins/ui/components/T';
import { useDesktop } from '@kiezcoins/ui/theme/layout';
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
  const { extra, probe } = useWideExtra(view);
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
  const reportFull = useCallback(
    (w: number) => {
      if (!shownWide.current) setShortFull(w);
      onFullWidth?.(w);
    },
    [onFullWidth],
  );
  const line = (tabs: SegmentTab<CalendarView>[], width?: number, report?: (w: number[]) => void) => (
    <View style={width ? { width, maxWidth: '100%' } : null}>
      <Segments tabs={tabs} selectedKey={view} accent fitTracks allowNone onChange={change} onTrackWidths={report} />
    </View>
  );
  return (
    <View style={styles.room} onLayout={(e) => setRoom(Math.floor(e.nativeEvent.layout.width))}>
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
        <Segments tabs={tabs} selectedKey={view} accent fitTracks onChange={change} onFullWidth={reportFull} onMinWidth={setLeast} onTrackWidths={fromAll} />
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
}: {
  view: CalendarView;
  onOpen: () => void;
  /** Mit Wort („1 Tag“) statt Zahl; entscheidet der Kopf, der den Platz kennt (`useWideExtra`) */
  wide?: boolean;
}) {
  const wideLabel = WIDE[view];
  const base = TABS.find((x) => x.key === view) ?? TABS[0];
  const tab = wide ? { ...base, label: wideLabel! } : base;
  // Die Switch füllt sonst die Zeile: so breit wie ihr Reiter, gemeldet von `onFullWidth`
  const [width, setWidth] = useState(0);
  return (
    <View style={styles.closed}>
      <View style={{ width: width || size.touchTarget, opacity: width ? 1 : 0 }}>
        <Segments tabs={[tab]} selectedKey={view} accent onChange={onOpen} onFullWidth={setWidth} />
      </View>
      <Pressable onPress={onOpen} accessibilityRole="button" accessibilityLabel={t('Ansichten zeigen')} hitSlop={8} style={styles.arrow}>
        <View style={{ transform: [{ rotate: '90deg' }] }}>
          <Icon name="chevron-right" size={12} color={color.text.primary} />
        </View>
      </Pressable>
    </View>
  );
}

/** Wie viel breiter der Reiter mit Wort ist als mit Zahl, und die unsichtbare Probe, die das misst */
export function useWideExtra(view: CalendarView) {
  const [probe, setProbe] = useState({ wide: 0, short: 0 });
  const wideLabel = WIDE[view];
  const extra = wideLabel && probe.wide > probe.short ? Math.ceil(probe.wide - probe.short) + 1 : 0;
  return { extra, probe: wideLabel ? <LabelProbe wide={wideLabel} short={view} onMeasure={setProbe} /> : null };
}

/** Unsichtbar: misst den Reiter mit Wort und mit Zahl in der Schrift der Reiter */
function LabelProbe({ wide, short, onMeasure }: { wide: string; short: string; onMeasure: (f: (p: { wide: number; short: number }) => { wide: number; short: number }) => void }) {
  return (
    <View pointerEvents="none" style={styles.probe} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Text noTranslate numberOfLines={1} maxFontSizeMultiplier={MAX_FONT_SCALE} style={styles.probeText} onLayout={(e) => { const w = e.nativeEvent.layout.width; onMeasure((p) => (p.wide === w ? p : { ...p, wide: w })); }}>
        {t(wide)}
      </Text>
      <Text noTranslate numberOfLines={1} maxFontSizeMultiplier={MAX_FONT_SCALE} style={styles.probeText} onLayout={(e) => { const w = e.nativeEvent.layout.width; onMeasure((p) => (p.short === w ? p : { ...p, short: w })); }}>
        {short}
      </Text>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    room: { alignSelf: 'stretch' },
    lines: { gap: GAP },
    probe: { position: 'absolute', opacity: 0, flexDirection: 'row', alignItems: 'flex-start' },
    probeText: { ...text.labelSm },
    closed: { flexDirection: 'row', alignItems: 'center', marginRight: space[8] },
    arrow: { minWidth: size.touchTarget, minHeight: size.touchTarget, alignItems: 'center', justifyContent: 'center' },
  }),
);
