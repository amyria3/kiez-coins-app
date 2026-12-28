import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { t } from '@kiezcoins/sprache/texts';
import { Icon } from '@kiezcoins/ui/components/icons/Icon';
import { Segments, type SegmentTab } from '@kiezcoins/ui/components/Segments';
import { useDesktop } from '@kiezcoins/ui/theme/layout';
import { color, size, space, themed } from '@kiezcoins/ui/theme/tokens';

export type CalendarView = '1' | '3' | '7' | 'stapel' | 'habits' | 'stats';

/**
 * Switch des Kalenders (Maria, 2026-12-28): „1 · 3 · 7 | Stapel · Habits · Stats“, zwei Spuren im Bereich „Me &
 * Myself“. Der Feed kommt nicht in 1.0 (Maria, 2026-12-28, 19:32). Stapel, Habits und Stats sind noch nicht gebaut
 * und stehen als „kommt später“ da.
 */
const TABS: SegmentTab<CalendarView>[] = [
  { key: '1', label: '1', space: 'me', track: 'tage' },
  { key: '3', label: '3', space: 'me', track: 'tage' },
  { key: '7', label: '7', space: 'me', track: 'tage' },
  { key: 'stapel', label: 'Stapel', space: 'me', track: 'themen', planned: true },
  { key: 'habits', label: 'Habits', space: 'me', track: 'themen', planned: true },
  { key: 'stats', label: 'Stats', space: 'me', track: 'themen', planned: true },
];
const READY = new Set<CalendarView>(['1', '3', '7']);

/** Nach 12 Sekunden ohne Berührung blendet der Switch am Handy aus (Maria, 2026-12-28, Blatt D) */
const HIDE_AFTER = 12_000;

/** Offen: die ganze Switch. Zu: nur der gewählte Reiter, daneben der Pfeil nach unten, der sie zurückholt. */
export function useViewSwitch() {
  const { desktop } = useDesktop();
  const [open, setOpen] = useState(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touch = useCallback(() => {
    setOpen(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpen(false), HIDE_AFTER);
  }, []);
  useEffect(() => {
    touch();
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [touch]);
  // Am Desktop ist Platz: Die Switch bleibt stehen
  return { open: open || desktop, touch };
}

export function ViewSwitch({ view, onChange, touch }: { view: CalendarView; onChange: (v: CalendarView) => void; touch: () => void }) {
  return (
    <Segments
      tabs={TABS}
      selectedKey={view}
      accent
      onChange={(key) => {
        touch();
        if (READY.has(key)) onChange(key);
      }}
    />
  );
}

/** Ausgeblendet: der gewählte Reiter als eigene Spur, der Pfeil nach unten wie bei „Auffächern“ */
export function ViewSwitchClosed({ view, onOpen }: { view: CalendarView; onOpen: () => void }) {
  const tab = TABS.find((x) => x.key === view) ?? TABS[0];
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

const styles = themed(() =>
  StyleSheet.create({
    closed: { flexDirection: 'row', alignItems: 'center', marginRight: space[8] },
    arrow: { minWidth: size.touchTarget, minHeight: size.touchTarget, alignItems: 'center', justifyContent: 'center' },
  }),
);
