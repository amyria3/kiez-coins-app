import { useEffect, type ReactNode } from 'react';
// @ts-expect-error react-dom bringt hier keine Typen mit, die Web-Fassung nutzt nur createPortal
import { createPortal } from 'react-dom';
import { useIsFocused } from 'expo-router';

import { View } from 'react-native';

import { claimAside, claimDock, useAsideHost, useDockHost, usePillAnchor, usePillHost } from './desktopColumns';
import { space } from '@kiezcoins/ui/theme/tokens';
import { PILL_HEIGHT } from './FloatingPill';

/**
 * Inhalt für die rechte Spalte der Desktop-Fassung (Daria, 2026-11-28): Die Seite, die vorn ist, legt ihn dort ab.
 * Die Spalte selbst steht im Rahmen der App (DesktopFrame in DesktopNav.tsx) und ist nur ab 1200 px da.
 */
export function DesktopAside({ children }: { children: ReactNode }) {
  const host = useAsideHost();
  const focused = useIsFocused();
  // Platz in der Spalte nur, solange diese Seite vorn ist
  useEffect(() => (focused ? claimAside() : undefined), [focused]);
  if (!host || !focused) return null;
  return (createPortal as (node: ReactNode, host: HTMLElement) => ReactNode)(children, host);
}

/**
 * Inhalt für die untere Zelle der rechten Spalte (Maria, 2026-12-21): Konversationen, die sonst über dem Inhalt der
 * Spalte lagen. Solange etwas darin steht, gibt es die Zelle; neue Nachrichten rollen sie nach unten.
 */
export function DesktopDock({ children }: { children: ReactNode }) {
  const host = useDockHost();
  useEffect(() => claimDock(), []);
  useEffect(() => {
    host?.scrollTo({ top: host.scrollHeight });
  });
  if (!host) return null;
  return (createPortal as (node: ReactNode, host: HTMLElement) => ReactNode)(children, host);
}

/** Wie weit die abgelegte Pille links aus der Kante der Hauptaktion ragt: genug, dass sie sichtbar „daliegt“ */
const PILL_DROP_LEFT = space[16];
/** Abstand der Pille über der Hauptaktion */
const PILL_DROP_GAP = space[16];

/**
 * Pille mit den Einstellungen der Seite, abgelegt über „Etwas posten“ in der Seitenleiste und leicht nach links versetzt
 * (Maria, 2026-12-21: „so dass man merkt, dass es beweglich ist und da einfach ‚abgelegt‘ wurde“). Ohne Seitenleiste
 * zeigt sie nichts; die Seite legt die Pille dann selbst ab.
 */
export function DesktopPill({ children }: { children: ReactNode }) {
  const host = usePillHost();
  const anchor = usePillAnchor();
  const focused = useIsFocused();
  if (!host || !anchor || !focused || !children) return null;
  const place = { position: 'absolute' as const, left: anchor.left - PILL_DROP_LEFT, top: anchor.top - PILL_DROP_GAP - PILL_HEIGHT };
  return (createPortal as (node: ReactNode, host: HTMLElement) => ReactNode)(<View style={place} pointerEvents="box-none">{children}</View>, host);
}

/** Gibt es die Ablage über der Hauptaktion? Sonst legt die Seite ihre Pille selbst ab. */
export function useDesktopPillReady() {
  const host = usePillHost();
  const anchor = usePillAnchor();
  return !!host && !!anchor;
}
