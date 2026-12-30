// Seite /de/kalender-app und /en/calendar-app (Maria Arkadieff, 22.12.2026; seit 29.12.2026 für KiezCoins Calendar mit
// der echten App im Telefon, Maria: „Die Seite updaten … aktuelle App mit einer begrenzten lokalen DB“). Suchbegriffe laut
// Ahrefs, Deutschland: „kalender app“ und „kalender app kostenlos“ je über 1.000 im Monat.
// Es steht nur drauf, was die Browser-Fassung des Kalenders in main kann (Stand 30.12.2026, nach #1433):
// Tag, 3 Tage und Woche (apps/kalender/components/ViewSwitch.tsx), Stapel, Habits, Stats, Feed mit eigenen Posts,
// Termine und Aufgaben mit Ort und geschätzter Fahrzeit (packages/routine/TravelFields.tsx), passende Zeit für Aufgaben
// ohne Uhrzeit (Blatt I, packages/daten/data/suggestTimes.ts), Kalender teilen (apps/kalender/app/teilen.tsx, gruppe.tsx,
// eintrag.tsx), verbundene Kalender und Abo-Link (packages/routine/CalendarSettings.tsx). Seit 30.12.: „Zu Fuß“ (#1418),
// „Von hier schätzen“ im Termin, nur in den 12 Stunden vor Beginn (apps/kalender/components/TravelFromHere.tsx, #1428),
// Vorschläge greifen und einschieben (#1433), Termine aus einer eingefügten Nachricht (apps/kalender/app/aus-nachricht.tsx).
// Weiterleiten aus dem Messenger geht nur mit den Apps fürs Handy, darum steht hier „eingefügt“. Kalender des Geräts lesen nur
// die Apps fürs Handy; die gibt es noch nicht, darum steht es hier nicht.

import { kalenderLink } from '../kalender-adresse.mjs';

export const stand = '2026-12-30';
export const pfad = ['/de/kalender-app', '/en/calendar-app'];
export const kurz = ['Kalender', 'Calendar'];
// Bildschirm aus der Vorführung des Kalenders (Beispieldaten, 2026-12-29), Datei scripts/site/bildschirme/kalender-tag.webp.
// Er steht da, bis die echte App im Telefon geladen ist, und ohne JavaScript.
export const bild = {
  datei: 'kalender-tag.webp',
  alt: [
    'Tagesansicht „Heute“ in KiezCoins Calendar: Termine, Aufgaben und Habits nach Uhrzeit, darüber die Wahl zwischen 1, 3 und 7 Tagen, Stapel, Habits, Stats und Feed',
    'The “Today” view in KiezCoins Calendar: events, tasks and habits by time, with the choice of 1, 3 or 7 days, stacks, habits, stats and feed above',
  ],
};
// Echte App im Telefon: Vorführung mit kleiner Datenbank im Arbeitsspeicher (packages/daten/lib/presentationKalender.ts)
export const vorfuehrung = {
  // Die Vorführung zeigt die Sprache der Seite, unabhängig von der Sprache des Browsers
  src: [kalenderLink(0, '/vorfuehrung?sprache=de'), kalenderLink(1, '/vorfuehrung')],
  titel: ['KiezCoins Calendar mit Beispieldaten', 'KiezCoins Calendar with sample data'],
  hinweis: [
    'Probier die echte App mit Beispieldaten aus. Beim Neuladen verschwindet alles, was Du eingetragen hast.',
    'Try the real app with sample data. Everything you add disappears when you reload.',
  ],
};
export const kategorie = 'ProductivityApplication';
export const app = { href: [kalenderLink(0), kalenderLink(1)] };

export const titel = ['Kalender und To-dos in einer App', 'Your calendar and to-dos in one app'];

export const beschreibung = [
  'Kostenlose Kalender-App ohne Werbung: Termine, Aufgaben und Habits in einer Ansicht. Google Kalender, iCloud und Outlook verbinden und Kalender mit Familie oder Freunden teilen.',
  'Free calendar app with no ads: events, tasks and habits in one view. Connect Google Calendar, iCloud and Outlook, and share calendars with family or friends.',
];

export const vorspann = [
  '<strong>KiezCoins Calendar</strong> ist eine kostenlose <strong>Kalender-App</strong> ohne Werbung. Deine Termine, Aufgaben und Habits stehen zusammen in Deinem Tag, auch die Termine aus <strong>Google Kalender</strong> und anderen Kalendern.',
  '<strong>KiezCoins Calendar</strong> is a free <strong>calendar app</strong> with no ads. Your events, tasks and habits come together in your day, along with events from <strong>Google Calendar</strong> and other calendars.',
];

export const abschnitte = [
  {
    h: ['Was Du damit machen kannst', 'What you can do with it'],
    // Als schwebende Themen (Maria, 29.12.2026: „schwebende Themencluster … Geht jemand drüber, erscheinen ebenfalls
    // schwebend handgezeichnete Bubbles mit einzelnen Punkten“). Ein Satz je Blase.
    // `bild`: Klartext-Icon der App über dem Namen (Maria, 30.12.2026: „Icons und Zeichnungen … für diese großen Themen“).
    cluster: [
      {
        // Maria, 2026-12-29, 22:35 (Pin auf „Dein Tag“)
        name: ['Exzellent organisiert durch den Tag', 'Excellently organized all day'],
        bild: 'crown',
        punkte: [
          ['Termine, Aufgaben und Habits stehen nach Uhrzeit in einer Ansicht, für <strong>einen Tag, drei Tage oder eine Woche</strong>.', 'Events, tasks and habits appear by time in one view, for <strong>one day, three days or a week</strong>.'],
          ['Für Aufgaben ohne Uhrzeit schlägt die App eine <strong>passende Zeit</strong> vor, in der Du frei bist.', 'For tasks without a time, the app suggests a <strong>good time</strong> when you’re free.'],
          ['Passt Dir die Zeit nicht, <strong>schiebst Du die Aufgabe dorthin, wo sie besser passt</strong>.', 'If the time doesn’t work, <strong>move the task to where it fits better</strong>.'],
          // Maria Arkadieff, 2026-12-30, 12:46: Fahrzeit „geht bitte zu excellent organised - und kürzen“; Standort steht daneben
          ['Du siehst, <strong>wann Du losgehen musst</strong>&nbsp;– mit Rad, Bahn, Auto oder zu Fuß.', 'See <strong>when to leave</strong>, by bike, transit, car or on foot.'],
          // Maria Arkadieff, 2026-12-30, 12:47: „The app will estimate the travel time from your current location, if you want so.“ (gekürzt)
          ['Wenn Du möchtest, wird die App die Wegzeit <strong>von Deinem Standort aus</strong> schätzen.', 'If you like, the app estimates travel time <strong>from your current location</strong>.'],
        ],
      },
      {
        name: ['Termine', 'Events'],
        bild: 'calendar',
        punkte: [
          ['Fügst Du eine <strong>Nachricht aus WhatsApp, Telegram oder einem anderen Messenger</strong> ein, erstellt die App daraus einen Termin.', 'When you paste a <strong>message from WhatsApp, Telegram or another messenger</strong>, the app turns it into an event.'],
          ['Du kannst Deinem Kalender <strong>Deadlines</strong> hinzufügen.', 'You can add <strong>deadlines</strong> to your calendar.'],
          ['Du kannst Termine und Deadlines <strong>priorisieren</strong>.', 'You can <strong>prioritize</strong> events and deadlines.'],
        ],
      },
      {
        name: ['Aufgaben und Habits', 'Tasks and habits'],
        bild: 'thumbs-up',
        punkte: [
          ['Aufgaben ohne Datum <strong>sammelst Du nach Themen</strong>, zum Beispiel „Haushalt“ oder „Arbeit“.', 'You <strong>group tasks without a date by topic</strong>, for example “Home” or “Work”.'],
          ['Du kannst <strong>Habits</strong> für feste Wochentage oder eine feste Anzahl pro Woche anlegen und mit einem Tippen abhaken.', 'You can set up <strong>habits</strong> for fixed weekdays or a number of times per week and check them off with one tap.'],
          ['Du siehst auf einen Blick, <strong>wie Deine Woche gelaufen ist</strong>.', 'You see at a glance <strong>how your week went</strong>.'],
        ],
      },
      {
        name: ['Gemeinsam', 'Together'],
        bild: 'friends',
        punkte: [
          ['Du kannst einen <strong>Kalender mit Familie, Freunden oder einer Gruppe teilen</strong>. Mehr dazu beim <a href="{gemeinsamer-kalender}">gemeinsamen Kalender</a>.', 'You can <strong>share a calendar with family, friends or a group</strong>. More on the <a href="{gemeinsamer-kalender}">shared calendar</a> page.'],
          ['Bei gemeinsamen Terminen können Menschen in Deiner Gruppe <strong>ab- oder zusagen</strong>.', 'For shared events, people in your group can <strong>accept or decline</strong>.'],
          // Maria Arkadieff, 2026-12-30, 12:43: „sharing responsibilities made simple.“, als Ergänzung (Deutsch: Vorschlag)
          ['<strong>Verantwortung teilen</strong>, leicht gemacht.', '<strong>Sharing responsibilities</strong> made simple.'],
          // Maria Arkadieff, 2026-12-30, 12:44 (Bindestrich als Punkt); geht über „Nur, wann Du Zeit hast“ (packages/routine/GroupCalendar.tsx)
          ['Du kannst Menschen in Deiner Gruppe <strong>zeigen, wann Du frei bist</strong>. Einfach gemeinsam planen!', 'You can <strong>show people in your group when you’re free</strong>. Planning together made easy!'],
        ],
      },
      {
        // Maria, 2026-12-29, 22:35: „Alle Kalender an einem Ort (bei uns)“; „bei uns“ gelesen als Erläuterung, nicht als Teil des Namens
        name: ['Alle Kalender an einem Ort', 'All your calendars in one place'],
        bild: 'map-pin',
        punkte: [
          ['Du kannst in wenigen Sekunden Termine aus <strong>Google Kalender, iCloud und Outlook</strong> importieren.', 'You can import events from <strong>Google Calendar, iCloud and Outlook</strong> in a few seconds.'],
          ['Deine Termine aus KiezCoins Calendar erscheinen auch in <strong>Deinem gewohnten Kalender</strong>.', 'Your KiezCoins Calendar events also show up in <strong>the calendar you already use</strong>.'],
        ],
      },
      {
        // Maria Arkadieff, 2026-12-30, 12:42: „Feature missing? We will very probably implement it for you on request.“
        // Deutsch: Vorschlag; „auf Anfrage“ führt zur Mail-Adresse der Webseite.
        name: ['Fehlt eine Funktion?', 'Feature missing?'],
        bild: 'questionmark',
        punkte: [
          ['Wir bauen sie Dir sehr wahrscheinlich <a href="mailto:kontakt@kiezcoins.de?subject=Wunsch%20f%C3%BCr%20KiezCoins%20Calendar">auf Anfrage</a> ein.', 'We will very probably implement it for you <a href="mailto:kontakt@kiezcoins.de?subject=Feature%20request%20for%20KiezCoins%20Calendar">on request</a>.'],
        ],
      },
    ],
  },
  {
    h: ['So fängst Du an', 'How to get started'],
    nummeriert: true,
    punkte: [
      [`Öffne <a href="${kalenderLink(0)}">KiezCoins Calendar</a> und lege ein Konto an. Mit Deinem Konto von KiezCoins kannst Du Dich direkt anmelden.`, `Open <a href="${kalenderLink(1)}">KiezCoins Calendar</a> and create an account. If you have a KiezCoins account, you can sign in with it right away.`],
      ['Verbinde Google Kalender, iCloud oder Outlook. Die App zeigt Dir, wo Du die iCal-Adresse Deines Kalenders findest.', 'Connect Google Calendar, iCloud or Outlook. The app shows you where to find your calendar’s iCal address.'],
      ['Tippe auf <strong>„Neuer Termin“</strong>. Dein Termin erscheint in Deinem Tag, zwischen Deinen Aufgaben und Habits.', 'Tap <strong>“New event”</strong>. Your event appears in your day, between your tasks and habits.'],
    ],
  },
];

export const fragen = [
  {
    q: ['Ist die Kalender-App kostenlos?', 'Is the calendar app free?'],
    a: ['Ja. KiezCoins Calendar ist kostenlos, ohne Werbung und ohne Tracking. Deine Daten liegen auf Servern in der EU.', 'Yes. KiezCoins Calendar is free, with no ads and no tracking. Your data is stored on servers in the EU.'],
  },
  {
    q: ['Kann ich auch Aufgaben und Habits eintragen?', 'Can I add tasks and habits too?'],
    a: ['Ja, KiezCoins Calendar ist genau dafür gemacht. Mehr dazu auf den Seiten <a href="{to-do-liste}">To-do-Liste</a> und <a href="{habit-tracker}">Habit Tracker</a>.', 'Yes, KiezCoins Calendar is made for exactly that. More on the <a href="{to-do-liste}">to-do list</a> and <a href="{habit-tracker}">habit tracker</a> pages.'],
  },
  {
    q: ['Was ist KiezCoins?', 'What is KiezCoins?'],
    a: [
      'KiezCoins ist ein pro-soziales Netzwerk für Deinen Kiez, mit Posts, Terminen, Gruppen und kleinen Challenges. KiezCoins Calendar nutzt dasselbe Konto. Mehr in den <a href="/de/faq">Fragen und Antworten</a>.',
      'KiezCoins is a prosocial network for your neighborhood, with posts, events, groups and small challenges. KiezCoins Calendar uses the same account. More in the <a href="/en/faq">questions and answers</a>.',
    ],
  },
];

export const karte = {
  titel: ['Kalender ausprobieren', 'Try the calendar'],
  text: ['Du kannst KiezCoins Calendar direkt im Browser nutzen, ohne Installation.', 'You can use KiezCoins Calendar right in your browser, no install needed.'],
};
