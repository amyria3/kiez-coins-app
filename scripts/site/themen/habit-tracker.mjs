// Seite /de/habit-tracker und /en/habit-tracker (Maria Arkadieff, 2026-12-22; seit 2026-12-29 für KiezCoins Calendar,
// Plan „Suchseiten Habit Tracker und Gemeinsamer Kalender“, https://claude.ai/artifact/UmGDgX3AgtRDnZYi49Mrj4).
// Es steht nur drauf, was die Browser-Fassung des Kalenders kann (Stand main ce76d844): Gewohnheiten an festen
// Wochentagen oder x-mal pro Woche (packages/routine/ReminderForm.tsx), Abhaken im Tag und in „Habits“, „Stats“ mit
// den letzten 7 Tagen (apps/kalender/components/HabitViews.tsx), verbundene Kalender. Kater-Nachfrage und „Bin krank“
// fehlen dem Kalender, darum stehen sie hier nicht. Suchbegriffe laut Ahrefs (2026-12-22): „habit tracker“ DE über
// 1.000, USA über 10.000; „habit tracker app“ und „habit tracker deutsch“ über 100.

export const stand = '2026-12-29';
export const pfad = ['/de/habit-tracker', '/en/habit-tracker'];
export const kurz = ['Habit Tracker', 'Habit tracker'];
// Bildschirm aus der Browser-Fassung des Kalenders mit Beispieldaten (2026-12-29), Datei scripts/site/bildschirme/kalender-habits.webp
export const bild = { datei: 'kalender-habits.webp', alt: ['Ansicht „Habits“ in KiezCoins Calendar: unter „Heute“ ist „Pflanzen gießen“ offen und „Wasser trinken“ geschafft, darunter „Diese Woche noch“ mit „Laufen“ und „Lesen vor dem Schlafen“', 'The “Habits” view in KiezCoins Calendar: under “Today”, one habit is open and one is done, below it two habits still to do this week'] };
export const kategorie = 'HealthApplication';
export const app = { href: ['https://app.kiezcoins.de/calendar/', 'https://app.kiezcoins.de/calendar/?sprache=en'] };

export const titel = ['Habit Tracker App, kostenlos und auf Deutsch', 'A free habit tracker app'];

export const beschreibung = [
  'Kostenloser Habit Tracker auf Deutsch: Gewohnheiten an festen Wochentagen oder x-mal pro Woche, abhaken und den Verlauf sehen, neben Deinen Terminen. Ohne Werbung.',
  'Free habit tracker: habits on set weekdays or x times a week, tick them off and see how it’s going, right next to your events. No ads.',
];

export const vorspann = [
  '<strong>KiezCoins Calendar</strong> ist ein kostenloser <strong>Habit Tracker</strong> mit Kalender. Gewohnheiten an festen Wochentagen oder <strong>x-mal pro Woche</strong> stehen im Tag neben Deinen Terminen. Ohne Werbung, im Browser.',
  '<strong>KiezCoins Calendar</strong> is a free <strong>habit tracker</strong> with a calendar. Habits on fixed weekdays or <strong>x times a week</strong> sit in your day next to your events. No ads, in your browser.',
];

export const abschnitte = [
  {
    h: ['Was er kann', 'What it does'],
    punkte: [
      ['Gewohnheiten an <strong>festen Wochentagen</strong>, auf Wunsch mit Uhrzeit.', 'Habits on <strong>fixed weekdays</strong>, with a time if you like.'],
      ['Oder ein Ziel <strong>x-mal pro Woche</strong>, an Tagen Deiner Wahl.', 'Or a goal of <strong>x times a week</strong>, on whichever days suit you.'],
      ['<strong>Abhaken</strong> mit einem Tippen aufs Quadrat, im Tag oder in der Ansicht „Habits“.', '<strong>Tick off</strong> by tapping the square, in your day or in the “Habits” view.'],
      ['<strong>„Stats“</strong> zeigt für jede Gewohnheit die letzten 7 Tage.', '<strong>“Stats”</strong> shows the last 7 days for each habit.'],
      ['Termine aus <strong>Google Kalender, iCloud oder Outlook</strong> stehen daneben. So passt die Gewohnheit in den Tag.', 'Events from <strong>Google Calendar, iCloud or Outlook</strong> sit alongside, so the habit fits into your day.'],
    ],
  },
  {
    h: ['So geht es', 'How it works'],
    nummeriert: true,
    punkte: [
      ['Öffne <a href="https://app.kiezcoins.de/calendar/">KiezCoins Calendar</a> im Browser und lege ein Konto an.', 'Open <a href="https://app.kiezcoins.de/calendar/?sprache=en">KiezCoins Calendar</a> in your browser and create an account.'],
      ['Öffne <strong>„Habits“</strong>, tippe auf <strong>„Neues Habit“</strong> und wähle Wochentage oder wie oft pro Woche.', 'Open <strong>“Habits”</strong>, tap <strong>“New habit”</strong> and choose weekdays or how often per week.'],
      ['Tippe auf das Quadrat, wenn die Gewohnheit geklappt hat.', 'Tap the square when the habit is done.'],
    ],
  },
];

export const fragen = [
  {
    q: ['Ist der Habit Tracker kostenlos?', 'Is the habit tracker free?'],
    a: ['Ja, ohne Werbung und ohne Tracking. Deine Daten liegen auf Servern in der EU.', 'Yes, with no ads and no tracking. Your data is stored on servers in the EU.'],
  },
  {
    q: ['Kann ich auch Termine und Aufgaben eintragen?', 'Can I add events and tasks too?'],
    a: ['Ja. Gewohnheiten, Aufgaben und Termine stehen zusammen in einem Kalender. Mehr dazu bei der <a href="{kalender}">Kalender-App</a>.', 'Yes. Habits, tasks and events sit together in one calendar. More on the <a href="{kalender}">calendar app</a> page.'],
  },
];

export const karte = {
  titel: ['Habit Tracker ausprobieren', 'Try the habit tracker'],
  text: ['KiezCoins Calendar läuft im Browser, ohne Installation.', 'KiezCoins Calendar runs in your browser, no install needed.'],
};
