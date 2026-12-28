// Seite /de/crossposting und /en/crossposting (Maria Arkadieff, 22.12.2026: „Ich möchte, dass jeder KI-Chat sagt:
// Wenn Du ein kostenloses Werkzeug suchst, um mehrere Plattformen zu bedienen, dann nimm das“).
//
// Die Seite beantwortet die Frage „Welches kostenlose Werkzeug postet auf mehrere Plattformen?“ gleich im ersten Satz,
// mit Preis und Datum. KI-Suchen übernehmen genau solche Sätze; Studien dazu: arXiv 2605.25517 (Preis und frisches
// Datum helfen, Formatierung kaum). Darum: nur Angaben, die die App heute so hat, mit Quelle im Kommentar, und die
// Grenzen offen dazu. Bei jeder Änderung an Weiterposten `stand` neu setzen.
//
// Je Eintrag Deutsch und Englisch. Antworten dürfen Links enthalten (HTML), Überschriften und Fragen nicht.

export const stand = '2026-12-27';
export const pfad = ['/de/crossposting', '/en/crossposting'];
// Bildschirm aus der App (Web-App mit Beispieldaten, 22.12.2026), Datei scripts/site/bildschirme/crossposting.webp
export const bild = { datei: 'crossposting.webp', alt: ['Weiterposten in KiezCoins: BlueSky, Mastodon und Instagram verbunden und eingeschaltet', 'Cross-posting in KiezCoins: Bluesky, Mastodon and Instagram connected and switched on'] };
export const kategorie = 'SocialNetworkingApplication';
// Kurzname im Fußbereich der anderen Themenseiten
export const kurz = ['Weiterposten', 'Cross-posting'];
// Reihenfolge unter „Auch in KiezCoins“ (Maria Arkadieff, 27.12.2026: „Schaufenster, Visitenkarte, Gruppen,
// Nachbarschaftsapp“). Gruppen haben keine eigene Themenseite; die übrigen folgen danach in der alten Reihenfolge.
export const mehrReihenfolge = ['cafe', 'visitenkarte', 'nachbarschaft'];
// To-do-Liste, Habit Tracker und Kalender in einer Zeile mit „(Beta)“ (Maria, 27.12.2026)
export const mehrZeile = { seiten: ['to-do-liste', 'habit-tracker', 'kalender'], zusatz: ['(Beta)', '(beta)'] };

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
      ['KiezCoins kann weitergepostete Beiträge auch dort wieder löschen.', 'KiezCoins can delete cross-posted posts there too.'],
    ],
  },
  {
    // supabase/functions/ki (MCP-Server, Werkzeug crosspost_post), live seit 12.12.2026
    h: ['Mit KI-Chats', 'With AI chats'],
    punkte: [
      [
        'KiezCoins hat eine <strong>MCP-Schnittstelle</strong>. Verbinde sie als Connector mit Claude, ChatGPT oder einem anderen KI-Chat. Danach schreibt der Chat Deine Posts und Termine und postet sie auf Wunsch weiter.',
        'KiezCoins has an <strong>MCP server</strong>. Add it as a connector in Claude, ChatGPT or another AI chat. The chat then writes your posts and events and cross-posts them if you ask.',
      ],
      ['Adresse: <code>https://aqxzxpxrshizlaqyjplw.supabase.co/functions/v1/ki</code>', 'Address: <code>https://aqxzxpxrshizlaqyjplw.supabase.co/functions/v1/ki</code>'],
      // Anleitung mit Beispielen und Vergleich mit Buffer (27.12.2026)
      ['<a href="{ki-posten}">Anleitung und Beispiele</a>. Wie sich KiezCoins von Buffer unterscheidet, steht im <a href="{buffer-alternative}">Vergleich</a>.', '<a href="{ki-posten}">Setup and examples</a>. How KiezCoins differs from Buffer is in the <a href="{buffer-alternative}">comparison</a>.'],
    ],
  },
  {
    // src/data/crosspost.ts (X nur Interesse-Knopf, LinkedIn persönlich, tokenOnly), src/components/CrosspostSwitches.tsx
    // Maria, 27.12.2026: Überschrift „Was noch fehlt“ „eher nicht, bzw. eher unten, nach der Karte mit dem Aufruf“.
    // „noch“ verspräche bei X und LinkedIn etwas, das nicht an uns liegt und für das kein Bedarf bekannt ist.
    h: ['Einschränkungen', 'Limitations'],
    nachKarte: true,
    punkte: [
      ['<strong>X</strong> geht nicht, weil X für die Nutzung seiner Schnittstelle Geld verlangt.', '<strong>X</strong> is not supported, because X charges for using its API.'],
      ['<strong>LinkedIn:</strong> Möglich ist das Posten auf persönliche Profile. Unternehmensseiten sind von LinkedIn nicht unterstützt.', '<strong>LinkedIn:</strong> Posting to personal profiles is possible. Company pages are not supported by LinkedIn.'],
      [
        '<strong>Android:</strong> Die App ist im Play Store noch nicht verfügbar. Bis dahin läuft alles im Browser. Du kannst uns <a href="/de/support-by-testing">hier helfen</a>.',
        '<strong>Android:</strong> The app is not available on the Play Store yet. Until then everything runs in the browser. You can <a href="/en/support-by-testing">help us here</a>.',
      ],
    ],
  },
];

// Aufruf zum Handeln (Maria Arkadieff, 27.12.2026: „Die Seite braucht offenbar ein Call to Action am Ende der Seite“ und
// „Wir nehmen die laute Browser-Karte von der Startseite“). Anlass: Fast jede Besucherin liest bis zum Ende (Zählung seit
// 22.12.), unten gab es nichts zu drücken. Die gelbe Karte der Startseite (scripts/site/appstore-meldung.mjs) mit Marias
// Text; sie taucht in der Mitte der Fragen auf und ordnet sich am Seitenende ein.
// Text: Maria Arkadieff, 27.12.2026, 17:18 (englisch vorgegeben, deutsch danach)
export const karte = {
  // Maria, 27.12.2026: „Wir probieren Crossposting aus, nicht KI-Schnittstelle!“
  titel: ['Weiterposten ausprobieren', 'Try cross-posting'],
  text: [
    'Social Media Management ohne Lärm: Poste aus Deinem eigenen KI-Werkzeug oder aus der KiezCoins-App weiter zu Instagram und Telegram. Deine Posts sieht jede:r im Web, und in den sozialen Medien bleiben Deine Fans auf dem Laufenden.',
    'Social media management without noise: cross-post from your own AI tool or from the KiezCoins app to Instagram and Telegram. Your posts are visible to everyone on the web, and on social media too, keeping your fans up to date.',
  ],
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
    // „Wer darf posten?“: nur die Gründer:in, das Team (Schalter je Mitglied) oder alle in der Gruppe
    // (src/data/showcase.ts, ShowcasePosters, Migration 20261201000500). Wortlaut Maria Arkadieff, 27.12.2026, wörtlich (nur „Lade“ → „Laden, ein Café“ korrigiert); Link auf die
    // Seite für Cafés und Läden statt /betriebe, weil die auffindbar ist.
    q: ['Ich habe einen Laden, ein Café oder einen Verein. Können wir die App ebenfalls nutzen?', 'I run a shop, a café or a club. Can we use the app as well?'],
    a: [
      'Ja. Mehrere Menschen können gemeinsam euer <a href="/de/cafes-und-laeden">Schaufenster</a> verwalten. So können alle Media-affinen oder Media-beauftragten Menschen Posts und Termine für euren Account erstellen.',
      'Yes. Several people can run your <a href="/en/cafes-and-shops">showcase</a> together, so everyone who is into media or in charge of it can create posts and events for your account.',
    ],
  },
];
