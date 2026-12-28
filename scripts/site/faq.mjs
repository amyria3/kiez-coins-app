// Fragen und Antworten für /de/faq und /en/faq (Daria, 07.12.2026: „Bereite eine FAQ Seite vor“).
//
// Zwei Quellen:
// 1. Die Abschnitte zur Sichtbarkeit kommen unverändert aus src/data/privacy.ts (PRIVACY_FAQ). Dort steht der einzige
//    Wortlaut zu Stufen, Ausgeblendetem und Suchmaschinen; die Webseite schreibt ihn nicht ein zweites Mal.
//    Die englische Fassung steht unten in `privatheitEn`, Schlüssel ist der deutsche Text. Ändert sich ein Satz in
//    privacy.ts, warnt der Build („FAQ: … ohne englische Fassung“), bis die Übersetzung nachgezogen ist.
// 2. Alles andere steht hier, je Eintrag Deutsch und Englisch. Nur Angaben, die die App heute so hat; Quelle in den
//    Kommentaren.
//
// Englisch von Hand, mit den Begriffen aus packages/sprache/i18n/glossar.json: Schaufenster = showcase, Digitale Visitenkarte =
// Digital Business Card. Die Stufen heißen auf Englisch „Democratic“, „A bit more exclusive“, „Conspiratorial“.
// Antworten dürfen Links enthalten (HTML), Fragen nicht.

export const vorher = [
  {
    heading: ['KiezCoins', 'KiezCoins'],
    items: [
      {
        // Startseite, „Wieso Du einen Wechsel erwägen solltest“
        q: ['Was ist KiezCoins?', 'What is KiezCoins?'],
        a: [
          'Ein pro-soziales Netzwerk für Deinen Kiez. Du teilst Posts und Termine, stellst kleine Challenges und erledigst Aufgaben, für Dich, in Gruppen, im Kiez oder landesweit. Dein Feed sortiert nach Nähe und Zeit.',
          'A prosocial network for your neighbourhood. You share posts and events, set small challenges and get tasks done, for yourself, in groups, in your neighbourhood or nationwide. Your feed is sorted by distance and time.',
        ],
      },
      {
        // src/data/legal.ts: „Die App ist eine Testversion und kostenlos.“; Startseite: keine Werbung, Finanzierung
        q: ['Was kostet KiezCoins?', 'What does KiezCoins cost?'],
        a: [
          'Nichts. KiezCoins ist in der Testphase und kostenlos, auch das Schaufenster für Läden, Cafés und Vereine. Es gibt keine Werbung. Wie sich KiezCoins später finanziert, steht in der <a href="/finanzierung">ganzen Rechnung</a>.',
          'Nothing. KiezCoins is in its test phase and free, including the showcase for shops, cafés and clubs. There are no ads. How KiezCoins will be funded later is set out in the <a href="/en/finanzierung">full calculation</a>.',
        ],
      },
      {
        // Startseite, Abschnitt Download; App Store und Google Play laut Projektstand noch nicht offen
        q: ['Auf welchen Geräten läuft KiezCoins?', 'Which devices does KiezCoins run on?'],
        a: [
          'Auf Android lädst Du die App <a href="/#android">direkt von dieser Seite</a>, bald auch aus Google Play. Auf dem iPhone läuft KiezCoins als <a href="/#iphone">Web-App in Safari</a>, bis die App im App Store ist. Am Computer öffnest Du KiezCoins im Browser unter <a href="https://app.kiezcoins.de">app.kiezcoins.de</a>.',
          'On Android, you download the app <a href="/en/#android">straight from this website</a>, soon from Google Play as well. On the iPhone, KiezCoins runs as a <a href="/en/#iphone">web app in Safari</a> until the app is in the App Store. On a computer, open KiezCoins in your browser at <a href="https://app.kiezcoins.de?sprache=en">app.kiezcoins.de</a>.',
        ],
      },
      {
        // src/data/auth.tsx: signInWithOtp, Code per Mail; Startseite: „ohne ein Konto“ ausprobieren
        q: ['Wie melde ich mich an?', 'How do I sign in?'],
        a: [
          'Mit Deiner E-Mail-Adresse. KiezCoins schickt Dir einen Code, den gibst Du in der App ein. Du brauchst kein Passwort. Im Browser kannst Du KiezCoins auch ohne Konto ausprobieren.',
          'With your email address. KiezCoins sends you a code, which you enter in the app. You don’t need a password. In the browser, you can also try KiezCoins without an account.',
        ],
      },
      {
        // Startseite, „Wieso Du einen Wechsel erwägen solltest“
        q: ['Wo liegen meine Daten?', 'Where is my data stored?'],
        a: [
          'Auf Servern in der EU, und dort bleiben sie. Wir verkaufen Deine Daten nicht und nutzen sie nicht, um KI zu trainieren. Alles Weitere steht im <a href="/datenschutz">Datenschutz</a>.',
          'On servers in the EU, and that’s where it stays. We don’t sell your data and don’t use it to train AI. Everything else is in our <a href="/datenschutz">privacy policy</a>.',
        ],
      },
    ],
  },
  {
    heading: ['Gruppen', 'Groups'],
    items: [
      {
        // Projektnotiz gruppen-grenzen: 27 Mitglieder je Gruppe, 10 Gruppen je Person
        q: ['Wie groß ist eine Gruppe?', 'How big can a group be?'],
        a: [
          'Eine Gruppe hat bis zu 27 Mitglieder. Du selbst kannst in bis zu 10 Gruppen sein.',
          'A group has up to 27 members. You can be in up to 10 groups yourself.',
        ],
      },
      {
        // GROUP_LEVEL_TEXT in src/data/privacy.ts
        q: ['Wie komme ich in eine Gruppe?', 'How do I join a group?'],
        a: [
          'Mit Code, Link, QR-Code oder Einladung von jemandem aus der Gruppe. Steht die Gruppe auf „Etwas exklusiver“, findest Du sie auch in KiezCoins und kannst den Beitritt anfragen.',
          'With a code, link, QR code or an invitation from someone in the group. If the group is set to “A bit more exclusive”, you can also find it in KiezCoins and ask to join.',
        ],
      },
    ],
  },
  {
    heading: ['Schaufenster und Digitale Visitenkarte', 'Showcase and Digital Business Card'],
    items: [
      {
        // Startseite, Abschnitt Betriebe; Modell: jedes Schaufenster gehört zu einer Gruppe
        q: ['Was ist ein Schaufenster?', 'What is a showcase?'],
        a: [
          'Die Seite eines Ladens, Cafés oder Vereins in KiezCoins. Dort zeigst Du Deinem Kiez, was bei Dir los ist: neue Posts, Termine und Öffnungszeiten. Ein Schaufenster gehört immer zu einer Gruppe. Was es alles kann, steht unter <a href="/betriebe">Funktionen für Betriebe</a>.',
          'The page of a shop, café or club in KiezCoins. It shows your neighbourhood what’s going on with you: new posts, events and opening hours. A showcase always belongs to a group. Everything it can do is listed under <a href="/en/betriebe">features for businesses</a>.',
        ],
      },
      {
        // Modell: Eine Digitale Visitenkarte gehört genau einer Person oder einem Schaufenster; teilen per Link, QR-Code, Mail
        q: ['Was ist eine Digitale Visitenkarte?', 'What is a Digital Business Card?'],
        a: [
          'Eine Seite mit Deinem Namen, Deiner Rolle, Deinen Links und Kontaktangaben. Du teilst sie per Link, QR-Code oder Mail, und wer sie öffnet, speichert Dich in den eigenen Kontakten. Eine Digitale Visitenkarte gehört einer Person oder einem Schaufenster, nie einer Gruppe.',
          'A page with your name, your role, your links and contact details. You share it by link, QR code or email, and whoever opens it can save you to their contacts. A Digital Business Card belongs to a person or a showcase, never to a group.',
        ],
      },
    ],
  },
];

export const nachher = [
  {
    heading: ['Konto und Kontakt', 'Account and contact'],
    items: [
      {
        // src/app/account/index.tsx: NavRow „Konto löschen“ → account/delete
        q: ['Wie lösche ich mein Konto?', 'How do I delete my account?'],
        a: [
          'In der App unter „Dein Konto“ › „Konto löschen“. Zur Bestätigung tippst Du LÖSCHEN ein.',
          'In the app, under “Your account” › “Delete account”. To confirm, type LÖSCHEN.',
        ],
      },
      {
        // Seite /de/support-by-testing
        q: ['Wie kann ich helfen?', 'How can I help?'],
        a: [
          'Hast Du ein Android-Handy, <a href="/de/support-by-testing">teste mit</a>: Google lässt KiezCoins erst in den Play Store, wenn 12 Menschen die App 14 Tage lang getestet haben. Und wir suchen eine <a href="/co-founder">Co-Founder:in</a>.',
          'If you have an Android phone, <a href="/en/support-by-testing">test with us</a>: Google only lets KiezCoins into the Play Store once 12 people have tested the app for 14 days. And we’re looking for a <a href="/co-founder">co-founder</a>.',
        ],
      },
      {
        q: ['Wie erreiche ich Euch?', 'How do I reach you?'],
        a: [
          'Per Mail an <a href="mailto:kontakt@kiezcoins.de">kontakt@kiezcoins.de</a>. Schreib uns gern, wenn Dir ein Fehler auffällt, Du eine Idee hast oder hier eine Frage fehlt.',
          'By email at <a href="mailto:kontakt@kiezcoins.de">kontakt@kiezcoins.de</a>. Write to us if you notice a bug, have an idea or a question is missing here.',
        ],
      },
    ],
  },
];

/**
 * Fragen aus PRIVACY_FAQ, die nur angemeldet in der App Sinn ergeben und auf der Webseite fehlen (07.12.2026):
 * Der Hinweis mit der eigenen Rolle steht nur in der App, und wer das Team ist, braucht erst, wer eine Gruppe hat.
 */
export const nurInDerApp = ['Warum sehe ich Angaben, die ausgeblendet sind?', 'Wer ist das Team?'];

/** Englische Fassung von PRIVACY_FAQ (src/data/privacy.ts), Schlüssel ist der deutsche Text */
export const privatheitEn = {
  'Die Stufen der Sichtbarkeit': 'The visibility levels',
  'Wer sieht was': 'Who sees what',
  Suchmaschinen: 'Search engines',

  'Was bedeutet „Demokratisch“ für die Sichtbarkeit eines Schaufensters?': 'What does “Democratic” mean for the visibility of a showcase?',
  'Alle sehen Deine Posts und Termine, in der App und auf Deiner Seite im Web. Suchmaschinen dürfen die Seite aufnehmen. Die Stufe „Demokratisch“ gibt es nur für Schaufenster, nicht für Gruppen.':
    'Everyone sees your posts and events, in the app and on your page on the web. Search engines may include the page. The level “Democratic” exists only for showcases, not for groups.',

  'Was bedeutet „Etwas exklusiver“ für die Sichtbarkeit eines Schaufensters und einer Gruppe?': 'What does “A bit more exclusive” mean for the visibility of a showcase and of a group?',
  'Schaufenster: Alle sehen Name, Logo und Kurztext, in KiezCoins und im Web. Wer folgen möchte, stellt eine Anfrage. Nur Mitglieder der Gruppe und angenommene Follower des Schaufensters sehen Adresse, Angaben, Posts und Termine. Ist die Digitale Visitenkarte eingeschaltet, sehen auch alle, die ihren Link oder QR-Code öffnen, die Angaben, die nicht ausgeblendet sind. Gruppe: Alle in KiezCoins sehen Name, Motto und Zahl der Mitglieder. Wer beitreten möchte, stellt eine Anfrage, und Du nimmst sie an oder lehnst sie ab. Mit Code, Link oder Einladung tritt man ohne Anfrage bei. Mitglieder können ihre Digitale Visitenkarte mit der Gruppe verbinden.':
    'Showcase: Everyone sees the name, logo and short text, in KiezCoins and on the web. Anyone who wants to follow sends a request. Only members of the group and accepted followers of the showcase see the address, details, posts and events. If the Digital Business Card is switched on, everyone who opens its link or QR code also sees the details that are not hidden. Group: Everyone in KiezCoins sees the name, motto and number of members. Anyone who wants to join sends a request, and you accept or decline it. With a code, link or invitation, people join without a request. Members can connect their Digital Business Card to the group.',

  'Was bedeutet „Konspirativ“ für die Sichtbarkeit eines Schaufensters und einer Gruppe?': 'What does “Conspiratorial” mean for the visibility of a showcase and of a group?',
  'Schaufenster: Niemand findet Dein Schaufenster. Nur Mitglieder der Gruppe und eingeladene Follower des Schaufensters sehen es. Gruppe: Nur die Mitglieder sehen die Gruppe. Neue Mitglieder treten mit Code, Link, QR-Code oder Einladung bei. Jede neue Gruppe startet konspirativ.':
    'Showcase: Nobody finds your showcase. Only members of the group and invited followers of the showcase see it. Group: Only the members see the group. New members join with a code, link, QR code or invitation. Every new group starts as “Conspiratorial”.',

  'Warum hat eine Digitale Visitenkarte keine Stufe?': 'Why doesn’t a Digital Business Card have a level?',
  'Eine Digitale Visitenkarte gibst Du selbst weiter, deshalb gilt für sie immer „Nur per Link“. Deine Digitale Visitenkarte sieht nur, wer den Link zur Digitalen Visitenkarte von Dir bekommt: als QR-Code, Link oder Mail. Der Link gilt, solange Deine Digitale Visitenkarte eingeschaltet ist. Angaben, die Du ausblendest, zeigt er nur in den ersten 2 Stunden nach dem Teilen und nur auf dem Gerät, das ihn zuerst öffnet. Sie steht in keiner Suche von KiezCoins und ist für Google und andere Suchmaschinen als „nicht aufnehmen“ markiert.':
    'You pass on a Digital Business Card yourself, so it is always “Only via link”. Your Digital Business Card is seen only by people who get the link to the Digital Business Card from you: as a QR code, link or email. The link is valid as long as your Digital Business Card is switched on. Details you hide are shown only in the first 2 hours after sharing, and only on the device that opens the link first. It is not in any search in KiezCoins and is marked “do not index” for Google and other search engines.',

  'Wer sieht Angaben, die ich ausblende?': 'Who sees details I hide?',
  'Im Schaufenster sehen auf jeder Stufe nur Mitglieder der Gruppe die ausgeblendeten Angaben. Follower des Schaufensters sehen sie nicht. Auf einer Digitalen Visitenkarte sieht sie, wer den Link zur Digitalen Visitenkarte in den ersten 2 Stunden nach dem Teilen öffnet, und nur auf dem Gerät, das ihn zuerst öffnet. Ist die Digitale Visitenkarte mit einer Gruppe verbunden, sehen sie auch die Gründer:in und alle anderen Mitglieder Deiner Gruppe. Hast Du als Gründer:in E-Mail-Adresse oder Telefonnummer auf Deiner eigenen Digitalen Visitenkarte ausgeblendet, bleibt dieselbe Angabe auch im Schaufenster ausgeblendet. Bei „Etwas exklusiver“ sehen sie angenommene Follower des Schaufensters, bei „Konspirativ“ eingeladene Follower, jeweils wenn ihr Schalter an ist.':
    'In a showcase, on every level, only members of the group see hidden details. Followers of the showcase don’t see them. On a Digital Business Card, they are seen by whoever opens the link to the Digital Business Card in the first 2 hours after sharing, and only on the device that opens it first. If the Digital Business Card is connected to a group, the founder and all other members of your group see them too. If you, as the founder, hide your email address or phone number on your own Digital Business Card, the same detail stays hidden in the showcase as well. On “A bit more exclusive”, accepted followers of the showcase see it, on “Conspiratorial”, invited followers, in each case if its switch is on.',

  'Warum sehe ich Angaben, die ausgeblendet sind?': 'Why can I see details that are hidden?',
  'Weil Du berechtigt bist. Der Hinweis darunter nennt Deine Rolle: Eigentümer:in der Digitalen Visitenkarte, Gründer:in, im Team oder Mitglied der Gruppe. Alle anderen sehen diese Angaben nicht.':
    'Because you are allowed to. The note below names your role: owner of the Digital Business Card, founder, in the team or member of the group. Nobody else sees these details.',

  'Wer ist das Team?': 'Who is the team?',
  'Das Team sind die Mitglieder der Gruppe, die die Gründer:in zum Posten ausgewählt hat. Das Team ist nicht die ganze Gruppe.':
    'The team are the members of the group whom the founder has chosen to post. The team is not the whole group.',

  'Was bedeutet „Privat“ für die Sichtbarkeit eines Posts?': 'What does “Private” mean for the visibility of a post?',
  'Privat heißt immer: nur Dein eigener Feed. Nur Du siehst einen privaten Post.': 'Private always means: only your own feed. Only you see a private post.',
  'Wer sieht meine eigenen Sticker?': 'Who sees my own stickers?',
  'Deine Kollektionen siehst nur Du. Klebst Du einen Sticker auf das Foto eines Posts, sehen ihn alle, die den Post sehen, und sonst niemand. Die Datei liegt im privaten Speicher, ein Link zu ihr funktioniert nur für sie.':
    'Only you see your collections. If you stick a sticker on the photo of a post, everyone who sees the post sees it, and nobody else. The file is kept in private storage, and a link to it only works for them.',

  'Finden Suchmaschinen meine Adresse, E-Mail-Adresse oder Telefonnummer?': 'Do search engines find my address, email address or phone number?',
  'Digitale Visitenkarten nennt KiezCoins keiner Suchmaschine und markiert sie für Google und andere Suchmaschinen als „nicht aufnehmen“. Es ist daher nicht wahrscheinlich, dass sie in deren Ergebnissen erscheinen. Sie steht nur hinter dem Link zur Digitalen Visitenkarte. KI-Dienste wie Gemini oder ChatGPT und andere Programme, die Seiten wie ein Mensch lesen, sehen dagegen sofort alles, was öffentlich steht. Auf einem Schaufenster finden Suchmaschinen diese Angaben nur, wenn es auf „Demokratisch“ steht und „Bei Google und anderen Suchmaschinen finden lassen“ eingeschaltet ist, und erst, wenn das Schaufenster 30 Tage ohne Unterbrechung öffentlich war. Wird eine Angabe neu öffentlich, beginnen die 30 Tage von vorn. Bevor eine dieser Angaben öffentlich wird, fragt KiezCoins nach.':
    'KiezCoins does not name Digital Business Cards to any search engine and marks them “do not index” for Google and other search engines. It is therefore not likely that they appear in their results. A Digital Business Card is only behind the link to the Digital Business Card. AI services like Gemini or ChatGPT and other programs that read pages like a person, on the other hand, see everything that is public straight away. On a showcase, search engines only find these details if it is set to “Democratic” and “Let Google and other search engines find it” is switched on, and only once the showcase has been public for 30 days without a break. If a detail becomes public again, the 30 days start over. Before any of these details becomes public, KiezCoins asks you first.',

  'Wie bekomme ich eine Angabe wieder aus dem Netz?': 'How do I get a detail off the web again?',
  'Blende sie aus oder lösche sie. KiezCoins nimmt sie sofort von der Seite. Suchmaschinen merken das erst bei ihrem nächsten Besuch, das dauert Tage bis Wochen. Bis dahin zeigen sie die alte Angabe.':
    'Hide it or delete it. KiezCoins takes it off the page straight away. Search engines only notice on their next visit, which takes days to weeks. Until then, they show the old detail.',
};
