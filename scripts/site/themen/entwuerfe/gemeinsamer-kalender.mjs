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
// Marias Maßstab (2026-12-30): verständlich für jemanden, der den Kalender noch nicht hat, Nutzen statt Bedienung;
// Standardsprache (design/Texte.md, Regel 21), Englisch amerikanisch. Zwei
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
    'The event “Elternabend” (parent-teacher night) in the shared calendar “Familie”: Kim is in, your answer is still open, with “Can’t make it” and “I’m in” below',
  ],
};
export const kategorie = 'ProductivityApplication';
// Weg zur App: die Browser-Fassung des Kalenders, nicht KiezCoins
export const app = { href: [kalenderLink(0), kalenderLink(1)] };

export const titel = ['Gemeinsamer Kalender für Familie, Paare und WG', 'A shared calendar for families, couples and roommates'];

export const beschreibung = [
  'Kostenloser gemeinsamer Kalender für Familie, Paare, WG und Gruppen. Plant Termine gemeinsam, seht, wer dabei ist, und zeigt, wann Ihr Zeit habt. Ohne Werbung.',
  'Free shared calendar for families, couples, roommates and groups. Plan events together, see who is coming and show when you are free. No ads.',
];

export const vorspann = [
  'Mit <strong>KiezCoins Calendar</strong> plant Ihr gemeinsam: als Familie, als Paar, in der WG oder im Verein. Gemeinsame Termine und Aufgaben stehen bei allen im Kalender, neben den eigenen. <strong>Verantwortung teilen, ganz einfach.</strong> Kostenlos und ohne Werbung.',
  'With <strong>KiezCoins Calendar</strong> you plan together as a family, a couple, roommates or a club. Shared events and tasks appear in everyone’s calendar, next to their own. <strong>Sharing responsibilities made simple.</strong> Free and without ads.',
];

export const abschnitte = [
  {
    h: ['Für wen', 'Who it’s for'],
    punkte: [
      ['<strong>Familien:</strong> Elternabend, Fußballtraining und der Besuch bei Oma stehen bei allen im Kalender. So wissen alle, was ansteht.', '<strong>Families:</strong> parent-teacher night, soccer practice and the visit to Grandma appear in everyone’s calendar. Everyone knows what is coming up.'],
      ['<strong>Paare:</strong> „Samstag ins Kino?“ steht im Kalender. Mit einem Tippen sagt Ihr beide zu oder ab.', '<strong>Couples:</strong> “Movie on Saturday?” is in the calendar. With one tap, you both say whether you are coming.'],
      ['<strong>WGs:</strong> „Müll hinausbringen“ steht jeden Dienstag im Kalender. Wer die Aufgabe erledigt, hakt sie für alle ab. Alle sehen, wer sie erledigt hat.', '<strong>Roommates:</strong> “Take out the trash” is in the calendar every Tuesday. Whoever does it checks it off for everyone. Everyone can see who did it.'],
      ['<strong>Gruppen und Vereine:</strong> Proben, Treffen und Dienstpläne für bis zu 27 Personen stehen an einem Ort.', '<strong>Groups and clubs:</strong> rehearsals, meetings and schedules for up to 27 people in one place.'],
    ],
  },
  {
    h: ['Was Ihr davon habt', 'What you get'],
    punkte: [
      ['<strong>Ein gemeinsamer Überblick:</strong> Gemeinsame Termine stehen bei allen im eigenen Kalender, neben den übrigen Terminen.', '<strong>A shared overview:</strong> shared events appear in each person’s own calendar, next to their other events.'],
      ['<strong>Klare Zusagen:</strong> Bei jedem Termin antwortet jede Person mit „Bin dabei“ oder „Kann nicht“.', '<strong>Clear answers:</strong> for every event, each person answers “I’m in” or “Can’t make it”.'],
      ['<strong>Zeigen, wann Du frei bist:</strong> Du kannst Menschen in Deiner Gruppe zeigen, wann Du frei bist. Einfach gemeinsam planen! Was Du vorhast, sehen die anderen nur, wenn Du es freigibst.', '<strong>Show when you are free:</strong> you can show people in your group when you are free. Planning together made easy! Others only see what you have planned if you choose to share it.'],
      ['<strong>Alles in einem Tag:</strong> Deine Termine, Aufgaben und Habits stehen neben den gemeinsamen. Auch Termine aus Google Kalender, iCloud oder Outlook erscheinen dort.', '<strong>Everything in one day:</strong> your events, tasks and habits appear next to the shared ones. Events from Google Calendar, iCloud or Outlook appear there too.'],
    ],
  },
  {
    h: ['Was die anderen von Dir sehen', 'What others see of your calendar'],
    punkte: [
      ['Das legst Du für jeden gemeinsamen Kalender selbst fest: <strong>nichts</strong>, <strong>nur, wann Du Zeit hast</strong>, oder <strong>alle Termine mit Titel</strong>.', 'You decide for each shared calendar: <strong>nothing</strong>, <strong>only when you are free</strong>, or <strong>all events with their titles</strong>.'],
      ['Bei „Nur, wann Du Zeit hast“ sehen die anderen zum Beispiel „Kim hat keine Zeit“. Was Kim vorhat, sehen sie nicht.', 'With “only when you are free”, others see for example “Kim isn’t free”. They do not see what Kim has planned.'],
    ],
  },
  {
    h: ['So richtest Du einen gemeinsamen Kalender ein', 'How to set up a shared calendar'],
    nummeriert: true,
    punkte: [
      [`Öffne <a href="${kalenderLink(0)}">KiezCoins Calendar</a> im Browser und lege ein kostenloses Konto an.`, `Open <a href="${kalenderLink(1)}">KiezCoins Calendar</a> in your browser and create a free account.`],
      ['Tippe in Deinen Kalendern auf <strong>„Kalender teilen“</strong> und gib dem Kalender einen Namen, zum Beispiel „Familie“ oder „WG“.', 'In your calendars, tap <strong>“Share calendar”</strong> and give the calendar a name, for example “Family” or “Roommates”.'],
      ['Lade die anderen mit einem <strong>Link, QR-Code oder Passcode</strong> ein.', 'Invite the others with a <strong>link, QR code or passcode</strong>.'],
      ['Lege fest, was die anderen von Deinem Kalender sehen. Lege außerdem fest, wer Termine eintragen darf: alle oder nur Du.', 'Choose what others see of your calendar. Also choose who can add events: everyone or only you.'],
      ['Trage einen Termin ein und wähle den gemeinsamen Kalender. Wenn Du möchtest, wählst Du auch aus, wer dabei ist.', 'Add an event and select the shared calendar. If you want, you can also select who is taking part.'],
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
    a: ['Ja, jede Person braucht ein kostenloses Konto. Über den Einladungslink legt die eingeladene Person ein Konto an und tritt dem Kalender direkt bei.', 'Yes, everyone needs a free account. With the invitation link, the invited person creates an account and joins the calendar directly.'],
  },
  {
    q: ['Was ist anders als bei Google Kalender?', 'How is it different from Google Calendar?'],
    a: [
      'In Google Kalender gibst Du einen Kalender an E-Mail-Adressen frei. In KiezCoins Calendar lädst Du die Gruppe mit einem Link ein. Bei jedem Termin sieht man, wer dabei ist. Eine Aufgabe für alle, zum Beispiel der Müll, ist für alle erledigt, sobald eine Person sie abhakt. Deinen Google Kalender kannst Du verbinden und weiter nutzen.',
      'In Google Calendar, you share a calendar with email addresses. In KiezCoins Calendar, you invite the group with a link. Every event shows who is coming. A task for everyone, like the trash, is done for everyone as soon as one person checks it off. You can connect your Google Calendar and keep using it.',
    ],
  },
  {
    q: ['Kommen die gemeinsamen Termine in meinen Google Kalender?', 'Do shared events show up in my Google Calendar?'],
    a: [
      'Noch nicht. Deine eigenen Termine aus KiezCoins Calendar erscheinen über einen Abo-Link in Google Kalender. Mehr zum Kalender steht auf der Seite <a href="{kalender}">Kalender-App</a>.',
      'Not yet. Your own KiezCoins Calendar events appear in Google Calendar through a subscription link. You can read more on the <a href="{kalender}">calendar app</a> page.',
    ],
  },
];

export const karte = {
  titel: ['Gemeinsamen Kalender anlegen', 'Create a shared calendar'],
  text: ['KiezCoins Calendar läuft im Browser, ohne Installation.', 'KiezCoins Calendar runs in your browser, with no installation.'],
};
