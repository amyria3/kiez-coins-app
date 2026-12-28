import { useEffect, useState } from 'react';
import { AppState, Linking } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { t } from '@kiezcoins/sprache/texts';

import { apkDownloadUrl, fetchRelease, installedVersionCode, offersApkUpdates } from '../data/appRelease';
import { useAuth } from '../data/auth';
import { useStore } from '../data/store';
import { FloatingConversation } from './FloatingConversation';
import { useHintTurn } from '../data/hintTurn';

/**
 * Hinweis „Neue Version da“ in der Android-App (Daria, 2026-10-25).
 * Erscheint, wenn im Bucket `downloads` eine neuere APK liegt als die installierte. Der Knopf lädt sie herunter,
 * Android installiert sie über die alte, die Daten bleiben. „Schließen“ blendet den Hinweis für einen Tag aus.
 * Ist die installierte APK älter als `min_version_code`, deckt der Hinweis die App ab und lässt sich nicht schließen.
 * Seit 2026-12-20 als schwebende Konversation oben, bei Pflicht bildschirmfüllend ohne „Konversation schließen“
 * (Maria: „alle vergleichbaren Elemente sollten sie auch nutzen“).
 * Prüft beim Start und jedes Mal, wenn die App wieder nach vorn kommt. In der Store-Version nie (`offersApkUpdates`).
 */
const KEY = 'kiez-update-hint-weg';
const DAY_MS = 24 * 60 * 60 * 1000;

type Hint = { latest: number; required: boolean };

async function dismissedFor(latest: number): Promise<boolean> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const saved = raw ? (JSON.parse(raw) as { version: number; at: number }) : null;
    return !!saved && saved.version === latest && Date.now() - saved.at < DAY_MS;
  } catch {
    return false;
  }
}

export function UpdateHint() {
  const { session } = useAuth();
  const { mode } = useStore();
  const installed = installedVersionCode();
  const live = mode === 'live' && !!session && installed !== null && offersApkUpdates();
  const [hint, setHint] = useState<Hint | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!live || installed === null) return;
    let running = false;
    const check = async () => {
      if (running) return;
      running = true;
      try {
        const { latest, min } = await fetchRelease();
        if (latest === null || latest <= installed) return setHint(null);
        const required = min !== null && installed < min;
        if (!required && (await dismissedFor(latest))) return;
        setHint({ latest, required });
      } catch {
        // kein Netz: beim nächsten Mal
      } finally {
        running = false;
      }
    };
    check();
    const sub = AppState.addEventListener('change', (state) => state === 'active' && check());
    return () => sub.remove();
  }, [live, installed]);

  // Immer nur ein Hinweis zur Zeit (src/data/hintOrder.ts)
  const turn = useHintTurn('update', !!hint);
  if (!turn || !hint) return null;

  const close = () => {
    AsyncStorage.setItem(KEY, JSON.stringify({ version: hint.latest, at: Date.now() })).catch(() => {});
    setHint(null);
  };

  const download = async () => {
    setBusy(true);
    try {
      await Linking.openURL(await apkDownloadUrl());
    } catch {
      // Browser ließ sich nicht öffnen: Knopf bleibt, die Person versucht es noch einmal
    } finally {
      setBusy(false);
    }
  };

  return (
    <FloatingConversation
      position={hint.required ? 'cover' : 'top'}
      closable={!hint.required}
      items={[
        {
          kater: t('Lade sie herunter und installiere sie über die alte. Deine Daten bleiben.'),
          title: hint.required ? t('Diese Version ist leider zu alt.') : t('Jo, meine Friends haben eine neue Version für Dich!'),
        },
        { reply: t('Herunterladen'), onPress: download, sent: busy },
      ]}
      onClose={close}
    />
  );
}
