// Seite /de/nachbarschafts-app und /en/neighborhood-app (Maria Arkadieff, 22.12.2026). Suchbegriffe laut Ahrefs:
// „neighborhood app“ USA über 10.000 im Monat; „nachbarschafts app“ Deutschland unter 100, „kiez“ und „nachbarschaft“
// je über 1.000. „nachbarschaftshilfe“ (über 10.000) meint meist den Entlastungsbetrag der Pflegekasse und ist
// darum bewusst kein Ziel dieser Seite.

export const stand = '2026-12-22';
export const pfad = ['/de/nachbarschafts-app', '/en/neighborhood-app'];
export const kurz = ['Nachbarschafts-App', 'Neighborhood app'];
// Bildschirm aus der App (Web-App mit Beispieldaten, 22.12.2026), Datei scripts/site/bildschirme/nachbarschaft.webp
export const bild = { datei: 'nachbarschaft.webp', alt: ['Feed „Kiez“ in KiezCoins mit einem Post vom Müllsammeln auf dem Tempelhofer Feld', 'The “Kiez” feed in KiezCoins with a post about a litter pick on Tempelhofer Feld'] };
export const kategorie = 'SocialNetworkingApplication';

export const titel = ['Die Nachbarschafts-App für Deinen Kiez', 'The neighborhood app for where you live'];

export const beschreibung = [
  'Kostenlose Nachbarschafts-App: Posts und Termine aus Deinem Kiez, Gruppen bis 27 Leute, kleine Challenges und die Läden um die Ecke. Ohne Werbung, Daten in der EU.',
  'Free neighborhood app: posts and events from your area, groups of up to 27 people, small challenges and the shops around the corner. No ads, data stored in the EU.',
];

export const vorspann = [
  'KiezCoins ist eine kostenlose <strong>Nachbarschafts-App</strong>: Du siehst, was in Deinem Kiez los ist, nach Nähe und Zeit sortiert, teilst Posts und Termine und verteilst kleine Aufgaben an Menschen in der Nähe. Ohne Werbung, Daten in der EU.',
  'KiezCoins is a free <strong>neighborhood app</strong>: you see what’s happening near you, sorted by distance and time, share posts and events and hand out small tasks to people nearby. No ads, data stored in the EU.',
];

export const abschnitte = [
  {
    // scripts/site/faq.mjs „Was ist KiezCoins?“ (Feed nach Nähe und Zeit), src/data/groups.ts (27, 10)
    h: ['Was sie kann', 'What it does'],
    punkte: [
      ['<strong>Feed nach Nähe und Zeit</strong>: Posts und Termine aus Deinem Kiez zuerst.', '<strong>Feed by distance and time</strong>: posts and events from your area first.'],
      ['<strong>Gruppen</strong> bis 27 Leute, für Hausgemeinschaft, Verein oder Freundeskreis. Jede neue Gruppe ist erst einmal nur für ihre Mitglieder sichtbar.', '<strong>Groups</strong> of up to 27 people, for your building, club or friends. Every new group starts out visible to its members only.'],
      ['<strong>Schaufenster</strong> für Läden, Cafés und Vereine, mit Posts, Terminen und Öffnungszeiten.', '<strong>Showcases</strong> for shops, cafés and clubs, with posts, events and opening hours.'],
      ['<strong>Rätsel</strong> und eigene Sticker auf Fotos.', '<strong>Riddles</strong> and your own stickers on photos.'],
    ],
  },
  {
    // src/data/coins.ts (5 bis 50 € je Platz, höchstens 10 Personen, keine Zahlung in der App, Edensteine in Gruppen)
    h: ['Challenges', 'Challenges'],
    punkte: [
      ['Stell eine <strong>We-Challenge</strong>: eine kleine Aufgabe, die jemand aus der Nachbarschaft übernimmt, etwa Blumen gießen oder Kisten tragen.', 'Post a <strong>We-Challenge</strong>: a small task someone nearby takes on, like watering plants or carrying boxes.'],
      ['Im Kiez mit <strong>Coins</strong>, 5 bis 50 € je Platz. Bezahlt wird direkt, per IBAN oder PayPal, nicht über die App.', 'In your area with <strong>Coins</strong>, €5 to €50 per place. Payment goes directly, by IBAN or PayPal, not through the app.'],
      ['In Gruppen gibt es statt Geld <strong>Edensteine</strong>.', 'In groups, you get <strong>Eden stones</strong> instead of money.'],
    ],
  },
  {
    h: ['So geht es', 'How it works'],
    nummeriert: true,
    punkte: [
      ['Lade die App oder öffne <a href="https://app.kiezcoins.de">app.kiezcoins.de</a>. Im Browser geht es auch ohne Konto.', 'Get the app or open <a href="https://app.kiezcoins.de">app.kiezcoins.de</a>. In the browser you can try it without an account.'],
      ['Melde Dich mit Deiner E-Mail-Adresse an. Du bekommst einen Code, kein Passwort.', 'Sign in with your email address. You get a code, no password.'],
      ['Gründe eine Gruppe oder schau, was im Kiez los ist.', 'Start a group or see what’s going on nearby.'],
    ],
  },
];

export const fragen = [
  {
    q: ['Ist die Nachbarschafts-App kostenlos?', 'Is the neighborhood app free?'],
    a: ['Ja, ohne Werbung und ohne Tracking. Wir verkaufen Deine Daten nicht. Wie sich KiezCoins später trägt, steht in der <a href="/finanzierung">ganzen Rechnung</a>.', 'Yes, with no ads and no tracking. We don’t sell your data. How KiezCoins will pay for itself is set out in the <a href="/en/finanzierung">full calculation</a>.'],
  },
  {
    q: ['Wer sieht, was ich poste?', 'Who sees what I post?'],
    a: ['Das wählst Du bei jedem Post: nur Du, eine Gruppe, Dein Kiez oder alle. Alles Weitere in den <a href="/de/faq">Fragen und Antworten</a>.', 'You choose for every post: only you, a group, your neighbourhood or everyone. More in the <a href="/en/faq">questions and answers</a>.'],
  },
  {
    q: ['Kann ich meine Posts auch auf Instagram & Co. teilen?', 'Can I share my posts on Instagram and elsewhere?'],
    a: ['Ja, mit einem Tippen zu BlueSky, Mastodon, Instagram, Facebook, LinkedIn und Telegram. Mehr beim <a href="{crossposting}">Weiterposten</a>.', 'Yes, with one tap to Bluesky, Mastodon, Instagram, Facebook, LinkedIn and Telegram. More on <a href="{crossposting}">cross-posting</a>.'],
  },
];
