import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { usePathname } from 'expo-router';

import { FloatingConversation } from './FloatingConversation';
import { t } from '@kiezcoins/sprache/texts';
import { useHintTurn } from '../data/hintTurn';

/**
 * Hinweis „Auf den Home-Bildschirm legen“ (Daria, 23.10.2026).
 * iOS-Safari bietet das nie von selbst an, deshalb erklärt der Kater die Handgriffe.
 * Chrome auf Android meldet `beforeinstallprompt`, dann installiert ein Knopf die App direkt.
 * Erscheint nur im Browser, nicht in der installierten App. Nach „Konversation schließen“ nie wieder.
 * Seit 2026-12-20 als schwebende Konversation oben (Maria: „alle vergleichbaren Elemente sollten sie auch nutzen“).
 */
const KEY = 'kiez-install-hint-weg';
const DELAY_MS = 4500;

type InstallEvent = Event & { prompt: () => Promise<void> };

function installed(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean };
  return nav.standalone === true || window.matchMedia?.('(display-mode: standalone)').matches === true;
}

function dismissed(): boolean {
  try {
    return window.localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export function InstallHint() {
  const [mode, setMode] = useState<'ios' | 'android' | null>(null);
  const [installEvent, setInstallEvent] = useState<InstallEvent | null>(null);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined' || installed() || dismissed()) return;
    const ua = navigator.userAgent;
    // Im Browser innerhalb von Instagram, Facebook & Co. gibt es weder „Teilen“ › „Zum Home-Bildschirm“ noch Safari.
    // Wer den Link zur Café-Seite dort öffnet, bekäme sonst eine Anleitung, die nicht geht (Prüfung 26.12.2026).
    if (/Instagram|FBAN|FBAV|FB_IAB|Line\/|TikTok|musical_ly|Snapchat|LinkedInApp/i.test(ua)) return;
    const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    let timer: ReturnType<typeof setTimeout> | undefined;
    if (ios) timer = setTimeout(() => setMode('ios'), DELAY_MS);
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as InstallEvent);
      timer = setTimeout(() => setMode('android'), DELAY_MS);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('beforeinstallprompt', onPrompt);
    };
  }, []);

  // Über den Abzeichen-Szenen bleibt der Hinweis weg, damit er die Animation nicht verdeckt (Daria, 2026-11-02)
  const pathname = usePathname();
  // Immer nur ein Hinweis zur Zeit (src/data/hintOrder.ts)
  const turn = useHintTurn('install', !!mode && !pathname.startsWith('/badge'));
  if (!turn || !mode) return null;

  const close = () => {
    try {
      window.localStorage.setItem(KEY, '1');
    } catch {}
    setMode(null);
  };

  const install = async () => {
    await installEvent?.prompt().catch(() => {});
    close();
  };

  const title = t('Lege mich auf Deinen Home-Bildschirm!');
  return (
    <FloatingConversation
      position="top"
      items={
        mode === 'ios'
          ? [{ kater: t('Tippe in Safari auf Teilen (zuerst auf „…“, falls Du es nicht siehst) und dann auf „Zum Home-Bildschirm“.'), title }]
          : [{ kater: title }, { reply: t('Installieren'), onPress: install }]
      }
      onClose={close}
    />
  );
}
