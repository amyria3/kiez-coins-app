// Seite /de/posten-mit-ki und /en/post-with-ai (Maria Arkadieff, 27.12.2026, Sprachanruf: Aufhänger „aus der eigenen
// KI posten“ gleichwertig mit dem kostenlosen Weiterposten; Plan in
// /mnt/project-files/crossposting-bekannt/2026-12-27_plan-marketing.md). Dient zugleich als Anleitung mit Beispielen,
// die das Connector-Verzeichnis von Anthropic verlangt (claude.com/docs/connectors/building/submission).
// Was die Schnittstelle kann: supabase/functions/ki/mcp.ts (TOOLS, INSTRUCTIONS). Coins gehen bewusst nicht
// (Maria, 12.12.2026: „Alles außer Coins“). Tagesgrenze: Migration 20261223001000.

export const stand = '2026-12-27';
export const pfad = ['/de/posten-mit-ki', '/en/post-with-ai'];
export const kurz = ['Aus Claude und ChatGPT posten', 'Post from Claude and ChatGPT'];
// Steht nicht unter „Auch in KiezCoins“ der anderen Themenseiten (Listen dort von Maria geordnet, 27.12.2026);
// verlinkt von /crossposting, in der Sitemap.
export const nichtInListe = true;
export const mehrReihenfolge = ['crossposting', 'buffer-alternative', 'cafe'];
export const bild = { datei: 'crossposting.webp', alt: ['Weiterposten in KiezCoins: BlueSky, Mastodon und Instagram verbunden und eingeschaltet', 'Cross-posting in KiezCoins: Bluesky, Mastodon and Instagram connected and switched on'] };
export const kategorie = 'BusinessApplication';

export const titel = ['Aus Claude und ChatGPT auf alle Kanäle posten', 'Post from Claude and ChatGPT to all your channels'];
export const ueberschrift = ['Poste aus Deiner KI auf alle Kanäle', 'Post from your AI to all your channels'];
export const beschreibung = [
  'Mit der kostenlosen MCP-Schnittstelle von KiezCoins schreibt Claude, ChatGPT oder ein anderer KI-Chat Deine Posts und postet sie zu BlueSky, Mastodon, Instagram, Facebook, LinkedIn und Telegram.',
  'With KiezCoins’ free MCP server, Claude, ChatGPT or another AI chat writes your posts and cross-posts them to Bluesky, Mastodon, Instagram, Facebook, LinkedIn and Telegram.',
];

export const vorspann = [
  'KiezCoins hat eine kostenlose <strong>MCP-Schnittstelle</strong>. Damit schreibt Claude, ChatGPT oder ein anderer KI-Chat Deine Posts in KiezCoins. Auf Wunsch gehen sie weiter zu <strong>BlueSky, Mastodon, Instagram, Facebook, LinkedIn und Telegram</strong>.',
  'KiezCoins has a free <strong>MCP server</strong>. With it, Claude, ChatGPT or another AI chat writes your posts in KiezCoins. If you like, they go on to <strong>Bluesky, Mastodon, Instagram, Facebook, LinkedIn and Telegram</strong>.',
];

const ADRESSE = 'https://aqxzxpxrshizlaqyjplw.supabase.co/functions/v1/ki';

export const abschnitte = [
  {
    // TOOLS in supabase/functions/ki/mcp.ts
    h: ['Was der KI-Chat kann', 'What the AI chat can do'],
    punkte: [
      ['Posts mit Text oder Foto anlegen, sofort, als Entwurf oder auf einen Zeitpunkt geplant', 'Create posts with text or a photo, right away, as a draft or scheduled for a set time'],
      ['Posts zu den verbundenen Diensten <a href="{crossposting}">weiterposten</a> und dort wieder löschen', '<a href="{crossposting}">Cross-post</a> posts to your connected services and delete them there again'],
      ['Eigene Posts auflisten, bearbeiten und löschen', 'List, edit and delete your own posts'],
      ['Termine im <a href="{cafe}">Schaufenster</a> anlegen, ändern und absagen', 'Create, change and cancel events in your <a href="{cafe}">showcase</a>'],
      ['Aufgaben und Termine in Routine führen', 'Manage tasks and appointments in Routine'],
    ],
  },
  {
    h: ['Einrichten', 'Setup'],
    nummeriert: true,
    punkte: [
      ['Lege unter <a href="https://app.kiezcoins.de">app.kiezcoins.de</a> ein Konto an und verbinde unter <strong>Dein Konto › Funktionen › Weiterposten</strong> Deine Dienste.', 'Create an account at <a href="https://app.kiezcoins.de">app.kiezcoins.de</a> and connect your services under <strong>Your account › Features › Cross-posting</strong>.'],
      [`Füge in Claude unter <strong>Einstellungen › Connectors</strong> einen eigenen Connector mit dieser Adresse hinzu: <code>${ADRESSE}</code>. ChatGPT bindet Connectors im Entwicklermodus ein, je nach Abo.`, `In Claude, add a custom connector with this address under <strong>Settings › Connectors</strong>: <code>${ADRESSE}</code>. ChatGPT adds connectors in developer mode, depending on your plan.`],
      ['Melde Dich im Fenster von KiezCoins an und erlaube den Zugriff.', 'Sign in to KiezCoins in the window that opens and allow access.'],
    ],
  },
  {
    // Beispiele, die mit den Werkzeugen create_post (auch mit um), crosspost_post, list_posts, create_event, delete_crosspost gehen
    h: ['Beispiele', 'Examples'],
    punkte: [
      ['„Schreib einen Post über unser Sommerfest am Samstag und poste ihn zu Instagram und Mastodon.“', '“Write a post about our summer party on Saturday and cross-post it to Instagram and Mastodon.”'],
      ['„Poste das morgen um 9 Uhr, auch auf Bluesky und Telegram.“', '“Post this tomorrow at 9 am, to Bluesky and Telegram too.”'],
      ['„Zeig mir meine letzten fünf Posts und wohin sie weitergepostet wurden.“', '“Show me my last five posts and where they were cross-posted.”'],
      ['„Leg im Schaufenster einen Termin an: Lesung am 15. Januar um 19 Uhr.“', '“Add an event to my showcase: reading on 15 January at 7 pm.”'],
      ['„Nimm den Post von gestern bei BlueSky wieder zurück.“', '“Take yesterday’s post back off Bluesky.”'],
    ],
  },
  {
    // index.ts: OAuth über Supabase Auth, alles mit dem Token der Person unter RLS; INSTRUCTIONS in mcp.ts
    h: ['Sicherheit', 'Safety'],
    punkte: [
      ['Der KI-Chat handelt mit Deiner Anmeldung und sieht nur, was Du in KiezCoins siehst. Dein Passwort bekommt er nicht.', 'The AI chat acts with your sign-in and only sees what you see in KiezCoins. It never gets your password.'],
      ['Die Schnittstelle weist den KI-Chat an, vor jedem Veröffentlichen, Weiterposten und Löschen nachzufragen.', 'The server tells the AI chat to ask you before it publishes, cross-posts or deletes anything.'],
      ['Bis zu 10 Posts am Tag.', 'Up to 10 posts a day.'],
    ],
  },
];

export const fragen = [
  {
    q: ['Was kostet das?', 'How much does it cost?'],
    a: ['Nichts. Die Schnittstelle und das Weiterposten sind zurzeit komplett kostenlos, ohne Werbung und ohne Tracking.', 'Nothing. The MCP server and cross-posting are currently completely free, with no ads and no tracking.'],
  },
  {
    q: ['Welche KI-Chats gehen?', 'Which AI chats work?'],
    a: [
      'Jeder KI-Chat, der MCP-Connectors mit Adresse und Anmeldung (OAuth) einbinden kann, zum Beispiel Claude und ChatGPT.',
      'Any AI chat that can add MCP connectors with an address and sign-in (OAuth), for example Claude and ChatGPT.',
    ],
  },
  {
    q: ['Wo ist die Schnittstelle verzeichnet?', 'Where is the server listed?'],
    a: ['Im offiziellen MCP-Verzeichnis unter dem Namen <code>de.kiezcoins/kiezcoins</code>.', 'In the official MCP Registry as <code>de.kiezcoins/kiezcoins</code>.'],
  },
  {
    q: ['Wie trenne ich den Zugriff?', 'How do I remove access?'],
    a: ['Entferne den Connector in den Einstellungen Deines KI-Chats. Danach hat der KI-Chat keinen Zugriff mehr auf KiezCoins.', 'Remove the connector in your AI chat’s settings. After that, the AI chat no longer has access to KiezCoins.'],
  },
];
