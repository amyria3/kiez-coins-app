// ENTWURF (Maria Arkadieff, 2026-12-28, Plan „Suchseiten Habit Tracker und Gemeinsamer Kalender“,
// https://claude.ai/artifact/UmGDgX3AgtRDnZYi49Mrj4; 2026-12-30: „Können wir dafür sorgen, dass Google bei Shared Calendar
// auf unsere Seite führt?“). Wird nur mit KC_ENTWURF=1 gebaut, nie auf kiezcoins.de. Live erst nach Marias Ja.
//
// Suchfragen dahinter (Ahrefs, 2026-12-22): „gemeinsamer kalender (app)“ und „familienkalender (app)“ je über 1.000 im
// Monat, „kalender app für paare“ und „digitaler familienkalender“ über 100, englisch „shared calendar app“ über 1.000.
// Dazu „WG Kalender“ und „gemeinsamen Kalender einrichten“ (KI-Antwort von Google, Marias Bildschirmfoto 2026-12-30).
// Abgrenzung zu /de/kalender-app: dort „Kalender App“, hier nur „gemeinsamer Kalender“; Titel, Überschrift und Text
// nennen „Kalender-App“ nicht als Hauptbegriff, die Kalender-Seite verlinkt hierher (Abschnitt „Gemeinsam“).
//
// Marias Maßstab (2026-12-30): verständlich für jemanden, der den Kalender noch nicht hat, Nutzen statt Bedienung. Zwei
// Sätze sind ihre: „Verantwortung teilen, ganz einfach.“ und „Du kannst Menschen in Deiner Gruppe zeigen, wann Du frei
// bist – einfach gemeinsam planen!“
//
// Es steht nur drauf, was die Browser-Fassung von KiezCoins Calendar kann (main 30eb271b, 2026-12-30):
//   Kalender teilen: apps/kalender/app/teilen.tsx (Name, eigener Name), gruppe.tsx (Wer gehört dazu, Einladen per Link,
//     QR-Code oder Passcode über packages/routine/InviteFan.tsx, höchstens 27 Personen wie group_max_members()).
//   Was die anderen sehen, wer eintragen darf, im Kalender zeigen: packages/routine/GroupCalendar.tsx
//     (Nichts / Nur, wann Du Zeit hast / Alle Termine mit Titel; Alle im Kalender / Nur Du).
//   Eintragen mit „Wer ist dabei?“, auch an festen Wochentagen: packages/routine/ReminderForm.tsx, save_group_entry.
//   „Bin dabei“ / „Kann nicht“; Aufgabe ohne eingetragene Person hakt eine:r für alle ab, „Erledigt von …“:
//     apps/kalender/components/GroupEntryDetail.tsx, DayList.tsx.
//   „{name} hat keine Zeit“ als blasse Fläche in 3 Tage und Woche: apps/kalender/components/TimeGrid.tsx, calendar_busy.
// Bewusst nicht drauf: gemeinsame Einträge im Abo-Link (supabase/functions/kalender liest nur `reminders`), Mitteilungen
// (im Browser nicht geprüft), Kinder ohne Konto.
//
// Belege zu anderen Apps (2026-12-30):
//   Google Kalender teilt je Kalender an E-Mail-Adressen, mit Stufen von „nur frei/belegt“ bis „Änderungen vornehmen“:
//   https://support.google.com/calendar/answer/37082
//   TimeTree zeigt in der kostenlosen Fassung Werbung, Premium nimmt sie weg:
//   https://support.timetreeapp.com/hc/en-us/articles/360000290802-How-much-does-TimeTree-cost

import { kalenderLink } from '../../kalender-adresse.mjs';
export const entwurf = true;
export const stand = '2026-12-30';
export const pfad = ['/de/gemeinsamer-kalender', '/en/shared-calendar'];
export const kurz = ['Gemeinsamer Kalender', 'Shared calendar'];
// Bildschirm aus der Browser-Fassung des Kalenders mit Beispieldaten (2026-12-30)
export const bild = {
  datei: 'kalender-gemeinsam.webp',
  alt: [
    'Termin „Elternabend“ im gemeinsamen Kalender „Familie“: Kim ist dabei, Deine Antwort ist noch offen, unten „Kann nicht“ und „Bin dabei“',
    'The event “Parents’ evening” in the shared calendar “Family”: Kim is in, your answer is still open, with “Can’t make it” and “I’m in” below',
  ],
};
export const kategorie = 'ProductivityApplication';
// Weg zur App: die Browser-Fassung des Kalenders, nicht KiezCoins
export const app = { href: [kalenderLink(0), kalenderLink(1)] };

export const titel = ['Gemeinsamer Kalender für Familie, Paare und WG', 'A shared calendar for families, couples and flatmates'];

export const beschreibung = [
  'Kostenloser gemeinsamer Kalender: zusammen planen, sehen, wer dabei ist, und zeigen, wann Du frei bist, ohne alles zu verraten. Für Familie, Paare, WG und Gruppen. Ohne Werbung.',
  'Free shared calendar: plan together, see who’s in, and show when you’re free without giving everything away. For families, couples, flatmates and groups. No ads.',
];

export const vorspann = [
  'Mit <strong>KiezCoins Calendar</strong> plant Ihr zusammen: Familie, Paar, WG oder Verein. Gemeinsame Termine und Aufgaben stehen bei allen im Kalender, neben den eigenen. <strong>Verantwortung teilen, ganz einfach.</strong> Kostenlos und ohne Werbung.',
  'With <strong>KiezCoins Calendar</strong> you plan together: family, couple, flatmates or club. Shared events and tasks show up in everyone’s calendar, next to their own. <strong>Sharing responsibilities made simple.</strong> Free and with no ads.',
];

export const abschnitte = [
  {
    h: ['Für wen', 'Who it’s for'],
    punkte: [
      ['<strong>Familien:</strong> Elternabend, Fußballtraining und der Besuch bei Oma stehen bei allen im Kalender. Niemand muss mehr nachfragen.', '<strong>Families:</strong> parents’ evening, football practice and the visit to Grandma are in everyone’s calendar. Nobody has to ask again.'],
      ['<strong>Paare:</strong> „Samstag Kino?“ steht im Kalender, und mit einem Tippen ist klar, ob Ihr beide dabei seid.', '<strong>Couples:</strong> “Cinema on Saturday?” is in the calendar, and one tap makes it clear whether you’re both in.'],
      ['<strong>WGs:</strong> Müll rausbringen jeden Dienstag. Wer es erledigt, hakt es für alle ab, und alle sehen, wer es war.', '<strong>Flatmates:</strong> take the bins out every Tuesday. Whoever does it ticks it off for everyone, and everyone sees who it was.'],
      ['<strong>Gruppen und Vereine:</strong> Proben, Treffen und Dienste für bis zu 27 Personen an einem Ort.', '<strong>Groups and clubs:</strong> rehearsals, meetings and rotas for up to 27 people in one place.'],
    ],
  },
  {
    h: ['Was Ihr davon habt', 'What you get'],
    punkte: [
      ['<strong>Alle wissen Bescheid:</strong> Gemeinsame Termine stehen bei allen im eigenen Kalender, neben dem, was jede:r sonst vorhat.', '<strong>Everyone’s in the loop:</strong> shared events show up in each person’s own calendar, next to whatever else they have on.'],
      ['<strong>Klar, wer kommt:</strong> Bei jedem Termin sagt jede Person „Bin dabei“ oder „Kann nicht“.', '<strong>Clear who’s coming:</strong> for each event, everyone says “I’m in” or “Can’t make it”.'],
      ['<strong>Zeigen, wann Du frei bist:</strong> Du kannst Menschen in Deiner Gruppe zeigen, wann Du Zeit hast, und einfach gemeinsam planen. Was Du vorhast, bleibt Deine Sache.', '<strong>Show when you’re free:</strong> you can show people in your group when you have time and simply plan together. What you’re doing stays your business.'],
      ['<strong>Alles in einem Tag:</strong> Deine Termine, Aufgaben und Habits stehen neben den gemeinsamen, auch Termine aus Google Kalender, iCloud oder Outlook.', '<strong>Everything in one day:</strong> your events, tasks and habits sit next to the shared ones, along with events from Google Calendar, iCloud or Outlook.'],
    ],
  },
  {
    h: ['Was die anderen von Dir sehen', 'What the others see of you'],
    punkte: [
      ['Das bestimmst Du für jeden gemeinsamen Kalender selbst: <strong>nichts</strong>, <strong>nur, wann Du Zeit hast</strong>, oder <strong>alle Termine mit Titel</strong>.', 'You decide for each shared calendar: <strong>nothing</strong>, <strong>only when you’re free</strong>, or <strong>all events with titles</strong>.'],
      ['Bei „Nur, wann Du Zeit hast“ steht bei den anderen zum Beispiel „Kim hat keine Zeit“, aber nicht, was Kim vorhat.', 'With “only when you’re free”, the others see for example “Kim is busy”, but not what Kim is doing.'],
    ],
  },
  {
    h: ['So richtest Du einen gemeinsamen Kalender ein', 'How to set up a shared calendar'],
    nummeriert: true,
    punkte: [
      [`Öffne <a href="${kalenderLink(0)}">KiezCoins Calendar</a> im Browser und lege ein kostenloses Konto an.`, `Open <a href="${kalenderLink(1)}">KiezCoins Calendar</a> in your browser and create a free account.`],
      ['Tippe in Deinen Kalendern auf <strong>„Kalender teilen“</strong> und gib ihm einen Namen, zum Beispiel „Familie“ oder „WG“.', 'In your calendars, tap <strong>“Share calendar”</strong> and give it a name, for example “Family” or “Flat”.'],
      ['Lade die anderen mit einem <strong>Link, QR-Code oder Passcode</strong> ein.', 'Invite the others with a <strong>link, QR code or passcode</strong>.'],
      ['Leg fest, was die anderen von Deinem Kalender sehen und wer eintragen darf: alle oder nur Du.', 'Choose what the others see of your calendar and who can add events: everyone or just you.'],
      ['Trag einen Termin ein, wähle den gemeinsamen Kalender und, wenn Du magst, wer dabei ist.', 'Add an event, pick the shared calendar and, if you like, who’s in.'],
    ],
  },
];

export const fragen = [
  {
    q: ['Ist der gemeinsame Kalender kostenlos?', 'Is the shared calendar free?'],
    a: ['Ja, für alle in der Gruppe, ohne Werbung und ohne Tracking. Eure Daten liegen auf Servern in der EU.', 'Yes, for everyone in the group, with no ads and no tracking. Your data is stored on servers in the EU.'],
  },
  {
    q: ['Braucht jede Person ein Konto?', 'Does everyone need an account?'],
    a: ['Ja, jede Person braucht ein kostenloses Konto. Mit dem Einladungslink legt man es an und ist gleich dabei.', 'Yes, everyone needs a free account. With the invitation link you create one and you’re in right away.'],
  },
  {
    q: ['Was ist anders als bei Google Kalender?', 'How is it different from Google Calendar?'],
    a: [
      'In Google Kalender gibst Du einen Kalender an E-Mail-Adressen frei. In KiezCoins Calendar lädst Du die Gruppe mit einem Link ein, und bei jedem Termin sieht man, wer dabei ist. Aufgaben für alle, wie der Müll, haken sich für alle ab. Deinen Google Kalender kannst Du dazu verbinden und behalten.',
      'In Google Calendar you share a calendar with email addresses. In KiezCoins Calendar you invite the group with a link, and every event shows who’s in. Tasks for everyone, like the bins, get ticked off for everyone. You can connect your Google Calendar and keep it.',
    ],
  },
  {
    q: ['Kommen die gemeinsamen Termine in meinen Google Kalender?', 'Do shared events show up in my Google Calendar?'],
    a: [
      'Noch nicht. Deine eigenen Termine aus KiezCoins Calendar kannst Du über einen Abo-Link in Google Kalender zeigen. Mehr zum Kalender auf der Seite <a href="{kalender}">Kalender-App</a>.',
      'Not yet. Your own KiezCoins Calendar events can show up in Google Calendar via a subscription link. More about the calendar on the <a href="{kalender}">calendar app</a> page.',
    ],
  },
];

export const karte = {
  titel: ['Gemeinsamen Kalender anlegen', 'Create a shared calendar'],
  text: ['KiezCoins Calendar läuft im Browser, ohne Installation.', 'KiezCoins Calendar runs in your browser, no install needed.'],
};
