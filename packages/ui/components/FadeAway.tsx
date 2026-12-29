import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, View } from 'react-native';

/** Dauer, in der ein Teil ausblendet und der Platz darunter nachrückt */
const FADE_MS = 320;

/**
 * Blendet einen Teil aus und lässt den Platz zugehen, statt ihn hart wegzunehmen (Maria, 2026-12-21: Umschalter und
 * Kater sollen „nach einer gewissen Zeit verschwinden“). Die Höhe misst sich selbst; erst wenn das Ausblenden fertig
 * ist, fällt der Teil ganz weg. Kommt er zurück, wächst der Platz in derselben Bewegung wieder auf.
 */
export function FadeAway({ shown, children }: { shown: boolean; children: ReactNode }) {
  const value = useRef(new Animated.Value(shown ? 1 : 0)).current;
  const [mounted, setMounted] = useState(shown);
  const [height, setHeight] = useState<number | null>(null);
  useEffect(() => {
    if (shown) setMounted(true);
    const run = Animated.timing(value, { toValue: shown ? 1 : 0, duration: FADE_MS, easing: Easing.out(Easing.quad), useNativeDriver: false });
    run.start(({ finished }) => {
      if (finished && !shown) setMounted(false);
    });
    return () => run.stop();
  }, [shown, value]);
  if (!mounted) return null;
  return (
    <Animated.View style={[{ opacity: value, overflow: 'hidden' }, height !== null && { height: value.interpolate({ inputRange: [0, 1], outputRange: [0, height] }) }]}>
      <View onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>{children}</View>
    </Animated.View>
  );
}
