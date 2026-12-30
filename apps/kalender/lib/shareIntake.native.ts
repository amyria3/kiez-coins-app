import { useEffect } from 'react';
import { router } from 'expo-router';
import { useShareIntent } from 'expo-share-intent';

/**
 * Aus dem Teilen-Menü von WhatsApp, Telegram und Co. (2026-12-29): Der geteilte Text öffnet „Aus einer Nachricht“,
 * die den Termin liest und speichert. Am iPhone über die Share Extension von expo-share-intent, am Android über den
 * Intent-Filter `text/*` (app.json). Der Text bleibt im Speicher der App, er wird nirgends abgelegt.
 */
export function useShareIntake(ready: boolean): void {
  const { hasShareIntent, shareIntent, resetShareIntent } = useShareIntent({ resetOnBackground: true });
  useEffect(() => {
    if (!ready || !hasShareIntent) return;
    const text = [shareIntent.text, shareIntent.webUrl && !shareIntent.text?.includes(shareIntent.webUrl) ? shareIntent.webUrl : null].filter(Boolean).join('\n');
    resetShareIntent();
    if (text.trim()) router.push({ pathname: '/aus-nachricht', params: { text } });
  }, [ready, hasShareIntent, shareIntent, resetShareIntent]);
}
