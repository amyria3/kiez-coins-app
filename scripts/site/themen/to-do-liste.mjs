// Seite /de/to-do-liste-app und /en/to-do-list-app (Maria Arkadieff, 22.12.2026: Landingpages zu viel gesuchten
// Begriffen). Suchbegriffe laut Ahrefs, Deutschland: „to do liste“ über 10.000, „to do liste app“ über 1.000 im Monat;
// USA: „to do list app“ über 1.000. Nur Angaben, die die App heute so hat, mit Quelle im Kommentar.

export const stand = '2026-12-22';
export const pfad = ['/de/to-do-liste-app', '/en/to-do-list-app'];
export const kurz = ['To-do-Liste', 'To-do list'];
// Bildschirm aus der App (Web-App mit Beispieldaten, 22.12.2026), Datei scripts/site/bildschirme/to-do-liste.webp
export const bild = { datei: 'to-do-liste.webp', alt: ['Routine in KiezCoins: die Aufgabe „Steuererklärung abschicken“ als Karte für heute, darunter der Stapel „Erledigungen“', 'Routine in KiezCoins: the task “Steuererklärung abschicken” as today’s card, below it the stack “Erledigungen”'] };
export const kategorie = 'ProductivityApplication';

export const titel = ['Die To-do-Liste, die Dich nicht hängen lässt', 'The to-do list app that doesn’t let you down'];

export const beschreibung = [
  'Kostenlose To-do-Liste-App: Aufgaben mit oder ohne Datum, Stapel nach Themen, Überfälliges bleibt liegen, bis es erledigt ist. Ohne Werbung, Daten in der EU.',
  'Free to-do list app: tasks with or without a date, stacks by topic, overdue tasks stay until they’re done. No ads, data stored in the EU.',
];

export const vorspann = [
  'KiezCoins ist eine kostenlose <strong>To-do-Liste-App</strong>: Aufgaben mit Frist oder ohne, sortiert in <strong>Stapeln</strong> nach Themen, und der Tag als Kartenstapel, den Du abarbeitest. Ohne Werbung, auf dem iPhone und im Browser.',
  'KiezCoins is a free <strong>to-do list app</strong>: tasks with or without a deadline, sorted into <strong>stacks</strong> by topic, and your day as a deck of cards you work through. No ads, on iPhone and in the browser.',
];

export const abschnitte = [
  {
    // packages/daten/data/reminders.ts (Kopf: einmal an einem Tag, „heute bis 18:00“, „morgen um 9:00“), src/data/stacks.ts
    h: ['Was sie kann', 'What it does'],
    punkte: [
      ['Aufgaben <strong>mit Datum, Uhrzeit oder Frist</strong>, etwa „heute bis 18 Uhr“, oder ganz ohne Datum.', 'Tasks <strong>with a date, time or deadline</strong>, like “today by 6 pm”, or with no date at all.'],
      ['<strong>Stapel</strong> nach Themen, etwa Haushalt, Arbeit oder Einkauf. Die Stapel siehst nur Du.', '<strong>Stacks</strong> by topic, such as household, work or shopping. Only you see your stacks.'],
      ['Eine <strong>Beschreibung</strong> bis 500 Zeichen je Aufgabe, Links darin lassen sich antippen.', 'A <strong>description</strong> of up to 500 characters per task, with tappable links.'],
      ['<strong>Auf morgen schieben</strong> mit einem Tippen.', '<strong>Move to tomorrow</strong> with one tap.'],
      ['<strong>Überfälliges bleibt liegen</strong> und ist als überfällig markiert, bis Du es erledigst.', '<strong>Overdue tasks stay</strong> and are marked overdue until you do them.'],
    ],
  },
  {
    // src/app/routine (Tagesstapel, halten und ziehen = erledigt), organizer-Notiz #1028/#1101
    h: ['So geht es', 'How it works'],
    nummeriert: true,
    punkte: [
      ['Lade die App oder öffne <a href="https://app.kiezcoins.de">app.kiezcoins.de</a> und lege ein Konto an.', 'Get the app or open <a href="https://app.kiezcoins.de">app.kiezcoins.de</a> and create an account.'],
      ['Öffne <strong>Routine</strong> und leg Deine erste Aufgabe an.', 'Open <strong>Routine</strong> and add your first task.'],
      ['Was heute ansteht, liegt als Kartenstapel da, nach Uhrzeit sortiert. Wischen blättert, halten und ziehen hakt ab.', 'What’s due today lies there as a deck of cards, sorted by time. Swipe to flip through, hold and drag to tick off.'],
    ],
  },
  {
    // packages/daten/data/calendar.ts (iCal-Links, Gerätekalender), src/data/dayAgenda.ts
    h: ['Mit Deinem Kalender', 'With your calendar'],
    punkte: [
      ['Verbinde Google Kalender oder jeden anderen Kalender mit iCal-Adresse. Deine Termine stehen dann neben den Aufgaben.', 'Connect Google Calendar or any other calendar with an iCal address. Your events then appear next to your tasks.'],
      ['Mehr dazu auf der Seite zur <a href="{kalender}">Kalender-App</a>.', 'More on the <a href="{kalender}">calendar app</a> page.'],
    ],
  },
];

export const fragen = [
  {
    // src/data/legal.ts, scripts/site/faq.mjs „Was kostet KiezCoins?“
    q: ['Ist die To-do-Liste kostenlos?', 'Is the to-do list free?'],
    a: ['Ja, ohne Werbung und ohne Tracking. Deine Daten liegen auf Servern in der EU.', 'Yes, with no ads and no tracking. Your data is stored on servers in the EU.'],
  },
  {
    // packages/daten/data/reminders.ts: Tabelle reminders auf dem Server
    q: ['Sehe ich meine Aufgaben auf allen Geräten?', 'Do I see my tasks on all my devices?'],
    a: ['Ja. Die Aufgaben liegen in Deinem Konto, nicht nur auf dem Handy. Am Computer öffnest Du sie unter <a href="https://app.kiezcoins.de">app.kiezcoins.de</a>.', 'Yes. Your tasks are stored in your account, not just on your phone. On a computer, open them at <a href="https://app.kiezcoins.de">app.kiezcoins.de</a>.'],
  },
  {
    // src/data/stacks.ts: „nur für die Person selbst“
    q: ['Wer sieht meine Aufgaben?', 'Who sees my tasks?'],
    a: ['Nur Du.', 'Only you.'],
  },
  {
    q: ['Was ist KiezCoins sonst?', 'What else is KiezCoins?'],
    a: [
      'Ein pro-soziales Netzwerk für Deinen Kiez, mit Posts, Terminen, Gruppen und kleinen Challenges. Die To-do-Liste kannst Du aber auch ganz für sich nutzen. Mehr in den <a href="/de/faq">Fragen und Antworten</a>.',
      'A prosocial network for your neighbourhood, with posts, events, groups and small challenges. You can also use the to-do list on its own. More in the <a href="/en/faq">questions and answers</a>.',
    ],
  },
];
