import { useEffect, type ReactNode } from 'react';
// @ts-expect-error react-dom bringt hier keine Typen mit, die Web-Fassung nutzt nur createPortal
import { createPortal } from 'react-dom';
import { useIsFocused } from 'expo-router';

import { claimAside, claimDock, useAsideHost, useDockHost } from './DesktopNav';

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
