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

// Große Überschrift auf der Seite (Maria 26.12.2026, „ok“); `titel` bleibt für Google und den Browser-Tab
export const ueberschrift = ['Dein kostenloser Feed und Deine Seite im Kiez', 'Your free feed and your page in the neighborhood'];
export const beschreibung = [
  'Kostenlos für Cafés, Restaurants und kleine Läden: Angebote und Termine an die Nachbarschaft, derselbe Post auch auf Instagram und Facebook, eine Seite im Web mit Öffnungszeiten. Ohne Werbung.',
  'Free for cafés, restaurants and small shops: offers and events for the neighborhood, the same post on Instagram and Facebook too, a web page with opening hours. No ads.',
];

// Vorspann nach Marias Vorlage vom 26.12.2026 („Aus diesen vier Punkten mach einen Punkt“), in der Du-Form der Seite
// Einrichtungszeit statt der Download-Knöpfe (Maria 26.12.2026: „Statt dessen Schätzung: wie lange dauert die Einrichtung“).
// Minuten: Anmelden per Code 1, Schaufenster mit Name und Logo 2, E-Mail, Adresse und Öffnungszeiten 2 (Maria: „Informationen ergänzen“), Instagram 5 als optionaler Schritt am Schluss, zählt nicht mit (Maria 26.12.: „optionales an den Schluss“; vorher: 15 Minuten war „eine sehr negative Prognose“).
export const einrichtung = {
  gesamt: ['In drei Minuten eingerichtet', 'Set up in three minutes'],
  schritte: [
    { min: 1, text: ['Anmelden', 'Sign in'], was: ['Du brauchst Deine E‑Mail-Adresse, um den Bestätigungscode zu erhalten', 'you need your email address to receive the confirmation code'] },
    { min: 2, text: ['Schaufenster anlegen', 'Create your showcase'], was: ['Name und Kiez. Optional: Banner und kleines Foto als Avatar', 'name and neighborhood. Optional: banner and a small photo as avatar'] },
    { min: 2, text: ['Wichtige Infos ergänzen', 'Add key details'], was: ['Adresse, Öffnungszeiten, E‑Mail', 'address, opening hours, email'] , optional: true },
    { min: 5, text: ['Instagram verbinden, damit Deine Posts auf KiezCoins auch bei Deinen Follower:innen auf Instagram landen', 'Connect Instagram so your KiezCoins posts also reach your followers on Instagram'], was: ['Business- oder Creator-Konto', 'business or creator account'], optional: true },
  ],
  link: { text: ['Jetzt einrichten', 'Get started'], href: ['https://app.kiezcoins.de/schaufenster?neu=1&look=mono', 'https://app.kiezcoins.de/schaufenster?neu=1&look=mono&sprache=en'] },
  // Kleiner Link zur ausführlichen Seite für Betriebe (Maria 26.12.2026: „Schau Dir alle Funktionen für Betriebe an“)
  mehr: { text: ['Schau Dir alle Funktionen für Betriebe an', 'See all features for businesses'], href: ['/betriebe', '/en/betriebe'] },
};

export const vorspann = [
  'Cafés, Handwerksbetriebe, Läden und Physiotherapeut:innen stehen im Zentrum der Nachbarschaftsplattform KiezCoins: Mit ihrer Arbeit machen sie eine Nachbarschaft zu einem lebenswerten Ort. Wir haben uns gefragt, was Dir den Kontakt zu Deiner Kundschaft leichter macht, und genau das gebaut: eine <strong>kostenlose Plattform</strong> für Deinen Betrieb. Fehlt etwas? Wir rüsten nach.',
  'Cafés, craft businesses, shops and physiotherapists are at the heart of the neighborhood platform KiezCoins: with their work, they make a neighborhood a place worth living in. We asked ourselves what would make it easier for you to stay in touch with your customers, and built exactly that: a <strong>free platform</strong> for your business. Something missing? We’ll add it.',
];

export const abschnitte = [
  {
    // src/app/schaufenster/[id]/post.tsx (Post mit Bild, 30 Tage), Push an Follower:innen:
    // supabase/migrations/20261222000200_push_luecken.sql (push_on_new_post). Maria, 26.12.2026: ein Punkt statt vier.
    h: ['Angebote ankündigen', 'Announce what you offer'],
    punkte: [
      ['<strong>Ein Post für alles</strong>, was neu ist, vom Tagesangebot bis zu „Freitags und samstags private Feiern, Anfragen an hallo@…“. Er erscheint im Feed <strong>„Kiez“</strong> zuerst bei den Menschen in Deiner Nähe, und wer Deinem Schaufenster folgt, bekommt eine <strong>Mitteilung</strong>.', '<strong>One post for anything new</strong>, from the daily special to “Private parties on Fridays and Saturdays, send requests to hello@…”. It appears in the <strong>“Kiez”</strong> feed for people near you first, and everyone who follows your showcase gets a <strong>notification</strong>.'],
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
      ['Google nimmt die Seite auf, sobald sie 30 Tage öffentlich steht: Name, Adresse, Öffnungszeiten und Termine. Der Schalter „Bei Google und anderen Suchmaschinen finden lassen“ ist dafür von Anfang an an.', 'Google picks up the page once it has been public for 30 days: name, address, opening hours and events. The “Show on Google and other search engines” switch is on from the start.'],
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
      ['Leg unter <a href="https://app.kiezcoins.de/schaufenster?neu=1&look=mono">app.kiezcoins.de/schaufenster</a> Dein Schaufenster an: Name, Logo, Öffnungszeiten, Adresse.', 'Create your showcase at <a href="https://app.kiezcoins.de/schaufenster?neu=1&look=mono">app.kiezcoins.de/schaufenster</a>: name, logo, opening hours, address.'],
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
