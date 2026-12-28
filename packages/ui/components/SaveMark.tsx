import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, StyleSheet } from 'react-native';

import { t } from '@kiezcoins/sprache/texts';
import { themed, color, space, text } from '@kiezcoins/ui/theme/tokens';
import { Icon } from './icons/Icon';
import { Text } from './T';

/**
 * Live speichern (Maria Arkadieff, 2026-12-21: „Änderungen sollten möglichst live gespeichert werden“). Ein Feld
 * speichert beim Verlassen, nicht bei jedem Tastendruck: ein Schreibvorgang je geändertem Feld. Danach steht neben
 * der Beschriftung leise „Gespeichert“ mit Häkchen und blendet nach kurzer Zeit aus. Dauert das Speichern länger,
 * steht vorher „Wird gespeichert …“; bei kurzem Speichern blinkt nichts. Fehler meldet das Formular selbst, mit Grund.
 */
export type SaveState = 'saving' | 'saved' | undefined;

/** Erst nach dieser Zeit erscheint „Wird gespeichert …“, damit schnelles Speichern nicht flackert */
const SAVING_AFTER_MS = 400;
/** So lange steht „Gespeichert“ voll da, danach blendet es in FADE_MS aus */
const SAVED_MS = 2000;
const FADE_MS = 400;

/**
 * Zustand des Speicherns je Feld. `track('email', promise)` begleitet einen Schreibvorgang; `mark('email')` gibt den
 * Zustand für `TextField saveState` oder `SaveMark`. Ein Fehler (abgelehntes Versprechen oder `false`) zeigt nichts.
 */
export function useSaveMarks() {
  const [marks, setMarks] = useState<Record<string, SaveState>>({});
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>[]>>({});
  const clear = (key: string) => {
    (timers.current[key] ?? []).forEach(clearTimeout);
    timers.current[key] = [];
  };
  const set = (key: string, state: SaveState) => setMarks((all) => ({ ...all, [key]: state }));
  useEffect(() => () => Object.keys(timers.current).forEach(clear), []);
  const track = useCallback(<T,>(key: string, work: Promise<T>): Promise<T> => {
    clear(key);
    set(key, undefined);
    timers.current[key].push(setTimeout(() => set(key, 'saving'), SAVING_AFTER_MS));
    work.then(
      (result) => {
        clear(key);
        if ((result as unknown) === false) return set(key, undefined);
        set(key, 'saved');
        AccessibilityInfo.announceForAccessibility(t('Gespeichert'));
        timers.current[key].push(setTimeout(() => set(key, undefined), SAVED_MS + FADE_MS));
      },
      () => {
        clear(key);
        set(key, undefined);
      },
    );
    return work;
  }, []);
  const mark = useCallback((key: string) => marks[key], [marks]);
  return { track, mark };
}

/** „Gespeichert ✓“ bzw. „Wird gespeichert …“ in der Größe der Beschriftung, rechts neben ihr */
export function SaveMark({ state }: { state: SaveState }) {
  const opacity = useRef(new Animated.Value(0)).current;
  const [shown, setShown] = useState<SaveState>(state);
  useEffect(() => {
    if (state) {
      setShown(state);
      opacity.stopAnimation();
      opacity.setValue(1);
      if (state !== 'saved') return;
      const fade = Animated.timing(opacity, { toValue: 0, delay: SAVED_MS, duration: FADE_MS, useNativeDriver: true });
      fade.start();
      return () => fade.stop();
    }
    opacity.setValue(0);
  }, [state, opacity]);
  if (!shown) return null;
  return (
    <Animated.View style={[styles.mark, { opacity }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {shown === 'saved' ? <Icon name="check" size={12} color={color.text.secondary} /> : null}
      <Text style={styles.text}>{shown === 'saved' ? t('Gespeichert') : t('Wird gespeichert …')}</Text>
    </Animated.View>
  );
}

const styles = themed(() => StyleSheet.create({
  mark: { flexDirection: 'row', alignItems: 'center', gap: space[4] },
  text: { ...text.caption, color: color.text.secondary },
}));

/**
 * Speichert live, ohne eigene Darstellung: nach jedem neuen `tick` (nach dem Rendern, also mit dem frischen Stand des
 * Formulars) und einmal beim Verlassen der Seite (`leaving`). Die Vorgänge laufen nacheinander, damit ein älterer
 * Stand keinen neueren überschreibt.
 */
export function LiveSave({ tick, persist }: { tick: number; persist: (how: { leaving: boolean }) => Promise<void> }) {
  const latest = useRef(persist);
  useEffect(() => {
    latest.current = persist;
  });
  const queue = useRef<Promise<void>>(Promise.resolve());
  const run = useCallback((leaving: boolean) => {
    queue.current = queue.current.then(() => latest.current({ leaving })).catch(() => {});
  }, []);
  useEffect(() => {
    if (tick) run(false);
  }, [tick, run]);
  useEffect(() => () => run(true), [run]);
  return null;
}
