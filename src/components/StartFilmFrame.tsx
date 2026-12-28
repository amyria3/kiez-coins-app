import { useEffect, useRef } from 'react';
import { Animated, Platform, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useDesktop, usePageGutter } from '../theme/layout';
import { space } from '../theme/tokens';
import { markStartFilmShown } from '../lib/startFilm';
import { StartFilmVideo } from './StartFilmVideo';

/**
 * Der Startfilm: der gezeichnete Kater läuft von außen in ein Rechteck und setzt sich, darunter wird „KiezCoins“
 * getippt (Maria Arkadieff, 2026-12-27: „Die ersten 5 Sekunden bis zur sitzenden Pose … das wäre Starter für die App“;
 * 2026-12-28: „NICHT das ganze Bildschirm Gelb, nur ein Rechteck, in den er hineinläuft“). Das Gelb gehört zum Film.
 *
 * Die Datei ist genau der Ausschnitt, der laufen soll (ohne Ton), das Standbild ihr letztes Bild. Eine neue Fassung aus
 * dem Zeichen-Thread kommt so hinein: als H.264 mit BT.709-Kennung über `startfilm.mp4` legen, das letzte Bild als
 * `startfilm-ende.png` (Befehle in Documentation, `kiez-coins/design/Animationen_bauen.md`, „Startfilm in der App“)
 * und Seitenverhältnis und Länge hier eintragen. Seit 2026-12-28 quadratisch, eine Fassung für Handy und Desktop.
 */
const FILM = {
  source: require('../../assets/kater/startfilm.mp4'),
  still: require('../../assets/kater/startfilm-ende.png'),
  aspect: 1,
};
/** Am Desktop höchstens so breit, damit der Kater nicht das Fenster füllt (etwa die Fläche des früheren 640 × 360) */
const DESK_FILM_MAX = 480;
const DESK_FILM_VW = 0.5;
/**
 * Abstand der Oberkante des Rechtecks vom oberen Rand (unter der Statusleiste), auf Begrüßung und Startbildschirm gleich
 * (Maria, 2026-12-28: „Position konstant halten“). Darin steht auf der Begrüßung die Zeile mit Impressum und
 * Datenschutz: Rand, eine Zeile Bildunterschrift, Abstand zwischen Blöcken.
 */
export const FILM_TOP = space[16] + space[16] + space[40];
/** Kommt bis dahin kein erstes Bild (Datei fehlt, Browser spielt nicht ab), gilt der Film als gescheitert */
export const FIRST_FRAME_WAIT_MS = 3000;
/** Länge der Datei; meldet sich das Ende nicht, geht es spätestens danach weiter */
export const FILM_MS = 6580;
const FADE_IN_MS = 200;

/**
 * Größe des Rechtecks: am Handy in Seitenbreite, am Desktop wie oben. `reserved` ist die Höhe, die darunter frei
 * bleiben muss (Knöpfe), damit das Rechteck auch in niedrigen Fenstern ganz zu sehen ist.
 */
export function useStartFilmSize(reserved: number) {
  const insets = useSafeAreaInsets();
  const gutter = usePageGutter();
  const { desktop } = useDesktop();
  // Ausnahme zur Flex-Regel wie in StartKater: Der Film richtet sich nach dem Fenster
  const { width, height } = useWindowDimensions();
  const film = FILM;
  const w = Math.max(
    0,
    Math.min(desktop ? Math.min(DESK_FILM_MAX, width * DESK_FILM_VW) : width - 2 * gutter, (height - insets.top - FILM_TOP - reserved) * film.aspect),
  );
  return { film, width: w, height: w / film.aspect };
}

type Props = {
  film: typeof FILM;
  width: number;
  height: number;
  /** Film abspielen; sonst steht das letzte Bild still da */
  play: boolean;
  onEnd?: () => void;
  /** Spielt nicht: Wer den Film zeigt, entscheidet, was stattdessen kommt */
  onFail?: () => void;
};

/** Das Rechteck mit Film oder Standbild. Sobald das erste Bild zu sehen ist, zählt der Film für heute als gezeigt. */
export function StartFilmFrame({ film, width, height, play, onEnd, onFail }: Props) {
  const filmIn = useRef(new Animated.Value(play ? 0 : 1)).current;
  const started = useRef(false);
  const failed = useRef(false);

  const fail = () => {
    if (started.current || failed.current) return;
    failed.current = true;
    // Statt des Films steht das Standbild da (Begrüßung): sofort sichtbar, ohne auf ein erstes Bild zu warten
    filmIn.setValue(1);
    onFail?.();
  };

  const onFirstFrame = () => {
    if (started.current || failed.current) return;
    started.current = true;
    markStartFilmShown();
    // Zahnräder aus public/index.html wegräumen, sobald der Film zu sehen ist
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.getElementById('boot')?.remove();
      document.getElementById('boot-moment')?.remove();
    }
    Animated.timing(filmIn, { toValue: 1, duration: FADE_IN_MS, useNativeDriver: true }).start();
  };

  useEffect(() => {
    if (!play) return;
    const wait = setTimeout(fail, FIRST_FRAME_WAIT_MS);
    // Ende, auch wenn das Video es nicht meldet
    const end = setTimeout(() => onEnd?.(), FIRST_FRAME_WAIT_MS + FILM_MS);
    return () => {
      clearTimeout(wait);
      clearTimeout(end);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [play]);

  return (
    <Animated.View style={{ width, height, opacity: filmIn }} accessible accessibilityRole="image" accessibilityLabel="KiezCoins">
      {play ? (
        <StartFilmVideo source={film.source} onFirstFrame={onFirstFrame} onEnd={() => onEnd?.()} onError={fail} />
      ) : (
        <Image source={film.still} style={{ width, height }} contentFit="contain" />
      )}
    </Animated.View>
  );
}
