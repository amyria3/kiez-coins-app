import type { ReactNode } from 'react';

/**
 * Inhalt für die rechte Spalte der Desktop-Fassung (Daria, 2026-11-28). In der App gibt es die Spalte nicht, dort
 * zeigt diese Komponente nichts. Im Browser: DesktopAside.web.tsx.
 */
export function DesktopAside(_props: { children: ReactNode }) {
  return null;
}

/** Untere Zelle der rechten Spalte: In der App gibt es sie nicht. Im Browser: DesktopAside.web.tsx. */
export function DesktopDock(_props: { children: ReactNode }) {
  return null;
}

/** Abgelegte Pille über der Hauptaktion der Seitenleiste: In der App gibt es sie nicht. Im Browser: DesktopAside.web.tsx. */
export function DesktopPill(_props: { children: ReactNode }) {
  return null;
}

export function useDesktopPillReady() {
  return false;
}
