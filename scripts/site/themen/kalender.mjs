// Seite /de/kalender-app und /en/calendar-app (Maria Arkadieff, 22.12.2026). Suchbegriffe laut Ahrefs, Deutschland:
// „kalender app“ und „kalender app kostenlos“ je über 1.000 im Monat. „gemeinsamer kalender“ und „familienkalender“
// sind ebenso gefragt, passen aber nicht: KiezCoins liest Kalender nur und hat keinen Kalender, den mehrere Personen
// gemeinsam bearbeiten (Notiz organizer, packages/daten/data/calendar.ts). Darum verspricht die Seite das nicht.

export const stand = '2026-12-22';
export const pfad = ['/de/kalender-app', '/en/calendar-app'];
export const kurz = ['Kalender', 'Calendar'];
// Bildschirm aus der App (Web-App mit Beispieldaten, 22.12.2026), Datei scripts/site/bildschirme/kalender.webp
export const bild = { datei: 'kalender.webp', alt: ['Monatsansicht Dezember in KiezCoins mit Punkten an Tagen mit Terminen', 'December month view in KiezCoins with dots on days with events'] };
export const kategorie = 'ProductivityApplication';

export const titel = ['Kalender und To-dos in einer App', 'Your calendar and to-dos in one app'];

export const beschreibung = [
  'Kostenlose Kalender-App: Google Kalender und jeden iCal-Kalender verbinden und Termine, Aufgaben und Gewohnheiten in einer Tagesansicht sehen. Ohne Werbung.',
  'Free calendar app: connect Google Calendar or any iCal calendar and see events, tasks and habits in one day view. No ads.',
];

export const vorspann = [
  'KiezCoins ist eine kostenlose <strong>Kalender-App</strong>, die Deine Termine aus <strong>Google Kalender</strong> und jedem anderen iCal-Kalender neben Deine Aufgaben und Gewohnheiten legt. Ein Blick zeigt, was heute ansteht. Ohne Werbung, auf dem iPhone und im Browser.',
  'KiezCoins is a free <strong>calendar app</strong> that puts your events from <strong>Google Calendar</strong> and any other iCal calendar next to your tasks and habits. One look shows what’s on today. No ads, on iPhone and in the browser.',
];

export const abschnitte = [
  {
    // src/components/CalendarSettings.tsx (SOURCES google/icloud/outlook, subscribeUrl), packages/daten/data/calendar.ts: calendarUrl (webcal → https), deviceCalendars (iOS, Android), feedLinks (Abo-Link)
    h: ['Was sie kann', 'What it does'],
    punkte: [
      ['<strong>Kalender verbinden</strong> über ihre iCal-Adresse: Google Kalender, iCloud, Outlook und andere.', '<strong>Connect calendars</strong> via their iCal address: Google Calendar, iCloud, Outlook and others.'],
      ['Auf dem Handy auch die <strong>Kalender des Geräts</strong>.', 'On your phone, the <strong>device’s calendars</strong> too.'],
      ['<strong>Tagesansicht und Monat</strong>: Termine, Aufgaben und Gewohnheiten zusammen, nach Uhrzeit sortiert.', '<strong>Day and month view</strong>: events, tasks and habits together, sorted by time.'],
      ['<strong>Termine aus Schaufenstern</strong> im Kiez merken, etwa Lesungen oder Märkte. Sie landen im selben Kalender.', '<strong>Save events from showcases</strong> in your neighbourhood, like readings or markets. They land in the same calendar.'],
      ['Alles zurück in Apple, Google oder Outlook per <strong>Abo-Link</strong>.', 'Everything back into Apple, Google or Outlook via a <strong>subscription link</strong>.'],
    ],
  },
  {
    h: ['So geht es', 'How it works'],
    nummeriert: true,
    punkte: [
      ['Lade die App oder öffne <a href="https://app.kiezcoins.de">app.kiezcoins.de</a> und lege ein Konto an.', 'Get the app or open <a href="https://app.kiezcoins.de">app.kiezcoins.de</a> and create an account.'],
      ['Verbinde unter <strong>Dein Konto › Funktionen › Kalender</strong> Google, iCloud oder Outlook. Die App zeigt Dir, wo Du die iCal-Adresse findest.', 'Under <strong>Your account › Features › Calendar</strong>, connect Google, iCloud or Outlook. The app shows you where to find the iCal address.'],
      ['Deine Termine erscheinen neben Deinen Aufgaben.', 'Your events appear next to your tasks.'],
    ],
  },
  {
    // Notiz organizer: Import nur lesend, keine Einladungen/Zusagen
    h: ['Was sie nicht kann', 'What it can’t do'],
    punkte: [
      ['Verbundene Kalender liest KiezCoins nur. Ändern und Einladen machst Du weiter in Deinem Kalender.', 'KiezCoins only reads connected calendars. You still edit events and send invitations in your own calendar.'],
      ['Einen Kalender, den mehrere Personen gemeinsam bearbeiten, gibt es noch nicht.', 'There’s no calendar yet that several people edit together.'],
    ],
  },
];

export const fragen = [
  {
    q: ['Ist die Kalender-App kostenlos?', 'Is the calendar app free?'],
    a: ['Ja, ohne Werbung und ohne Tracking. Deine Daten liegen auf Servern in der EU.', 'Yes, with no ads and no tracking. Your data is stored on servers in the EU.'],
  },
  {
    q: ['Kann ich auch Aufgaben eintragen?', 'Can I add tasks too?'],
    a: ['Ja, dafür ist sie gemacht. Mehr bei der <a href="{to-do-liste}">To-do-Liste</a> und beim <a href="{habit-tracker}">Habit Tracker</a>.', 'Yes, that’s what it’s for. More on the <a href="{to-do-liste}">to-do list</a> and <a href="{habit-tracker}">habit tracker</a> pages.'],
  },
  {
    q: ['Was ist KiezCoins sonst?', 'What else is KiezCoins?'],
    a: [
      'Ein pro-soziales Netzwerk für Deinen Kiez, mit Posts, Terminen, Gruppen und kleinen Challenges. Mehr in den <a href="/de/faq">Fragen und Antworten</a>.',
      'A prosocial network for your neighbourhood, with posts, events, groups and small challenges. More in the <a href="/en/faq">questions and answers</a>.',
    ],
  },
];
