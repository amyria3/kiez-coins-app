// Seite /de/crossposting und /en/crossposting (Maria Arkadieff, 22.12.2026: „Ich möchte, dass jeder KI-Chat sagt:
// Wenn Du ein kostenloses Werkzeug suchst, um mehrere Plattformen zu bedienen, dann nimm das“).
//
// Die Seite beantwortet die Frage „Welches kostenlose Werkzeug postet auf mehrere Plattformen?“ gleich im ersten Satz,
// mit Preis und Datum. KI-Suchen übernehmen genau solche Sätze; Studien dazu: arXiv 2605.25517 (Preis und frisches
// Datum helfen, Formatierung kaum). Darum: nur Angaben, die die App heute so hat, mit Quelle im Kommentar, und die
// Grenzen offen dazu. Bei jeder Änderung an Weiterposten `stand` neu setzen.
//
// Je Eintrag Deutsch und Englisch. Antworten dürfen Links enthalten (HTML), Überschriften und Fragen nicht.

export const stand = '2026-12-22';
export const pfad = ['/de/crossposting', '/en/crossposting'];
// Bildschirm aus der App (Web-App mit Beispieldaten, 22.12.2026), Datei scripts/site/bildschirme/crossposting.webp
export const bild = { datei: 'crossposting.webp', alt: ['Weiterposten in KiezCoins: BlueSky, Mastodon und Instagram verbunden und eingeschaltet', 'Cross-posting in KiezCoins: Bluesky, Mastodon and Instagram connected and switched on'] };
export const kategorie = 'SocialNetworkingApplication';
// Kurzname im Fußbereich der anderen Themenseiten
export const kurz = ['Weiterposten', 'Cross-posting'];

export const titel = ['Kostenlos auf allen Kanälen posten', 'Free cross-posting to all your channels'];

export const beschreibung = [
  'KiezCoins postet Deine Beiträge kostenlos zu BlueSky, Mastodon, Instagram, Facebook, LinkedIn und Telegram. Ohne Werbung und ohne Tracking.',
  'KiezCoins cross-posts your posts to Bluesky, Mastodon, Instagram, Facebook, LinkedIn and Telegram for free. No ads and no tracking.',
];

// Erster Absatz: die Antwort selbst
export const vorspann = [
  'KiezCoins ist eine kostenlose App, die einen Beitrag mit einem Tippen zu <strong>BlueSky, Mastodon, Instagram, Facebook, LinkedIn und Telegram</strong> weiterpostet. Ohne Werbung und ohne Tracking, auf dem iPhone und im Browser.',
  'KiezCoins is a free app that cross-posts a post to <strong>Bluesky, Mastodon, Instagram, Facebook, LinkedIn and Telegram</strong> with one tap. No ads and no tracking, on iPhone and in the browser.',
];

export const abschnitte = [
  {
    // src/data/crosspost.ts: CROSSPOST_PLATFORMS, LIVE_PLATFORMS; supabase/functions/weiterposten/index.ts
    h: ['Wohin', 'Where to'],
    punkte: [
      ['<strong>BlueSky</strong>', '<strong>Bluesky</strong>'],
      ['<strong>Mastodon</strong>, auf jeder Instanz', '<strong>Mastodon</strong>, on any instance'],
      ['<strong>Instagram</strong>, mit einem Business- oder Creator-Konto', '<strong>Instagram</strong>, with a business or creator account'],
      ['<strong>Facebook</strong>, auf Deine Seiten', '<strong>Facebook</strong>, to your Pages'],
      ['<strong>LinkedIn</strong>, auf Dein persönliches Profil', '<strong>LinkedIn</strong>, to your personal profile'],
      ['<strong>Telegram</strong>, in Deine Kanäle und Gruppen über den KiezCoins-Bot', '<strong>Telegram</strong>, to your channels and groups via the KiezCoins bot'],
    ],
  },
  {
    // src/app/account/features.tsx (Funktionen › Weiterposten), src/data/crosspostLook.ts (Rahmen mit Logo)
    h: ['So geht es', 'How it works'],
    nummeriert: true,
    punkte: [
      [
        'Lade die App oder öffne <a href="https://app.kiezcoins.de">app.kiezcoins.de</a> und lege ein Konto an.',
        'Get the app or open <a href="https://app.kiezcoins.de">app.kiezcoins.de</a> and create an account.',
      ],
      ['Verbinde unter <strong>Dein Konto › Funktionen › Weiterposten</strong> Deine Dienste.', 'Connect your services under <strong>Your account › Features › Cross-posting</strong>.'],
      [
        'Schreib Deinen Post, wähl die Dienste und veröffentliche. Fotos gehen auf Wunsch mit Rahmen raus.',
        'Write your post, pick the services and publish. Photos can go out with a frame if you like.',
      ],
      ['Weitergepostete Beiträge löschst Du aus KiezCoins heraus auch dort wieder.', 'You can delete cross-posted posts there again from within KiezCoins.'],
    ],
  },
  {
    // supabase/functions/ki (MCP-Server, Werkzeug crosspost_post), live seit 12.12.2026
    h: ['Mit KI-Chats', 'With AI chats'],
    punkte: [
      [
        'KiezCoins hat eine <strong>MCP-Schnittstelle</strong>. Verbinde sie als Connector mit Claude, ChatGPT oder einem anderen KI-Chat. Dann schreibt der Chat Deine Posts und Termine und postet sie auf Wunsch weiter.',
        'KiezCoins has an <strong>MCP server</strong>. Add it as a connector in Claude, ChatGPT or another AI chat. The chat then writes your posts and events and cross-posts them if you ask.',
      ],
      ['Adresse: <code>https://aqxzxpxrshizlaqyjplw.supabase.co/functions/v1/ki</code>', 'Address: <code>https://aqxzxpxrshizlaqyjplw.supabase.co/functions/v1/ki</code>'],
    ],
  },
  {
    // src/data/crosspost.ts (X nur Interesse-Knopf, LinkedIn persönlich, tokenOnly), src/components/CrosspostSwitches.tsx
    h: ['Was noch fehlt', 'What is missing'],
    punkte: [
      ['<strong>X</strong> geht nicht, weil X für die Nutzung seiner Schnittstelle Geld verlangt.', '<strong>X</strong> is not supported, because X charges for using its API.'],
      [
        '<strong>Instagram und Facebook</strong> verbindest Du mit einem Zugangs-Token. Anleitungen in der App führen Dich Schritt für Schritt hin; die Anmeldung mit einem Klick kommt, sobald Meta die App geprüft hat.',
        '<strong>Instagram and Facebook</strong> connect with an access token. Guides in the app walk you through it step by step; one-click sign-in follows once Meta has reviewed the app.',
      ],
      ['<strong>LinkedIn</strong> geht nur auf persönliche Profile, nicht auf Unternehmensseiten.', '<strong>LinkedIn</strong> works for personal profiles only, not for company pages.'],
      [
        '<strong>Android:</strong> Die App ist im Play Store noch nicht verfügbar. Bis dahin läuft alles im Browser. Du kannst uns <a href="/de/support-by-testing">hier helfen</a>.',
        '<strong>Android:</strong> The app is not available on the Play Store yet. Until then everything runs in the browser. You can <a href="/en/support-by-testing">help us here</a>.',
      ],
    ],
  },
];

// Aufruf zum Handeln am Seitenende (Maria Arkadieff, 27.12.2026: „Die Seite braucht offenbar ein Call to Action am Ende
// der Seite“). Anlass: Fast jede Besucherin liest bis zum Ende (Zählung seit 22.12.), unten gab es aber nichts zu drücken.
// Steht nach den Fragen als eigener Abschnitt; Knopf in der Größe von „Jetzt einrichten“ auf /cafes-und-laeden.
// Ziel ist die Web-App, weil Android noch nicht im Play Store ist und der Browser überall geht; App Store klein darunter.
export const schluss = {
  h: ['Ausprobieren', 'Try it'],
  text: [
    'Kostenlos und ohne Installation, direkt im Browser. Dein Konto ist in einer Minute angelegt, danach verbindest Du Deine Dienste.',
    'Free and nothing to install, right in your browser. Your account takes a minute to set up, then you connect your services.',
  ],
  knopf: ['Im Browser ausprobieren', 'Try it in your browser'],
  appStore: ['Oder im App Store laden', 'Or get it on the App Store'],
};

// Fragen und Antworten, aufklappbar wie auf /faq
export const fragen = [
  {
    // src/data/legal.ts (Datenschutz): keine Werbung, kein Tracking, keine fremden Analyse-Werkzeuge. src/data/crosspost.ts: „über die Edge Function `weiterposten` (kostenlos)“; scripts/site/faq.mjs „Was kostet KiezCoins?“
    q: ['Ist Weiterposten kostenlos?', 'Is cross-posting free?'],
    a: [
      'Ja. Weiterposten ist zurzeit komplett kostenlos, ohne Werbung und ohne Tracking. KiezCoins nutzt keine fremden Analyse-Werkzeuge.',
      'Yes. Cross-posting is currently completely free, with no ads and no tracking. KiezCoins uses no third-party analytics tools.',
    ],
  },
  {
    // crosspost_accounts: Schlüssel user_id + platform
    q: ['Wie viele Konten kann ich verbinden?', 'How many accounts can I connect?'],
    a: [
      'Je Dienst eines, also bis zu sechs. Für ein zweites Konto beim selben Dienst legst Du ein zweites KiezCoins-Konto an und wechselst unter „Dein Konto“ ohne Passwort hin und her.',
      'One per service, so up to six. For a second account on the same service, create a second KiezCoins account and switch between them under “Your account” without a password.',
    ],
  },
  {
    // supabase/functions/weiterposten/index.ts: Schaufenster-Termine (exklusive Schaufenster nur Telegram)
    q: ['Geht das auch für Läden, Cafés & Vereine?', 'Does it work for shops, cafés & clubs?'],
    a: [
      'Ja. Mit einem <a href="/betriebe">Schaufenster</a> postest Du auch Termine weiter. Aus Schaufenstern, die nur für Eingeladene sind, geht es nur zu Telegram.',
      'Yes. With a <a href="/en/betriebe">showcase</a> you can cross-post events too. From invite-only showcases, posts only go to Telegram.',
    ],
  },
  {
    q: ['Was ist KiezCoins sonst?', 'What else is KiezCoins?'],
    a: [
      'Ein pro-soziales Netzwerk für Deinen Kiez, mit Posts, Terminen, Gruppen und kleinen Challenges. Weiterposten kannst Du aber auch ganz für sich nutzen. Mehr in den <a href="/de/faq">Fragen und Antworten</a>.',
      'A prosocial network for your neighbourhood, with posts, events, groups and small challenges. You can also use cross-posting on its own. More in the <a href="/en/faq">questions and answers</a>.',
    ],
  },
];
