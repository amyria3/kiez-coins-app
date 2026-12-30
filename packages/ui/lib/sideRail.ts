import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Seitenleiste am Desktop ein- und ausfahren (Maria, 2026-12-29: „Ich will das einfahren können und ausfahren können“),
 * Teil der Layout-Vorlage `DesktopSide`. Das Gerät merkt sich die Wahl je App (`key`).
 */
const DURATION = 240;

/**
 * Gewählter Zustand (gemerkt unter `key`) und Umschalter. `loaded`: Der gemerkte Stand ist gelesen; bis dahin springt
 * die Leiste ohne Übergang, damit sie beim Öffnen der Seite nicht sichtbar einfährt.
 */
export function useRailChoice(key: string): [boolean, (next: boolean) => void, boolean] {
  const [railed, setRailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(key)
      .then((v) => alive && v === '1' && setRailed(true))
      .catch(() => {})
      .finally(() => alive && setLoaded(true));
    return () => {
      alive = false;
    };
  }, [key]);
  const choose = (next: boolean) => {
    setRailed(next);
    AsyncStorage.setItem(key, next ? '1' : '0').catch(() => {});
  };
  return [railed, choose, loaded];
}

/**
 * Übergang: Beim Einfahren schließt sich die offene Spalte wie eine Schublade, erst danach erscheinen Zeichen und
 * Plus. Beim Ausfahren steht der Inhalt gleich da und wird aufgedeckt. Mit „Bewegung reduzieren“ springt die Leiste.
 * Liefert die Breite und ob gerade der Inhalt der Icon-Leiste gezeigt wird.
 */
export function useRailMotion(rail: boolean, openWidth: number, railWidth: number, animate = true) {
  const width = useRef(new Animated.Value(rail ? railWidth : openWidth)).current;
  const fade = useRef(new Animated.Value(1)).current;
  const [showRail, setShowRail] = useState(rail);
  const first = useRef(true);
  useEffect(() => {
    const target = rail ? railWidth : openWidth;
    // Erster Stand (und alles, bevor der gemerkte gelesen ist) ohne Bewegung
    if (first.current || !animate) {
      first.current = false;
      width.setValue(target);
      setShowRail(rail);
      return;
    }
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduce) => {
        if (!alive) return;
        width.stopAnimation();
        if (reduce) {
          width.setValue(target);
          setShowRail(rail);
          return;
        }
        if (!rail) setShowRail(false);
        Animated.timing(width, { toValue: target, duration: DURATION, easing: Easing.inOut(Easing.cubic), useNativeDriver: false }).start(({ finished }) => {
          if (!finished || !alive || !rail) return;
          fade.setValue(0);
          setShowRail(true);
          Animated.timing(fade, { toValue: 1, duration: 160, easing: Easing.out(Easing.quad), useNativeDriver: false }).start();
        });
      });
    return () => {
      alive = false;
    };
  }, [rail, openWidth, railWidth, animate, width, fade]);
  return { width, fade, showRail };
}
