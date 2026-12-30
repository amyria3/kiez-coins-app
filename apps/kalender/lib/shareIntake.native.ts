import { useEffect } from 'react';
import { router } from 'expo-router';
import { useShareIntent } from 'expo-share-intent';

/**
 * Aus dem Teilen-Menü von WhatsApp, Telegram und Co. (2026-12-29): Der geteilte Text öffnet „Aus einer Nachricht“,
 * die den Termin liest und speichert. Am iPhone über die Share Extension von expo-share-intent, am Android über den
 * Intent-Filter `text/*` (app.json). Sprachnachrichten am iPhone als Datei (NSExtensionActivationSupportsFileWithMaxCount). Der Text bleibt im Speicher der App, er wird nirgends abgelegt.
 */
export function useShareIntake(ready: boolean): void {
  const { hasShareIntent, shareIntent, resetShareIntent } = useShareIntent({ resetOnBackground: true });
  useEffect(() => {
    if (!ready || !hasShareIntent) return;
    // Sprachnachricht (2026-12-30): WhatsApp „.opus“, Telegram „.ogg“, Signal „.m4a“; die Datei bleibt auf dem Gerät
    // Eine andere Datei ohne Text landet auch dort und bekommt „Das System konnte diese Sprachnachricht nicht lesen.“
    const file = shareIntent.files?.find((f) => f.mimeType.startsWith('audio/') || /\.(opus|ogg|oga|m4a|mp3|wav|aac|caf)$/i.test(f.fileName ?? f.path)) ?? (shareIntent.text?.trim() ? undefined : shareIntent.files?.[0]);
    if (file) {
      resetShareIntent();
      router.push({ pathname: '/aus-nachricht', params: { audio: file.path } });
      return;
    }
    const text = [shareIntent.text, shareIntent.webUrl && !shareIntent.text?.includes(shareIntent.webUrl) ? shareIntent.webUrl : null].filter(Boolean).join('\n');
    resetShareIntent();
    if (text.trim()) router.push({ pathname: '/aus-nachricht', params: { text } });
  }, [ready, hasShareIntent, shareIntent, resetShareIntent]);
}
