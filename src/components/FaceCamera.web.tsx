import { createElement, useEffect } from 'react';

import { parseFacePage, type FacePageMessage } from '../data/faceExpression';
import { webBase } from '../lib/webBase';

/**
 * Kamera für den Stimmungsknopf im Browser: dieselbe Messseite `public/gesicht/` wie in der App (FaceCamera.tsx), hier
 * als iframe von derselben Adresse. Nur Nachrichten von dort zählen.
 */
export function FaceCamera({ onMessage }: { onMessage: (m: FacePageMessage) => void }) {
  useEffect(() => {
    const listen = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      const m = parseFacePage(e.data);
      if (m) onMessage(m);
    };
    window.addEventListener('message', listen);
    return () => window.removeEventListener('message', listen);
  }, [onMessage]);
  return createElement('iframe', {
    src: `${webBase()}/gesicht/`,
    allow: 'camera',
    title: 'Kamera',
    style: { width: '100%', height: '100%', border: 0, background: 'transparent', display: 'block' },
    onError: () => onMessage({ kiezGesicht: 'fehler', grund: 'laden' }),
  });
}
