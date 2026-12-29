import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useDesktop, usePageGutter } from '@kiezcoins/ui/theme/layout';
import { color, space, text, themed } from '@kiezcoins/ui/theme/tokens';
import { Text } from '@kiezcoins/ui/components/T';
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
/** Ein Startfilm: Datei, Standbild (ihr letztes Bild), kurze Fassung fürs Blinzeln und Seitenverhältnis */
export type StartFilmSource = { source: number; still: number; blink: number; aspect: number };

const FILM: StartFilmSource = {
  source: require('../../../assets/kater/startfilm.mp4'),
  still: require('../../../assets/kater/startfilm-ende.png'),
  /**
   * Kurze Fassung für jeden weiteren Start am selben Tag: Schlussbild, der Kater blinzelt einmal, 1 s (Maria Arkadieff,
   * 2026-12-28: „gekürzte Variante von 1 Sekunde“, „KiezCoins steht schon da aber die Katze blinzelt mal“). Erstes und
   * letztes Bild sind `still`, darum liegt sie einfach über dem Standbild.
   */
  blink: require('../../../assets/kater/startfilm-blinzeln.mp4'),
  aspect: 1,
};
/** Länge der kurzen Fassung; meldet sich das Ende nicht, bleibt spätestens danach das Standbild */
const BLINK_MS = 1000;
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
/** `own`: Film einer anderen App (Kalender: „KiezCoins Calendar“), sonst der von KiezCoins */
export function useStartFilmSize(reserved: number, own?: StartFilmSource) {
  const insets = useSafeAreaInsets();
  const gutter = usePageGutter();
  const { desktop } = useDesktop();
  // Ausnahme zur Flex-Regel wie in StartKater: Der Film richtet sich nach dem Fenster
  const { width, height } = useWindowDimensions();
  const film = own ?? FILM;
  const w = Math.max(
    0,
    Math.min(desktop ? Math.min(DESK_FILM_MAX, width * DESK_FILM_VW) : width - 2 * gutter, (height - insets.top - FILM_TOP - reserved) * film.aspect),
  );
  return { film, width: w, height: w / film.aspect };
}

type Props = {
  film: StartFilmSource;
  width: number;
  height: number;
  /** Film abspielen; sonst steht das letzte Bild still da */
  play: boolean;
  onEnd?: () => void;
  /** Spielt nicht: Wer den Film zeigt, entscheidet, was stattdessen kommt */
  onFail?: () => void;
  /** Ohne `play`: Standbild mit der kurzen Fassung darüber (Kater blinzelt), danach still. Nicht bei „Bewegung reduzieren“. */
  blink?: boolean;
};

/** Das Rechteck mit Film oder Standbild. Sobald das erste Bild zu sehen ist, zählt der Film für heute als gezeigt. */
export function StartFilmFrame({ film, width, height, play, onEnd, onFail, blink = false }: Props) {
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

  if (!play && blink) return <BlinkFrame film={film} width={width} height={height} onEnd={onEnd} />;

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

/** Standbild, darüber einmal die kurze Fassung. Bis zu ihrem ersten Bild und nach ihrem Ende steht nur das Standbild da. */
function BlinkFrame({ film, width, height, onEnd }: { film: typeof FILM; width: number; height: number; onEnd?: () => void }) {
  const [blinking, setBlinking] = useState(true);
  const [shown, setShown] = useState(false);
  const ended = useRef(false);

  useEffect(() => {
    if (blinking || ended.current) return;
    ended.current = true;
    onEnd?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blinking]);

  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((still) => alive && still && setBlinking(false))
      .catch(() => undefined);
    const stop = setTimeout(() => setBlinking(false), FIRST_FRAME_WAIT_MS + BLINK_MS);
    return () => {
      alive = false;
      clearTimeout(stop);
    };
  }, []);

  return (
    <View style={{ width, height }} accessible accessibilityRole="image" accessibilityLabel="KiezCoins">
      <Image source={film.still} style={{ width, height }} contentFit="contain" />
      {blinking ? (
        <View style={[StyleSheet.absoluteFill, { opacity: shown ? 1 : 0 }]}>
          <StartFilmVideo
            source={film.blink}
            onFirstFrame={() => setShown(true)}
            onEnd={() => setBlinking(false)}
            onError={() => setBlinking(false)}
          />
        </View>
      ) : null}
    </View>
  );
}

/** Höhe, die der Spruch unter dem Rechteck braucht (Abstand und drei Zeilen); immer mitgerechnet, damit das Rechteck gleich groß bleibt */
export const SAYING_SPACE = space[40] + 3 * (text.bodyStrong.lineHeight ?? 21);

/**
 * Spruch des Katers unter dem Standbild, fett, beim zweiten Start des Tages (Maria Arkadieff, 2026-12-28: „Für den
 * zweiten Start und ähnliche Sprüche“, „Liebevoll. Bold.“; Liste „wiederkommen“ in packages/sprache/kater-sprueche.json)
 */
export function StartSaying({ saying, width }: { saying: string; width: number }) {
  return <Text style={[sayingStyles.saying, { maxWidth: width }]}>{saying}</Text>;
}

const sayingStyles = themed(() => StyleSheet.create({
  saying: { ...text.bodyStrong, color: color.text.primary, textAlign: 'center' },
}));
