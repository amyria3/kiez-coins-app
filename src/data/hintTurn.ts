import { useEffect, useSyncExternalStore } from 'react';

import { hintInTurn, type HintName } from './hintOrder';

const wanting = new Set<HintName>();
const listeners = new Set<() => void>();
let current: HintName | null = null;

function update(): void {
  current = hintInTurn(wanting);
  listeners.forEach((l) => l());
}
function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Ob dieser Hinweis sich zeigen darf (Reihenfolge in hintOrder.ts). `wants`: Er hätte gerade etwas zu sagen. */
export function useHintTurn(name: HintName, wants: boolean): boolean {
  useEffect(() => {
    if (!wants) return;
    wanting.add(name);
    update();
    return () => {
      wanting.delete(name);
      update();
    };
  }, [name, wants]);
  const turn = useSyncExternalStore(subscribe, () => current, () => current);
  return wants && turn === name;
}
