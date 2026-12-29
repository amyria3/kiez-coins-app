import { useEffect, useState } from 'react';
import { Sitemap } from 'expo-router';

import { isModerator } from '../data/remote';
import { useLook } from '@kiezcoins/ui/theme/look';
import KiezCoinsNotFound from './+not-found';

/**
 * Route `_sitemap` (Daria, 2026-11-25): Expo Router legt sonst selbst eine Seite an, die jede Route der App auflistet,
 * auch Moderation und Werkzeuge. Diese Datei ersetzt sie. Moderatorinnen (Tabelle `moderators`) sehen die Liste
 * weiter, alle anderen die Seite „Seite nicht gefunden“ (`+not-found`). Die Daten hinter den Seiten schützt RLS, nicht dieser Check.
 */
export default function SitemapScreen() {
  useLook();
  const [moderator, setModerator] = useState<boolean | null>(null);
  useEffect(() => {
    isModerator()
      .catch(() => false)
      .then(setModerator);
  }, []);
  if (moderator === null) return null;
  return moderator ? <Sitemap /> : <KiezCoinsNotFound />;
}
