// Seite /de/habit-tracker und /en/habit-tracker (Maria Arkadieff, 22.12.2026). Suchbegriffe laut Ahrefs: „habit
// tracker“ Deutschland über 1.000, USA über 10.000 im Monat. Das deutsche „gewohnheiten app“ liegt unter 100, darum
// steht „Habit Tracker“ auch auf Deutsch im Titel.

export const stand = '2026-12-22';
export const pfad = ['/de/habit-tracker', '/en/habit-tracker'];
export const kurz = ['Habit Tracker', 'Habit tracker'];
// Bildschirm aus der App (Web-App mit Beispieldaten, 22.12.2026), Datei scripts/site/bildschirme/habit-tracker.webp
export const bild = { datei: 'habit-tracker.webp', alt: ['Der Kater fragt „Moin! Wie geht’s?“, darunter die Gewohnheit „Pflanzen gießen“ an Di, Do und Sa', 'The cat asks “Moin! Wie geht’s?”, below it the habit “Pflanzen gießen” on Tue, Thu and Sat'] };
export const kategorie = 'HealthApplication';

export const titel = ['Habit Tracker mit Kater', 'A habit tracker with a cat'];

export const beschreibung = [
  'Kostenloser Habit Tracker: Gewohnheiten an festen Wochentagen oder x-mal pro Woche, ein Kater fragt nach, und wer krank ist, setzt aus. Ohne Werbung.',
  'Free habit tracker: habits on set weekdays or x times a week, a cat checks in, and if you’re ill, you take a break. No ads.',
];

export const vorspann = [
  'KiezCoins ist ein kostenloser <strong>Habit Tracker</strong>: Du legst Gewohnheiten an festen Wochentagen oder <strong>x-mal pro Woche</strong> an, ein Kater fragt nach, wie es läuft, und an schlechten Tagen darfst Du aussetzen. Ohne Werbung, auf dem iPhone und im Browser.',
  'KiezCoins is a free <strong>habit tracker</strong>: you set habits on fixed weekdays or <strong>x times a week</strong>, a cat checks in on how it’s going, and on bad days you’re allowed a break. No ads, on iPhone and in the browser.',
];

export const abschnitte = [
  {
    // packages/daten/data/reminders.ts (Kopf: x-mal pro Woche, feste Wochentage mit Uhrzeit), auf morgen schieben (Zeile 49)
    h: ['Was er kann', 'What it does'],
    punkte: [
      ['Gewohnheiten an <strong>festen Wochentagen</strong>, auf Wunsch mit Uhrzeit.', 'Habits on <strong>fixed weekdays</strong>, with a time if you like.'],
      ['Oder ein Ziel <strong>x-mal pro Woche</strong>, an Tagen, die Du Dir aussuchst. Was heute nicht passt, schiebst Du auf morgen.', 'Or a goal of <strong>x times a week</strong>, on days you choose. If today doesn’t suit, move it to tomorrow.'],
      ['<strong>Einmal pro Woche aussetzen</strong> zählt nicht als verpasst.', '<strong>Skipping once a week</strong> doesn’t count as missed.'],
      ['<strong>„Bin krank“</strong>: Alles, was heute ansteht, ruht, ohne als verpasst zu zählen.', '<strong>“I’m ill”</strong>: everything due today rests, without counting as missed.'],
    ],
  },
  {
    // src/data/checkIn.ts: ratingOf (stark, wow, nicht schlecht, naja), Neu anfangen; src/data/katerRoutine.ts
    h: ['Der Kater', 'The cat'],
    punkte: [
      ['Der Kater fragt nach und sagt Dir, wie es seit dem letzten Neustart lief: <strong>naja, nicht schlecht, wow oder stark</strong>.', 'The cat checks in and tells you how things went since your last restart: <strong>meh, not bad, wow or strong</strong>.'],
      ['Lief es schlecht, fängst Du einfach <strong>neu an</strong>. Kein Streak geht verloren, weil es keinen gibt.', 'If it went badly, just <strong>start over</strong>. No streak gets lost, because there isn’t one.'],
    ],
  },
  {
    h: ['So geht es', 'How it works'],
    nummeriert: true,
    punkte: [
      ['Lade die App oder öffne <a href="https://app.kiezcoins.de">app.kiezcoins.de</a> und lege ein Konto an.', 'Get the app or open <a href="https://app.kiezcoins.de">app.kiezcoins.de</a> and create an account.'],
      ['Öffne <strong>Routine</strong> und leg eine Gewohnheit an: Wochentage oder wie oft pro Woche.', 'Open <strong>Routine</strong> and add a habit: weekdays or how often per week.'],
      ['Hak sie ab, wenn sie erledigt ist. Den Rest macht der Kater.', 'Tick it off when it’s done. The cat does the rest.'],
    ],
  },
];

export const fragen = [
  {
    q: ['Ist der Habit Tracker kostenlos?', 'Is the habit tracker free?'],
    a: ['Ja, ohne Werbung und ohne Tracking. Deine Daten liegen auf Servern in der EU.', 'Yes, with no ads and no tracking. Your data is stored on servers in the EU.'],
  },
  {
    // packages/daten/data/reminders.ts: Gewohnheiten und Aufgaben sind beides Erinnerungen in Routine
    q: ['Kann ich auch einfache Aufgaben eintragen?', 'Can I add one-off tasks too?'],
    a: ['Ja. Gewohnheiten, Aufgaben und Termine stehen zusammen in Routine. Mehr dazu bei der <a href="{to-do-liste}">To-do-Liste</a>.', 'Yes. Habits, tasks and events sit together in Routine. More on the <a href="{to-do-liste}">to-do list</a> page.'],
  },
  {
    q: ['Was ist KiezCoins sonst?', 'What else is KiezCoins?'],
    a: [
      'Ein pro-soziales Netzwerk für Deinen Kiez, mit Posts, Terminen, Gruppen und kleinen Challenges. Den Habit Tracker kannst Du aber auch ganz für sich nutzen. Mehr in den <a href="/de/faq">Fragen und Antworten</a>.',
      'A prosocial network for your neighbourhood, with posts, events, groups and small challenges. You can also use the habit tracker on its own. More in the <a href="/en/faq">questions and answers</a>.',
    ],
  },
];
