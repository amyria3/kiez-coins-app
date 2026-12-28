// ENTWURF (Maria Arkadieff, 2026-12-28, Plan „Suchseiten Habit Tracker und Gemeinsamer Kalender“,
// https://claude.ai/artifact/UmGDgX3AgtRDnZYi49Mrj4): ersetzt ../habit-tracker.mjs, sobald KiezCoins Calendar im Browser
// alles kann, was hier steht. Wird nur mit KC_ENTWURF=1 gebaut. Bis dahin bleibt die heutige Seite, sie führt in
// KiezCoins, wo Gewohnheiten samt Abhaken und Kater laufen. Kater-Nachfrage und „Bin krank“ stehen hier bewusst nicht,
// weil der Kalender sie nicht hat.
//
// Stand 2026-12-29 nachts (main 5db50bb4):
//   da:    Gewohnheit an festen Wochentagen oder x-mal pro Woche anlegen (packages/routine/ReminderForm.tsx), im Tag
//          als Quadrat neben den Terminen (apps/kalender/components/DayList.tsx), Kalender verbinden
//   fehlt: Abhaken im Kalender, Ansichten „Habits“ und „Stats“ (apps/kalender/components/ViewSwitch.tsx: planned),
//          Bildschirm aus der Habits-Ansicht (`bild` zeigt bis dahin den alten aus KiezCoins)
// Suchbegriffe laut Ahrefs (2026-12-22): „habit tracker“ DE über 1.000, USA über 10.000; „habit tracker app“ und
// „habit tracker deutsch“ über 100. Titel und Beschreibung zielen auch auf die kleineren Begriffe.
export const entwurf = true;
export const ersetzt = 'habit-tracker';
export const stand = '2026-12-29';
export const pfad = ['/de/habit-tracker', '/en/habit-tracker'];
export const kurz = ['Habit Tracker', 'Habit tracker'];
export const bild = { datei: 'habit-tracker.webp', alt: ['Habits in KiezCoins Calendar, abgehakt nach Wochentagen', 'Habits in KiezCoins Calendar, ticked off by weekday'] };
export const kategorie = 'HealthApplication';
export const app = { href: ['https://app.kiezcoins.de/kalender/', 'https://app.kiezcoins.de/kalender/?sprache=en'] };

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
      ['<strong>Abhaken</strong> im Tag oder in der Ansicht „Habits“.', '<strong>Tick off</strong> in your day or in the “Habits” view.'],
      ['<strong>„Stats“</strong> zeigt, wie oft jede Gewohnheit geklappt hat.', '<strong>“Stats”</strong> shows how often each habit worked out.'],
      ['Termine aus <strong>Google Kalender, iCloud oder Outlook</strong> stehen daneben. So passt die Gewohnheit in den Tag.', 'Events from <strong>Google Calendar, iCloud or Outlook</strong> sit alongside, so the habit fits into your day.'],
    ],
  },
  {
    h: ['So geht es', 'How it works'],
    nummeriert: true,
    punkte: [
      ['Öffne <a href="https://app.kiezcoins.de/kalender/">KiezCoins Calendar</a> im Browser und lege ein Konto an.', 'Open <a href="https://app.kiezcoins.de/kalender/?sprache=en">KiezCoins Calendar</a> in your browser and create an account.'],
      ['Tippe auf <strong>„Neuer Termin“</strong> und wähle Wochentage oder wie oft pro Woche.', 'Tap <strong>“New event”</strong> and choose weekdays or how often per week.'],
      ['Hak die Gewohnheit ab, wenn sie geklappt hat.', 'Tick the habit off when it’s done.'],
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
