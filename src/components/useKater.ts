import { useCallback, useEffect, useRef, useState } from 'react';

import { katerSaying, type KaterSaying } from '../data/kater';
import { katerSoundsNow } from '../data/features';
import { playKaterSound, REPLY_DELAY_MS } from '../lib/katerSound';

/**
 * Was der Kater sagt: `hallo()` und `noch()` holen einen neuen Spruch, `take` zählt mit, damit die Aktion neu startet.
 * Ohne Eingabe sagt er nach `idleMs` von selbst etwas (0: nie).
 * Tippt die Person, gurrt er zur Begrüßung, wenn die Katerlaute beim Hallo-Sagen an sind (Daria, 2026-11-30).
 * Von selbst bleibt er still.
 */
export function useKater(start: 'hallo' | 'sprueche' | null = null, idleMs = 12000) {
  const [saying, setSaying] = useState<KaterSaying | null>(() => (start ? katerSaying(start) : null));
  const [take, setTake] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const say = useCallback((list: 'hallo' | 'sprueche') => {
    setSaying(katerSaying(list));
    setTake((n) => n + 1);
  }, []);
  useEffect(() => {
    if (!idleMs) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => say('sprueche'), idleMs + Math.random() * 5000);
    return () => clearTimeout(timer.current);
  }, [take, idleMs, say]);
  const greet = (list: 'hallo' | 'sprueche') => {
    if (katerSoundsNow().hello) playKaterSound('begruessung', REPLY_DELAY_MS);
    say(list);
  };
  return { spruch: saying, take, hallo: () => greet('hallo'), noch: () => greet('sprueche') };
}
