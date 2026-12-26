import { useEffect, useState } from 'react';
import { loadContactVeiled } from '../../data/showcase';

// Letzter bekannter Stand je Schaufenster: So blitzt beim Öffnen nichts verschwommen auf, was gleich klar dasteht
const known = new Map<string, boolean>();
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Merkt den Stand nach dem Umschalten, damit Seite und Visitenkarte ihn sofort zeigen */
export function rememberContactVeiled(showcaseId: string, on: boolean) {
  known.set(showcaseId, on);
}

/**
 * Stehen Adresse, Mail und Telefon dieses Schaufensters verschwommen da (Veiled)? Standard ja (Daria, 07.12.2026); das
 * Schaufenster kann es ausschalten (Maria Arkadieff, 26.12.2026, Migration 20261227000100). Ohne Schaufenster
 * (Personenkarte, Beispiel in der Tour) bleibt es verschwommen.
 */
export function useContactVeiled(showcaseId?: string): boolean {
  const valid = !!showcaseId && UUID.test(showcaseId);
  const [veiled, setVeiled] = useState(() => (valid ? known.get(showcaseId!) ?? true : true));
  useEffect(() => {
    if (!valid) return;
    let alive = true;
    loadContactVeiled(showcaseId!).then(
      (v) => {
        const next = v ?? true;
        known.set(showcaseId!, next);
        if (alive) setVeiled(next);
      },
      () => {},
    );
    return () => {
      alive = false;
    };
  }, [showcaseId, valid]);
  return veiled;
}
