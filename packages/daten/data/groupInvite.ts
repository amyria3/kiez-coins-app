// Einladen in eine Gruppe: Link und Text zum Teilen. Gemeinsam für KiezCoins und Kalender (Blatt E).
import { t } from '@kiezcoins/sprache/texts';

/** Adresse der Web-App. Universal Links fehlen noch, deshalb öffnet der Link die Web-App. */
export const WEB_APP_URL = 'https://app.kiezcoins.de';

/** Link, der „Gruppe beitreten“ mit vorausgefülltem Code öffnet */
export const inviteLink = (code: string) => `${WEB_APP_URL}/groups/join?code=${encodeURIComponent(code)}`;

/**
 * Text zum Teilen. Link und Code stehen je auf eigener Zeile, damit Messenger den Link antippbar machen
 * und sich der Code mit einem langen Tippen markieren lässt.
 */
export const inviteMessage = (group: { name: string; inviteCode: string }) =>
  [
    t('Ahoi, Friend! Komm in unsere Gruppe „{name}“ bei KiezCoins. Mit diesem Link trittst Du bei:', { name: group.name }),
    inviteLink(group.inviteCode),
    '',
    t('Oder in der App unter „Gruppen“ mit diesem Passcode beitreten:'),
    group.inviteCode,
  ].join('\n');
