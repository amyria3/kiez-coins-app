// Seite /de/kalender-app und /en/calendar-app (Maria Arkadieff, 22.12.2026; seit 29.12.2026 für KiezCoins Calendar mit
// der echten App im Telefon, Maria: „Die Seite updaten … aktuelle App mit einer begrenzten lokalen DB“). Suchbegriffe laut
// Ahrefs, Deutschland: „kalender app“ und „kalender app kostenlos“ je über 1.000 im Monat.
// Es steht nur drauf, was die Browser-Fassung des Kalenders in main kann (Stand 29.12.2026, nach #1381):
// Tag, 3 Tage und Woche (apps/kalender/components/ViewSwitch.tsx), Stapel, Habits, Stats, Feed mit eigenen Posts,
// Termine und Aufgaben mit Ort und geschätzter Fahrzeit (packages/routine/TravelFields.tsx), passende Zeit für Aufgaben
// ohne Uhrzeit (Blatt I, packages/daten/data/suggestTimes.ts), Kalender teilen (apps/kalender/app/teilen.tsx, gruppe.tsx,
// eintrag.tsx), verbundene Kalender und Abo-Link (packages/routine/CalendarSettings.tsx). Kalender des Geräts lesen nur
// die Apps fürs Handy; die gibt es noch nicht, darum steht es hier nicht.

import { kalenderLink } from '../kalender-adresse.mjs';

export const stand = '2026-12-29';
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
  src: [kalenderLink(0, '/vorfuehrung'), kalenderLink(1, '/vorfuehrung')],
  titel: ['KiezCoins Calendar mit Beispieldaten', 'KiezCoins Calendar with sample data'],
  hinweis: [
    'Die echte App mit Beispieldaten zum Ausprobieren. Was Du einträgst, verschwindet beim Neuladen.',
    'The real app with sample data to try out. Anything you add is gone when you reload.',
  ],
};
export const kategorie = 'ProductivityApplication';
export const app = { href: [kalenderLink(0), kalenderLink(1)] };

export const titel = ['Kalender und To-dos in einer App', 'Your calendar and to-dos in one app'];

export const beschreibung = [
  'Kostenlose Kalender-App: Termine, Aufgaben und Gewohnheiten in einer Tagesansicht, Google Kalender und jeden iCal-Kalender verbinden, Kalender mit Familie oder Freunden teilen. Ohne Werbung.',
  'Free calendar app: events, tasks and habits in one day view, connect Google Calendar or any iCal calendar, share a calendar with family or friends. No ads.',
];

export const vorspann = [
  '<strong>KiezCoins Calendar</strong> ist eine kostenlose <strong>Kalender-App</strong>. Deine Termine, Aufgaben und Gewohnheiten stehen in einem Tag, daneben die Termine aus <strong>Google Kalender</strong> und jedem anderen iCal-Kalender. Ohne Werbung, im Browser.',
  '<strong>KiezCoins Calendar</strong> is a free <strong>calendar app</strong>. Your events, tasks and habits sit in one day, next to events from <strong>Google Calendar</strong> and any other iCal calendar. No ads, in your browser.',
];

export const abschnitte = [
  {
    h: ['Was sie kann', 'What it does'],
    punkte: [
      ['<strong>Tag, 3 Tage oder Woche</strong>: Termine, Aufgaben und Gewohnheiten zusammen, nach Uhrzeit sortiert.', '<strong>Day, 3 days or week</strong>: events, tasks and habits together, sorted by time.'],
      ['Aufgaben ohne Uhrzeit bekommen eine <strong>passende Zeit</strong> vorgeschlagen, dort, wo Du frei hast.', 'Tasks without a time get a <strong>suggested time</strong> where you’re free.'],
      ['Aufgaben ohne Datum liegen auf <strong>Stapeln</strong>, etwa „Haushalt“ oder „Arbeit“.', 'Tasks without a date sit on <strong>stacks</strong>, like “Home” or “Work”.'],
      ['<strong>Habits</strong> an festen Wochentagen oder x-mal pro Woche, abhaken mit einem Tippen. <strong>„Stats“</strong> zeigt, wie es läuft.', '<strong>Habits</strong> on fixed weekdays or x times a week, ticked off with one tap. <strong>“Stats”</strong> shows how it’s going.'],
      ['Mit Ort schätzt die App die <strong>Fahrzeit</strong> von zu Hause, mit dem Rad, mit Bus und Bahn oder mit dem Auto.', 'With a place, the app estimates the <strong>travel time</strong> from home by bike, public transport or car.'],
      ['<strong>Kalender teilen</strong> mit Familie, Freunden oder einer Gruppe. Bei gemeinsamen Terminen sagst Du „Bin dabei“ oder „Kann nicht“.', '<strong>Share a calendar</strong> with family, friends or a group. For shared events you answer “I’m in” or “Can’t make it”.'],
      ['<strong>Kalender verbinden</strong> über ihre iCal-Adresse: Google Kalender, iCloud, Outlook und andere. Alles zurück in Deinen Kalender per <strong>Abo-Link</strong>.', '<strong>Connect calendars</strong> via their iCal address: Google Calendar, iCloud, Outlook and others. Everything back into your calendar via a <strong>subscription link</strong>.'],
    ],
  },
  {
    h: ['So geht es', 'How it works'],
    nummeriert: true,
    punkte: [
      [`Öffne <a href="${kalenderLink(0)}">KiezCoins Calendar</a> im Browser und lege ein Konto an. Wer KiezCoins nutzt, meldet sich mit demselben Konto an.`, `Open <a href="${kalenderLink(1)}">KiezCoins Calendar</a> in your browser and create an account. If you use KiezCoins, sign in with the same account.`],
      ['Verbinde Google, iCloud oder Outlook. Die App zeigt Dir, wo Du die iCal-Adresse findest.', 'Connect Google, iCloud or Outlook. The app shows you where to find the iCal address.'],
      ['Tippe auf <strong>„Neuer Termin“</strong>. Deine Termine erscheinen neben Deinen Aufgaben.', 'Tap <strong>“New event”</strong>. Your events appear next to your tasks.'],
    ],
  },
  {
    h: ['Was sie nicht kann', 'What it can’t do'],
    punkte: [
      ['Verbundene Kalender liest KiezCoins Calendar nur. Ändern und Einladen machst Du weiter in Deinem Kalender.', 'KiezCoins Calendar only reads connected calendars. You still edit events and send invitations in your own calendar.'],
      ['Vorerst läuft sie im Browser, auch auf dem Handy.', 'For now it runs in your browser, on your phone too.'],
    ],
  },
];

export const fragen = [
  {
    q: ['Ist die Kalender-App kostenlos?', 'Is the calendar app free?'],
    a: ['Ja, ohne Werbung und ohne Tracking. Deine Daten liegen auf Servern in der EU.', 'Yes, with no ads and no tracking. Your data is stored on servers in the EU.'],
  },
  {
    q: ['Kann ich auch Aufgaben und Gewohnheiten eintragen?', 'Can I add tasks and habits too?'],
    a: ['Ja, dafür ist sie gemacht. Mehr bei der <a href="{to-do-liste}">To-do-Liste</a> und beim <a href="{habit-tracker}">Habit Tracker</a>.', 'Yes, that’s what it’s for. More on the <a href="{to-do-liste}">to-do list</a> and <a href="{habit-tracker}">habit tracker</a> pages.'],
  },
  {
    q: ['Was ist KiezCoins?', 'What is KiezCoins?'],
    a: [
      'Ein pro-soziales Netzwerk für Deinen Kiez, mit Posts, Terminen, Gruppen und kleinen Challenges. KiezCoins Calendar nutzt dasselbe Konto. Mehr in den <a href="/de/faq">Fragen und Antworten</a>.',
      'A prosocial network for your neighbourhood, with posts, events, groups and small challenges. KiezCoins Calendar uses the same account. More in the <a href="/en/faq">questions and answers</a>.',
    ],
  },
];

export const karte = {
  titel: ['Kalender ausprobieren', 'Try the calendar'],
  text: ['KiezCoins Calendar läuft im Browser, ohne Installation.', 'KiezCoins Calendar runs in your browser, no install needed.'],
};
