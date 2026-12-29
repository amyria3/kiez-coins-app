// ENTWURF (Maria Arkadieff, 2026-12-28, Plan „Suchseiten Habit Tracker und Gemeinsamer Kalender“,
// https://claude.ai/artifact/UmGDgX3AgtRDnZYi49Mrj4). Wird nur mit KC_ENTWURF=1 gebaut, nie auf kiezcoins.de.
// Suchbegriffe laut Ahrefs (2026-12-22): „gemeinsamer kalender (app)“ und „familienkalender (app)“ je über 1.000 im
// Monat, „kalender app für paare“ und „digitaler familienkalender“ über 100, englisch „shared calendar app“ über 1.000.
//
// Live erst, wenn die Browser-Fassung von KiezCoins Calendar (apps/kalender) alles kann, was hier steht. Stand
// 2026-12-29 nachts (main 5db50bb4):
//   da:    Tag, 3 Tage, Woche; Eintrag in einem gemeinsamen Kalender anlegen und „Wer ist dabei“
//          (packages/routine/ReminderForm.tsx), „Bin dabei“ (apps/kalender/app/index.tsx, answerGroupEntry);
//          Kalender verbinden und Abo-Link (packages/routine/CalendarSettings.tsx in apps/kalender/app/konto.tsx)
//   fehlt: Kalender teilen samt Einladungslink und die Stufen „Was die anderen sehen“ im Kalender selbst
//          (heute nur in KiezCoins, src/components/groups/GroupCalendar.tsx); Bildschirm aus dem Kalender
//          (`bild` zeigt bis dahin den alten aus KiezCoins); Knopfname in „So geht es“, Schritt 2, an den gebauten angleichen
export const entwurf = true;
export const stand = '2026-12-29';
export const pfad = ['/de/gemeinsamer-kalender', '/en/shared-calendar'];
export const kurz = ['Gemeinsamer Kalender', 'Shared calendar'];
export const bild = { datei: 'kalender.webp', alt: ['Tagesansicht in KiezCoins Calendar mit einem gemeinsamen Termin', 'Day view in KiezCoins Calendar with a shared event'] };
export const kategorie = 'ProductivityApplication';
// Weg zur App: die Browser-Fassung des Kalenders, nicht KiezCoins
export const app = { href: ['https://app.kiezcoins.de/calendar/', 'https://app.kiezcoins.de/calendar/?sprache=en'] };

export const titel = ['Gemeinsamer Kalender für Paare, Familien und WGs', 'A shared calendar for couples, families and flatmates'];

export const beschreibung = [
  'Kostenloser gemeinsamer Kalender: Termine zusammen eintragen, sehen, wer dabei ist, und den eigenen Google- oder iCloud-Kalender behalten. Ohne Werbung.',
  'Free shared calendar: add events together, see who’s in, and keep your own Google or iCloud calendar. No ads.',
];

export const vorspann = [
  '<strong>KiezCoins Calendar</strong> ist ein kostenloser <strong>gemeinsamer Kalender</strong> für Paare, Familien und WGs. Termine stehen an einem Ort, und alle sehen, wer dabei ist. Jede Person behält ihren eigenen Kalender. Ohne Werbung, im Browser.',
  '<strong>KiezCoins Calendar</strong> is a free <strong>shared calendar</strong> for couples, families and flatmates. Events sit in one place, and everyone sees who’s in. Each person keeps their own calendar. No ads, in your browser.',
];

export const abschnitte = [
  {
    h: ['Für wen', 'Who it’s for'],
    punkte: [
      ['<strong>Paare:</strong> „Samstag Kino?“ steht im Kalender, und Kim tippt auf „Bin dabei“.', '<strong>Couples:</strong> “Cinema on Saturday?” is in the calendar, and Kim taps “I’m in”.'],
      ['<strong>Familien:</strong> Elternabend, Fußballtraining und der Besuch bei Oma stehen für alle sichtbar an einem Ort.', '<strong>Families:</strong> parents’ evening, football practice and the visit to Grandma are in one place for everyone.'],
      ['<strong>WGs:</strong> Müll rausbringen jeden Dienstag, mit dem Namen der Person, die dran ist.', '<strong>Flatmates:</strong> take the bins out every Tuesday, with the name of whoever’s turn it is.'],
    ],
  },
  {
    // ReminderForm.tsx (Kalender, Wer ist dabei), apps/kalender/app/index.tsx (Bin dabei, Ansichten 1 · 3 · 7)
    h: ['Was er kann', 'What it does'],
    punkte: [
      ['Termine und Aufgaben in einen <strong>gemeinsamen Kalender</strong> eintragen, auch jede Woche am selben Tag.', 'Add events and tasks to a <strong>shared calendar</strong>, weekly on the same day if you like.'],
      ['<strong>„Wer ist dabei“:</strong> Jede Person antwortet mit „Bin dabei“ oder „Kann nicht“.', '<strong>“Who’s in”:</strong> everyone answers “I’m in” or “Can’t make it”.'],
      ['<strong>Tag, 3 Tage oder Woche</strong>: eigene und gemeinsame Termine zusammen, nach Uhrzeit sortiert.', '<strong>Day, 3 days or week</strong>: your own and shared events together, sorted by time.'],
      ['<strong>Eigene Kalender verbinden</strong> über ihre iCal-Adresse: Google Kalender, iCloud, Outlook und andere.', '<strong>Connect your own calendars</strong> via their iCal address: Google Calendar, iCloud, Outlook and others.'],
    ],
  },
  {
    // src/components/groups/GroupCalendar.tsx: none / busy / titles
    h: ['Was die anderen sehen', 'What the others see'],
    punkte: [
      ['Für jeden gemeinsamen Kalender gibt es drei Stufen: <strong>Nichts</strong>, <strong>Nur, wann Du Zeit hast</strong> oder <strong>Alle Termine mit Titel</strong>.', 'Each shared calendar has three levels: <strong>Nothing</strong>, <strong>Only when you’re free</strong> or <strong>All events with titles</strong>.'],
      ['Bei „Nur, wann Du Zeit hast“ sehen die anderen zum Beispiel „Kim hat keine Zeit“, aber keinen Titel.', 'With “Only when you’re free”, the others see for example “Kim is busy”, but no title.'],
    ],
  },
  {
    h: ['So geht es', 'How it works'],
    nummeriert: true,
    punkte: [
      ['Öffne <a href="https://app.kiezcoins.de/calendar/">KiezCoins Calendar</a> im Browser und lege ein Konto an.', 'Open <a href="https://app.kiezcoins.de/calendar/?sprache=en">KiezCoins Calendar</a> in your browser and create an account.'],
      ['Tippe auf <strong>„Kalender teilen“</strong> und schicke den Einladungslink an Deine Familie, Deine WG oder Deine:n Partner:in.', 'Tap <strong>“Share calendar”</strong> and send the invitation link to your family, flatmates or partner.'],
      ['Trage einen Termin ein und wähle den gemeinsamen Kalender.', 'Add an event and choose the shared calendar.'],
    ],
  },
  {
    h: ['Was er nicht kann', 'What it can’t do'],
    punkte: [
      ['Verbundene Kalender werden nur gelesen. Ihre Termine lassen sich weiter in Google, iCloud oder Outlook ändern.', 'Connected calendars are read-only. You still edit those events in Google, iCloud or Outlook.'],
    ],
  },
];

export const fragen = [
  {
    q: ['Ist der gemeinsame Kalender kostenlos?', 'Is the shared calendar free?'],
    a: ['Ja, ohne Werbung und ohne Tracking. Deine Daten liegen auf Servern in der EU.', 'Yes, with no ads and no tracking. Your data is stored on servers in the EU.'],
  },
  {
    q: ['Braucht jede Person ein Konto?', 'Does everyone need an account?'],
    a: ['Ja, jede Person braucht ein kostenloses Konto. Der Einladungslink führt direkt dorthin.', 'Yes, everyone needs a free account. The invitation link leads straight there.'],
  },
  {
    // CalendarSettings.tsx: feedLinks (Abo-Link)
    q: ['Kommen die gemeinsamen Termine in meinen Google Kalender?', 'Do shared events show up in my Google Calendar?'],
    a: ['Ja, über den Abo-Link unter „Dein Konto“. Google Kalender ruft ihn regelmäßig ab. Neue Termine erscheinen dort nach bis zu einem Tag.', 'Yes, via the subscription link under “Your account”. Google Calendar fetches it regularly. New events show up there within a day.'],
  },
];

export const karte = {
  titel: ['Gemeinsamen Kalender ausprobieren', 'Try the shared calendar'],
  text: ['KiezCoins Calendar läuft im Browser, ohne Installation.', 'KiezCoins Calendar runs in your browser, no install needed.'],
};
