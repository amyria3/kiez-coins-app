import { useEffect, useRef, useState } from 'react';
import { Animated, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { themed, color, space } from '../theme/tokens';
import { useDesktop, usePageGutter } from '../theme/layout';
import { markStartFilmShown } from '../lib/startFilm';
import { Button, COLUMN_WIDTH } from './Button';
import { StartFilmVideo } from './StartFilmVideo';

/**
 * Der Startfilm: der gezeichnete Kater läuft ins Bild und setzt sich, darunter wird „KiezCoins“ getippt (Maria
 * Arkadieff, 2026-12-27: „Die ersten 5 Sekunden bis zur sitzenden Pose … das wäre Starter für die App. Wichtig: Button
 * ‚überspringen‘ – und nur 1 mal am Tag anzeigen“).
 *
 * Die Datei ist genau der Ausschnitt, der laufen soll (16:9, ohne Ton). Eine neue Fassung aus dem Zeichen-Thread kommt
 * so hinein: die ersten 5 Sekunden als H.264 mit BT.709-Kennung über `assets/kater/startfilm.mp4` legen (Befehl in
 * Documentation, `kiez-coins/design/Animationen_bauen.md`, „Startfilm in der App“). Ändert sich dabei die Grundfarbe,
 * `color.start.film` mitziehen, sonst zeigt sich am Handy oben und unten ein Rand.
 */
const FILM = require('../../assets/kater/startfilm.mp4');
/** Länge der Datei; endet sie nicht von selbst (Ende meldet sich nicht), geht es spätestens danach weiter */
const FILM_MS = 5000;
/** Kommt bis dahin kein erstes Bild (Datei fehlt, Browser spielt nicht ab), übernimmt der bisherige Startbildschirm */
const FIRST_FRAME_WAIT_MS = 3000;
const FADE_IN_MS = 200;
const FADE_OUT_MS = 250;
/** Spielraum der Sicherheitsuhren */
const SAFETY_MS = 1500;

type Props = {
  /** Gespeicherte Anmeldung gelesen: Erst dann darf der Film am Ende ausblenden */
  loaded: boolean;
  /** Film vorbei oder übersprungen, die App ist dran */
  onDone: () => void;
  /** Film spielt nicht: Der bisherige Startbildschirm (StartKater) übernimmt */
  onFail: () => void;
};

/**
 * Vollbild in der Grundfarbe des Films, der Film über dem Knopf ganz zu sehen (`contain`): Am Handy hochkant steht er in der
 * Mitte, oben und unten geht das Gelb nahtlos weiter; so bleibt der Weg des Katers ins Bild ganz sichtbar.
 * Am Ende bleibt das letzte Bild (Kater sitzt, Schriftzug steht) stehen, bis die App geladen ist, dann blendet der Film aus.
 * „Überspringen“ blendet sofort aus; lädt die App noch, kommen danach die Zahnräder.
 */
export function StartFilm({ loaded, onDone, onFail }: Props) {
  const insets = useSafeAreaInsets();
  const gutter = usePageGutter();
  const { desktop } = useDesktop();
  const [started, setStarted] = useState(false);
  const [ended, setEnded] = useState(false);
  // Der Grund steht sofort (sonst schiene die App durch, bis das erste Bild kommt), nur der Film blendet ein
  const opacity = useRef(new Animated.Value(1)).current;
  const filmIn = useRef(new Animated.Value(0)).current;
  const leaving = useRef(false);
  const failed = useRef(false);
  const startedRef = useRef(false);

  const fail = () => {
    if (startedRef.current || failed.current) return;
    failed.current = true;
    onFail();
  };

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

  // Erstes Bild ist da: Film einblenden, Zahnräder aus public/index.html wegräumen, heute als gezeigt merken
  const onFirstFrame = () => {
    if (startedRef.current || failed.current) return;
    startedRef.current = true;
    setStarted(true);
    markStartFilmShown();
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.getElementById('boot')?.remove();
      document.getElementById('boot-moment')?.remove();
    }
    Animated.timing(filmIn, { toValue: 1, duration: FADE_IN_MS, useNativeDriver: true }).start();
  };

  useEffect(() => {
    const wait = setTimeout(fail, FIRST_FRAME_WAIT_MS);
    return () => clearTimeout(wait);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Ende, auch wenn `playToEnd` ausbleibt
  useEffect(() => {
    if (!started) return;
    const timer = setTimeout(() => setEnded(true), FILM_MS + SAFETY_MS);
    return () => clearTimeout(timer);
  }, [started]);

  useEffect(() => {
    if (ended && loaded) leave();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ended, loaded]);

  // Browser: Escape überspringt wie der Knopf
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && leave();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.screen, { opacity }]}>
      <Animated.View style={[styles.film, { opacity: filmIn }]} accessible accessibilityRole="image" accessibilityLabel="KiezCoins">
        <StartFilmVideo source={FILM} onFirstFrame={onFirstFrame} onEnd={() => setEnded(true)} onError={fail} />
      </Animated.View>
      {/* Unter dem Film, nicht über ihm: Sonst läge der Knopf am Desktop auf dem Schriftzug. Am Handy volle Breite im
          Seitenrand, am Desktop ein einzelner Knopf in Spaltenbreite (UX_UI_Regeln, Knopfbreiten). */}
      <View
        style={[
          { paddingHorizontal: gutter, paddingTop: space[16], paddingBottom: Math.max(insets.bottom, space[16]) + (desktop ? space[32] : space[8]) },
          desktop && styles.barDesk,
        ]}
      >
        <Button label="Überspringen" variant="secondary" icon="this-way" onPress={leave} style={desktop ? { width: COLUMN_WIDTH } : undefined} />
      </View>
    </Animated.View>
  );
}

const styles = themed(() => StyleSheet.create({
  // Über allem wie StartKater, Grund in der Farbe des Films
  screen: { zIndex: 11, backgroundColor: color.start.film },
  film: { flex: 1 },
  barDesk: { alignItems: 'center' },
}));
