// Seite /de/cafes-und-laeden und /en/cafes-and-shops (Maria Arkadieff, 26.12.2026): kurz und knapp, was Cafés,
// Restaurants und kleine Läden von KiezCoins haben. Maria: „Wir haben die Visitenkarte, das ist klasse. Aber das braucht
// ein Café eher selten.“ Darum steht die Digitale Visitenkarte hier nur in den Fragen. Dazu ihre Punkte vom selben Tag:
// Weiterposten als Werbung, Instagram ausdrücklich, und Ankündigungen aller Art („ab jetzt private Feiern, bucht uns an
// den und den Tagen unter der und der E-Mail“), nicht nur Tagesangebote. Preis: zurzeit komplett kostenlos, kein Wort
// über künftige Preise (Maria, 22.12.2026). Belege stehen an jedem Abschnitt; was die App kann, laut
// design/funktionsstand/FUNKTIONSSTAND.md. Rätsel und Challenges stehen nicht hier: Ein Schaufenster postet nur Posts
// mit Bild und Termine (src/app/schaufenster/[id]/post.tsx, termin.tsx).

export const stand = '2026-12-26';
// Auffindbar für Suchmaschinen und in der Sitemap (Maria, 26.12.2026: „Ja, unbedingt“).
export const pfad = ['/de/cafes-und-laeden', '/en/cafes-and-shops'];
export const kurz = ['Für Cafés und kleine Läden', 'For cafés and small shops'];
// Öffentliche Seite eines Schaufensters (api/s.mjs) mit Beispieldaten „Café Kiezliebe“, am Handy, 26.12.2026.
// Datei scripts/site/bildschirme/cafe.webp. Fotos von Unsplash (Unsplash-Lizenz, ohne Namensnennung), Bildadressen auf
// images.unsplash.com: Titelbild photo-1453614512568-c4024d13c247, Post photo-1554118811-1e0d58224f24, Suppe
// photo-1476718406336-bb5a9690ee2a, Lesung photo-1521017432531-fbd92d768814, Logo photo-1509042239860-f550ce710b93.
export const bild = {
  datei: 'cafe.webp',
  alt: [
    'Seite des Café Kiezliebe im Web: ein Post „Ab Januar: private Feiern“ mit Foto vom Gastraum und Mail-Adresse für Anfragen, darunter der Termin „Mittagstisch: Kürbissuppe“ mit Foto',
    'Café Kiezliebe’s page on the web: a post “From January: private parties” with a photo of the café and an email address for requests, below it the event “Lunch special: pumpkin soup” with a photo',
  ],
};
export const kategorie = 'BusinessApplication';

export const titel = ['Die App für Cafés und kleine Läden', 'The app for cafés and small shops'];

export const beschreibung = [
  'Kostenlos für Cafés, Restaurants und kleine Läden: Angebote und Termine an die Nachbarschaft, derselbe Post auch auf Instagram und Facebook, eine Seite im Web mit Öffnungszeiten. Ohne Werbung.',
  'Free for cafés, restaurants and small shops: offers and events for the neighborhood, the same post on Instagram and Facebook too, a web page with opening hours. No ads.',
];

export const vorspann = [
  'Mit einem <strong>Schaufenster</strong> in KiezCoins erfährt die Nachbarschaft, was es bei Dir gibt: Tagesangebot, Mittagstisch, Lesung oder „ab Januar private Feiern“. Ein Post erscheint im Kiez, bei Deinen Follower:innen und auf Wunsch auch auf <strong>Instagram</strong>. Zurzeit komplett kostenlos, ohne Werbung.',
  'With a <strong>showcase</strong> in KiezCoins, the neighborhood finds out what you have to offer: daily special, lunch menu, a reading or “private parties from January”. A post appears in the neighborhood feed, with your followers and, if you like, on <strong>Instagram</strong> too. Completely free at the moment, no ads.',
];

export const abschnitte = [
  {
    // src/app/schaufenster/[id]/post.tsx (Post mit Bild, 30 Tage), Push an Follower:innen und Fragen an die Person, die
    // gepostet hat: supabase/migrations/20261222000200_push_luecken.sql (push_on_new_post, push_on_comment)
    h: ['Angebote ankündigen', 'Announce what you offer'],
    punkte: [
      ['<strong>Ein Post für alles</strong>, was neu ist: das Tagesangebot, geänderte Öffnungszeiten oder „Freitags und samstags private Feiern, Anfragen an hallo@…“.', '<strong>One post for anything new</strong>: the daily special, changed opening hours or “Private parties on Fridays and Saturdays, send requests to hello@…”.'],
      ['Posts erscheinen im Feed <strong>„Kiez“</strong>, der nach Nähe und Zeit sortiert. So sehen ihn zuerst die Menschen in Deiner Nähe.', 'Posts appear in the <strong>“Kiez”</strong> feed, sorted by distance and time. People near you see them first.'],
      ['Wer Deinem Schaufenster folgt, bekommt bei jedem neuen Post und Termin eine <strong>Mitteilung</strong>.', 'People who follow your showcase get a <strong>notification</strong> for every new post and event.'],
      ['Fragen unter einem Post kommen als Mitteilung bei der Person an, die ihn gepostet hat.', 'Questions under a post reach the person who posted it as a notification.'],
    ],
  },
  {
    // src/data/crosspost.ts (Live-Dienste, nur „Demokratisch“ zu allen), scripts/site/crossposting.mjs
    h: ['Auch auf Instagram & Co.', 'On Instagram & co. too'],
    punkte: [
      ['Derselbe Post geht auf Wunsch auch zu <strong>Instagram, Facebook, Telegram, BlueSky, Mastodon und LinkedIn</strong>, Termine ebenso. Einmal schreiben genügt.', 'The same post can also go to <strong>Instagram, Facebook, Telegram, Bluesky, Mastodon and LinkedIn</strong>, and so can events. Writing it once is enough.'],
      ['Das <a href="{crossposting}">Weiterposten</a> ist zurzeit komplett kostenlos, ohne Werbung.', '<a href="{crossposting}">Cross-posting</a> is completely free at the moment, with no ads.'],
      ['Zu allen Diensten geht es aus Schaufenstern auf der Stufe „Demokratisch“, die alle sehen. Aus den anderen Stufen geht es nur zu Telegram.', 'To all services from showcases set to “Democratic”, which everyone can see. From the other levels, only to Telegram.'],
      ['Für Instagram braucht es ein Business- oder Creator-Konto. Anleitungen in der App führen Schritt für Schritt durch die Verbindung.', 'Instagram needs a business or creator account. Guides in the app walk you through connecting it step by step.'],
    ],
  },
  {
    // scripts/site/betriebe.mjs (termin, kalender), supabase/migrations/20261222000800_push_luecken_2.sql (Termin neu,
    // abgesagt, verschoben)
    h: ['Termine im Kalender Deiner Gäste', 'Events in your guests’ calendars'],
    punkte: [
      ['Mittagstisch, Konzert oder Flohmarkt stehen im Schaufenster, in der App und im Web.', 'Lunch menu, concert or flea market appear in your showcase, in the app and on the web.'],
      ['Mit dem <strong>Kalender-Abo</strong> erscheint jeder neue Termin von selbst im Kalender Deiner Gäste.', 'With the <strong>calendar subscription</strong>, every new event shows up in your guests’ calendars by itself.'],
      ['Wird ein Termin abgesagt oder verschoben, bekommt eine Mitteilung, wer ihn gespeichert hat.', 'If an event is cancelled or moved, everyone who saved it gets a notification.'],
    ],
  },
  {
    // api/s.mjs (Öffnungszeiten, Adresse mit Karte und Anfahrt, Kontakt, Buchung, Zahlungslinks, JSON-LD für Google),
    // src/data/paymentLinks.mjs
    h: ['Eine Seite im Web', 'A page on the web'],
    punkte: [
      ['Dein Schaufenster hat eine eigene Adresse wie <strong>kiezcoins.de/s/cafe-kiezliebe</strong>, mit Öffnungszeiten, Adresse, Karte und Anfahrt, Kontakt und Posts. Eine eigene Webseite braucht es dafür nicht.', 'Your showcase gets its own address like <strong>kiezcoins.de/s/cafe-kiezliebe</strong>, with opening hours, address, map and directions, contact details and posts. You don’t need a website of your own.'],
      ['Google liest diese Seite: Name, Adresse, Öffnungszeiten und Termine.', 'Google reads this page: name, address, opening hours and events.'],
      ['Ein Link zur <strong>Buchung</strong>, etwa über Cal.com, und bis zu 10 <strong>Zahlungslinks</strong> von Stripe, SumUp oder PayPal, zum Beispiel für Gutscheine. Das Geld geht direkt an Dich.', 'A <strong>booking</strong> link, for example via Cal.com, and up to 10 <strong>payment links</strong> from Stripe, SumUp or PayPal, for gift vouchers for instance. The money goes straight to you.'],
    ],
  },
  {
    // scripts/site/betriebe.mjs (team), supabase/migrations/20261123000100_schaufenster_zahlen.sql (showcase_summary)
    h: ['Mit dem ganzen Team', 'With your whole team'],
    punkte: [
      ['Auch die Aushilfe kann das Tagesangebot posten. Wer aus dem Team posten darf, steht in den Einstellungen des Schaufensters.', 'Your part-time staff can post the daily special too. Who on the team can post is set in the showcase settings.'],
      ['Die <strong>Statistik</strong> zeigt Aufrufe Deiner Seite und neue Follower:innen der letzten 30 Tage.', 'The <strong>statistics</strong> show views of your page and new followers for the last 30 days.'],
    ],
  },
  {
    h: ['So geht es', 'How it works'],
    nummeriert: true,
    punkte: [
      ['Lade die App oder öffne <a href="https://app.kiezcoins.de">app.kiezcoins.de</a>. Die Anmeldung geht mit Deiner E-Mail-Adresse und einem Code, ohne Passwort.', 'Get the app or open <a href="https://app.kiezcoins.de">app.kiezcoins.de</a>. You sign in with your email address and a code, no password.'],
      ['Leg unter <a href="https://app.kiezcoins.de/schaufenster">app.kiezcoins.de/schaufenster</a> Dein Schaufenster an: Name, Logo, Öffnungszeiten, Adresse.', 'Create your showcase at <a href="https://app.kiezcoins.de/schaufenster">app.kiezcoins.de/schaufenster</a>: name, logo, opening hours, address.'],
      ['Poste Dein erstes Angebot. Unter <strong>Dein Konto › Funktionen</strong> verbindest Du Instagram und die anderen Dienste.', 'Post your first offer. Under <strong>Your account › Features</strong> you connect Instagram and the other services.'],
    ],
  },
];

export const fragen = [
  {
    q: ['Was kostet das?', 'How much does it cost?'],
    a: ['Nichts. KiezCoins ist zurzeit komplett kostenlos, auch das Schaufenster und das Weiterposten, ohne Werbung.', 'Nothing. KiezCoins is completely free at the moment, including the showcase and cross-posting, with no ads.'],
  },
  {
    q: ['Wo sehe ich alle Funktionen für Betriebe?', 'Where can I see all features for businesses?'],
    a: ['Auf der Seite <a href="/betriebe">KiezCoins für kleine Betriebe</a>, mit Einrichtungszeit und einem klickbaren Ablauf je Funktion.', 'On the page <a href="/en/betriebe">KiezCoins for small businesses</a>, with setup time and a clickable walkthrough for each feature.'],
  },
  {
    q: ['Gibt es auch eine Digitale Visitenkarte?', 'Is there a digital business card too?'],
    a: ['Ja, sie gehört zum Schaufenster und lässt sich als Link oder QR-Code weitergeben. Mehr dazu unter <a href="{visitenkarte}">Digitale Visitenkarte</a>.', 'Yes, it comes with the showcase and can be shared as a link or QR code. More under <a href="{visitenkarte}">Digital business card</a>.'],
  },
];
