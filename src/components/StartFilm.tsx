import { useEffect, useRef, useState } from 'react';
import { Animated, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { themed, color, space, groundStyle } from '@kiezcoins/ui/theme/tokens';
import { appLook } from '@kiezcoins/ui/theme/look';
import { useDesktop, usePageGutter } from '@kiezcoins/ui/theme/layout';
import { Button, COLUMN_WIDTH } from './Button';
import { FILM_TOP, StartFilmFrame, useStartFilmSize } from './StartFilmFrame';

const FADE_OUT_MS = 250;
/** Spielraum der Sicherheitsuhr beim Ausblenden */
const SAFETY_MS = 1500;
/** So lange steht das letzte Bild mit dem ganzen Schriftzug, bevor die App kommt */
const HOLD_MS = 600;
/** Höhe eines Knopfs (Button: immer 52) */
const BUTTON_H = 52;

type Props = {
  /** Film vorbei oder übersprungen, die App ist dran */
  onDone: () => void;
  /** Film spielt nicht: Der bisherige Startbildschirm (StartKater) übernimmt */
  onFail: () => void;
};

/**
 * Startfilm für Angemeldete, höchstens einmal am Tag (Maria Arkadieff, 2026-12-27: „Wichtig: Button ‚überspringen‘ –
 * und nur 1 mal am Tag anzeigen“). Wer nicht angemeldet ist, sieht den Film auf der Begrüßung (onboarding/welcome)
 * mit den Knöpfen zum Anmelden darunter; hier stehen diese Knöpfe nicht (Maria, 2026-12-28: „erscheinen nicht, wenn ich
 * eingeloggt bin“).
 * Rechteck auf dem Grund der App, oben an derselben Stelle wie auf der Begrüßung, am Handy mit dem Knopf unten am Daumen, am
 * Desktop mit dem Knopf direkt darunter. Am Ende steht das letzte Bild kurz, dann
 * blendet der Film aus. „Überspringen“ blendet sofort aus, im Browser auch Escape.
 */
export function StartFilm({ onDone, onFail }: Props) {
  const insets = useSafeAreaInsets();
  const gutter = usePageGutter();
  const { desktop } = useDesktop();
  const bottom = Math.max(insets.bottom, space[16]);
  const { film, width, height } = useStartFilmSize(space[48] + BUTTON_H + space[48] + bottom);
  const opacity = useRef(new Animated.Value(1)).current;
  const leaving = useRef(false);
  const [ended, setEnded] = useState(false);

  const leave = () => {
    if (leaving.current) return;
    leaving.current = true;
    // Sicherheitsuhr wie in StartKater (iPhone-Build 11, 2026-12-03): Meldet sich das Ende der Blende nicht, geht es trotzdem weiter
    const safety = setTimeout(onDone, FADE_OUT_MS + SAFETY_MS);
    Animated.timing(opacity, { toValue: 0, duration: FADE_OUT_MS, useNativeDriver: true }).start(() => {
      clearTimeout(safety);
      onDone();
    });
  };

  useEffect(() => {
    if (!ended) return;
    const timer = setTimeout(leave, HOLD_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ended]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && leave();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const skip = <Button label="Überspringen" variant="secondary" icon="this-way" onPress={leave} style={desktop ? styles.buttonDesk : undefined} />;
  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.screen, { opacity }, appLook.isDark ? { ...groundStyle } : null]}>
      <View style={[styles.stage, desktop && styles.stageDesk, { paddingTop: insets.top + FILM_TOP }]}>
        <StartFilmFrame film={film} width={width} height={height} play onEnd={() => setEnded(true)} onFail={onFail} />
        {/* Am Handy volle Breite im Seitenrand, am Desktop ein einzelner Knopf in Spaltenbreite (UX_UI_Regeln, Knopfbreiten) */}
        {desktop ? skip : null}
      </View>
      {desktop ? null : <View style={{ paddingHorizontal: gutter, paddingBottom: bottom + space[8] }}>{skip}</View>}
    </Animated.View>
  );
}

const styles = themed(() => StyleSheet.create({
  // Über allem wie StartKater, im Grund der App
  screen: { zIndex: 11, backgroundColor: color.bg.screen },
  // Oben mit festem Abstand wie auf der Begrüßung, damit das Rechteck an derselben Stelle steht
  stage: { flex: 1, alignItems: 'center', justifyContent: 'flex-start' },
  stageDesk: { gap: space[48] },
  buttonDesk: { width: COLUMN_WIDTH },
}));
