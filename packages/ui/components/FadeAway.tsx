import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, View } from 'react-native';

/** Dauer, in der ein Teil ausblendet und der Platz darunter nachrückt */
export const FADE_MS = 320;
/** Dasselbe mit `fadeFirst`: erst die halbe Zeit ausblenden, dann die halbe Zeit zugehen */
export const FADE_FIRST_MS = 480;

/**
 * Blendet einen Teil aus und lässt den Platz zugehen, statt ihn hart wegzunehmen (Maria, 2026-12-21: Umschalter und
 * Kater sollen „nach einer gewissen Zeit verschwinden“). Die Höhe misst sich selbst; erst wenn das Ausblenden fertig
 * ist, fällt der Teil ganz weg. Kommt er zurück, wächst der Platz in derselben Bewegung wieder auf.
 *
 * Abgeschnitten wird nur während der Bewegung: Steht der Teil, darf er über seinen Rand hinaus wirken, z. B. das kurze
 * Aufleuchten einer Blase mit 104 % (`Content`, `useMessageIn`).
 *
 * `fadeFirst`: Erst ausblenden, dann den Platz zugehen lassen (und beim Kommen umgekehrt). Für Teile mit Rand, z. B.
 * Blasen einer Konversation: sonst schneidet die schrumpfende Höhe die noch sichtbare Linie ab.
 */
export function FadeAway({ shown, fadeFirst = false, children }: { shown: boolean; fadeFirst?: boolean; children: ReactNode }) {
  const value = useRef(new Animated.Value(shown ? 1 : 0)).current;
  const [mounted, setMounted] = useState(shown);
  const [height, setHeight] = useState<number | null>(null);
  const [settled, setSettled] = useState(shown);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (shown) setMounted(true);
    setSettled(false);
    const run = Animated.timing(value, {
      toValue: shown ? 1 : 0,
      duration: fadeFirst ? FADE_FIRST_MS : FADE_MS,
      easing: fadeFirst ? Easing.inOut(Easing.quad) : Easing.out(Easing.quad),
      useNativeDriver: false,
    });
    run.start(({ finished }) => {
      if (!finished) return;
      if (shown) setSettled(true);
      else setMounted(false);
    });
    return () => run.stop();
  }, [shown, value, fadeFirst]);
  if (!mounted) return null;
  return (
    <Animated.View
      style={[
        { opacity: fadeFirst ? value.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 0, 1] }) : value },
        { overflow: settled ? 'visible' : 'hidden' },
        height !== null && {
          height: value.interpolate({ inputRange: fadeFirst ? [0, 0.5, 1] : [0, 1], outputRange: fadeFirst ? [0, height, height] : [0, height] }),
        },
      ]}
    >
      <View onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>{children}</View>
    </Animated.View>
  );
}
