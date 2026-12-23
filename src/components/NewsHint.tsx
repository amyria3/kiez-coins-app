import { useEffect, useState } from 'react';
import { Linking, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Application from 'expo-application';
import { router, usePathname, type Href } from 'expo-router';

import { apkDownloadUrl, offersApkUpdates } from '../data/appRelease';
import { useAuth } from '../data/auth';
import { newsFresh, olderThan } from '../data/newsLogic';
import { useStore } from '../data/store';
import { t } from '../data/texts';
import { supabase } from '../lib/supabase';
import { FloatingConversation, type ConversationItem } from './FloatingConversation';

/** Je Gerät: welche Neuigkeit schon gezeigt wurde */
const seenKey = (id: string) => `news-seen:${id}`;

type News = { id: string; title: string; body: string; url: string | null; app_version: string | null; published_at: string };

/** App Store öffnet die App-Seite direkt, ohne Ländercode (die Web-Adresse ohne Land landet im US-Store) */
const IOS_STORE = 'itms-apps://apps.apple.com/app/id6842377908';
const ANDROID_STORE = 'market://details?id=de.kiezcoins.app';

/**
 * Neue Funktion da (Maria, 2026-12-23: „benachrichtigen, wenn eine neue Funktion verfügbar ist und aktualisieren“,
 * Migration 20261223000200_neuigkeiten). Die neueste freigegebene Neuigkeit der letzten zwei Wochen erscheint einmal je
 * Gerät als Konversation mit dem Kater, oben wie der Hinweis auf eine neue Version. Braucht sie eine neuere App als die
 * installierte, steht „Aktualisieren“ darunter (iPhone: App Store, Android: neue APK bzw. Play Store); im Web ist
 * immer der neueste Stand da. Mit Link „Ansehen“. Die Mitteilung dazu verschickt die Datenbank beim Freigeben.
 * Nicht während Onboarding und Tour.
 */
export function NewsHint() {
  const { session } = useAuth();
  const { mode, profile, currentUserId } = useStore();
  const pathname = usePathname();
  const [news, setNews] = useState<News | null>(null);
  const blocked = pathname.startsWith('/onboarding') || pathname.startsWith('/tour');
  const ready = mode === 'live' && !!session && !!currentUserId && profile.onboarded && !blocked;

  useEffect(() => {
    if (!ready) return;
    let active = true;
    (async () => {
      try {
        const { data } = await supabase
          .from('app_news')
          .select('id, title, body, url, app_version, published_at')
          .not('published_at', 'is', null)
          .lte('published_at', new Date().toISOString())
          .order('published_at', { ascending: false })
          .limit(1);
        const latest = (data as News[] | null)?.[0];
        if (!latest || !newsFresh(latest.published_at) || (await AsyncStorage.getItem(seenKey(latest.id)))) return;
        if (active) setNews(latest);
      } catch {
        // kein Netz oder Tabelle noch nicht da: beim nächsten Start
      }
    })();
    return () => {
      active = false;
    };
  }, [ready]);

  if (!news) return null;
  const done = () => {
    AsyncStorage.setItem(seenKey(news.id), '1').catch(() => undefined);
    setNews(null);
  };
  const needsUpdate = Platform.OS !== 'web' && olderThan(Application.nativeApplicationVersion, news.app_version);
  const update = async () => {
    try {
      if (Platform.OS === 'ios') await Linking.openURL(IOS_STORE);
      else await Linking.openURL(offersApkUpdates() ? await apkDownloadUrl() : ANDROID_STORE);
    } catch {
      // Store ließ sich nicht öffnen: Knopf bleibt
    }
  };
  const items: ConversationItem[] = [{ kater: news.body, title: t('Neu: {titel}', { titel: news.title }) }];
  if (needsUpdate) items.push({ reply: t('Aktualisieren'), onPress: update });
  if (news.url && !needsUpdate)
    items.push({
      reply: t('Ansehen'),
      onPress: () => {
        done();
        router.push(news.url as Href);
      },
    });
  return <FloatingConversation position="top" items={items} onClose={done} />;
}
