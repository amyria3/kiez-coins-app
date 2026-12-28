// Seite /de/buffer-alternative und /en/buffer-alternative (Maria Arkadieff, 27.12.2026, Sprachanruf: KiezCoins dort
// sichtbar machen, wo Leute aus dem Social-Media-Marketing nach Werkzeugen suchen; Plan in
// /mnt/project-files/crossposting-bekannt/2026-12-27_plan-marketing.md). Drei Aufhänger: kostenlos, Weiterposten zu
// sechs Diensten, aus der eigenen KI posten. Preis: zurzeit komplett kostenlos, kein Wort über künftige Preise (Maria,
// 22.12.2026).
//
// Ein ehrlicher Vergleich: Wer „Buffer Alternative kostenlos“ sucht, findet sonst nur Listen von Wettbewerbern. Angaben
// zu Buffer von buffer.com/pricing, gelesen am 27.12.2026 (Free: „Connect up to 3 channels“, „10 scheduled posts per
// channel“, Claude- und ChatGPT-Anbindung „included“; unterstützt LinkedIn, Threads, Pinterest, Bluesky, YouTube, X,
// Google Business Profile, Instagram, Substack, Mastodon, TikTok, Facebook, kein Telegram). Bei jeder Änderung bei
// Buffer `stand` und die Angaben neu prüfen. Was KiezCoins kann: design/funktionsstand/FUNKTIONSSTAND.md.

export const stand = '2026-12-27';
export const pfad = ['/de/buffer-alternative', '/en/buffer-alternative'];
export const kurz = ['Kostenlose Buffer-Alternative', 'Free Buffer alternative'];
// Steht nicht unter „Auch in KiezCoins“ der anderen Themenseiten: Die Listen dort hat Maria am 27.12.2026 geordnet.
// Die Seite ist von /crossposting verlinkt und steht in der Sitemap.
export const nichtInListe = true;
export const mehrReihenfolge = ['crossposting', 'ki-posten', 'cafe'];
export const bild = { datei: 'crossposting.webp', alt: ['Weiterposten in KiezCoins: BlueSky, Mastodon und Instagram verbunden und eingeschaltet', 'Cross-posting in KiezCoins: Bluesky, Mastodon and Instagram connected and switched on'] };
export const kategorie = 'BusinessApplication';

export const titel = ['Kostenlose Buffer-Alternative', 'Free Buffer alternative'];
export const ueberschrift = ['Die kostenlose Buffer-Alternative für sechs Kanäle', 'The free Buffer alternative for six channels'];
export const beschreibung = [
  'KiezCoins postet kostenlos zu sechs Kanälen: BlueSky, Mastodon, Instagram, Facebook, LinkedIn und Telegram. Auch aus Claude oder ChatGPT. Ein ehrlicher Vergleich mit Buffer.',
  'KiezCoins cross-posts for free to six channels: Bluesky, Mastodon, Instagram, Facebook, LinkedIn and Telegram. From Claude or ChatGPT too. An honest comparison with Buffer.',
];

export const vorspann = [
  'KiezCoins postet einen Beitrag kostenlos zu <strong>sechs Kanälen</strong>: BlueSky, Mastodon, Instagram, Facebook, LinkedIn und Telegram. Buffer verbindet im kostenlosen Tarif drei Kanäle. Beide lassen sich aus Claude oder ChatGPT bedienen.',
  'KiezCoins cross-posts a post for free to <strong>six channels</strong>: Bluesky, Mastodon, Instagram, Facebook, LinkedIn and Telegram. Buffer’s free plan connects three channels. Both work from Claude or ChatGPT.',
];

export const abschnitte = [
  {
    // src/data/crosspost.ts (LIVE_PLATFORMS), supabase/functions/ki (MCP), src/data/legal.ts (kein Tracking);
    // Buffer: buffer.com/pricing, 27.12.2026
    h: ['Im Vergleich', 'Compared'],
    punkte: [
      ['<strong>Kostenlose Kanäle:</strong> 6 bei KiezCoins, 3 bei Buffer.', '<strong>Free channels:</strong> 6 with KiezCoins, 3 with Buffer.'],
      ['<strong>Telegram:</strong> KiezCoins postet in Kanäle und Gruppen über den KiezCoins-Bot. Buffer unterstützt Telegram nicht.', '<strong>Telegram:</strong> KiezCoins posts to channels and groups via the KiezCoins bot. Buffer does not support Telegram.'],
      ['<strong>Aus KI-Chats:</strong> Beide haben eine MCP-Schnittstelle für Claude, ChatGPT und andere KI-Chats, auch im kostenlosen Tarif. <a href="{ki-posten}">So geht es bei KiezCoins</a>.', '<strong>From AI chats:</strong> Both have an MCP server for Claude, ChatGPT and other AI chats, on the free plan too. <a href="{ki-posten}">How it works with KiezCoins</a>.'],
      ['<strong>Zurücknehmen:</strong> KiezCoins kann weitergepostete Beiträge auf allen Kanälen wieder löschen.', '<strong>Taking posts back:</strong> KiezCoins can delete cross-posted posts on every channel again.'],
      ['<strong>Ohne Werbung und ohne Tracking:</strong> KiezCoins nutzt keine fremden Analyse-Werkzeuge.', '<strong>No ads and no tracking:</strong> KiezCoins uses no third-party analytics tools.'],
    ],
  },
  {
    // Ehrlich, damit niemand enttäuscht wechselt. KiezCoins: Planen nur aus dem KI-Chat (ki, Parameter `um`;
    // Migration 20261228000100), ohne Warteschlange und Kalender,
    // ein Konto je Dienst (crosspost_accounts: user_id + platform), Tagesgrenze 10 Posts (Migration
    // 20261223001000), LinkedIn nur persönliches Profil, kein X (src/data/crosspost.ts).
    h: ['Wo Buffer weiter ist', 'Where Buffer does more'],
    punkte: [
      ['Buffer plant Posts mit Warteschlange und Kalender. KiezCoins plant einen Post auf einen Zeitpunkt, aus dem KI-Chat.', 'Buffer schedules posts with a queue and a calendar. KiezCoins schedules a post for a set time, from your AI chat.'],
      ['Buffer zeigt Auswertungen zu Reichweite und Interaktionen.', 'Buffer shows insights on reach and engagement.'],
      ['Buffer postet auch zu X, Threads, TikTok, YouTube, Pinterest und auf LinkedIn-Unternehmensseiten.', 'Buffer also posts to X, Threads, TikTok, YouTube, Pinterest and LinkedIn company pages.'],
      ['KiezCoins verbindet ein Konto je Dienst und veröffentlicht bis zu 10 Posts am Tag.', 'KiezCoins connects one account per service and publishes up to 10 posts a day.'],
    ],
  },
  {
    h: ['Für wen KiezCoins passt', 'Who KiezCoins is for'],
    punkte: [
      ['Für alle, die selbst posten und einen Beitrag sofort auf allen Kanälen haben wollen: Freiberufler:innen, Kreative, Vereine und <a href="{cafe}">kleine Läden</a>.', 'For everyone who posts themselves and wants a post on all channels right away: freelancers, creatives, clubs and <a href="{cafe}">small shops</a>.'],
      ['Für alle, die mehr als drei Kanäle kostenlos bedienen oder Telegram dabeihaben wollen.', 'For everyone who wants more than three channels for free, or Telegram among them.'],
    ],
  },
  {
    h: ['So geht es', 'How it works'],
    nummeriert: true,
    punkte: [
      ['Lade die App oder öffne <a href="https://app.kiezcoins.de">app.kiezcoins.de</a> und lege ein Konto an.', 'Get the app or open <a href="https://app.kiezcoins.de">app.kiezcoins.de</a> and create an account.'],
      ['Verbinde unter <strong>Dein Konto › Funktionen › Weiterposten</strong> Deine Dienste.', 'Connect your services under <strong>Your account › Features › Cross-posting</strong>.'],
      ['Schreib Deinen Post, wähl die Dienste und veröffentliche. Mehr dazu auf der Seite <a href="{crossposting}">Weiterposten</a>.', 'Write your post, pick the services and publish. More on the <a href="{crossposting}">cross-posting</a> page.'],
    ],
  },
];

export const fragen = [
  {
    q: ['Was kostet KiezCoins?', 'How much does KiezCoins cost?'],
    a: ['Nichts. Weiterposten ist zurzeit komplett kostenlos, ohne Werbung und ohne Tracking.', 'Nothing. Cross-posting is currently completely free, with no ads and no tracking.'],
  },
  {
    q: ['Kann KiezCoins Posts planen?', 'Can KiezCoins schedule posts?'],
    a: [
      'Ja, aus Claude oder ChatGPT. Sag zum Beispiel „Poste das morgen um 9 Uhr auf Instagram und Mastodon“. Planen geht bis zu 60 Tage voraus. Eine Warteschlange und einen Kalender wie Buffer hat KiezCoins nicht.',
      'Yes, from Claude or ChatGPT. Say for example “Post this tomorrow at 9 am to Instagram and Mastodon”. You can schedule up to 60 days ahead. KiezCoins has no queue or calendar like Buffer.',
    ],
  },
  {
    q: ['Woher stammen die Angaben zu Buffer?', 'Where does the information about Buffer come from?'],
    a: ['Von der Preisseite <a href="https://buffer.com/pricing">buffer.com/pricing</a>, Stand 27. Dezember 2026.', 'From the pricing page <a href="https://buffer.com/pricing">buffer.com/pricing</a>, as of 27 December 2026.'],
  },
];
