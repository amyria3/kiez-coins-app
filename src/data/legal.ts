/**
 * Rechtstexte für den Testbetrieb: Impressum, Datenschutzerklärung, Nutzungsbedingungen, Community-Regeln.
 * Angezeigt unter `legal/[doc]`, verlinkt in `onboarding/welcome`, `onboarding/features` und `account`.
 *
 * Offene Angaben stehen als „[offen: …]“ im Text, bis Daria sie in `OPERATOR` einträgt.
 * Ändern sich Inhalte, bekommt `LEGAL_STAND` ein neues Datum.
 */

/** Stand aller Texte (TT.MM.JJJJ). */
export const LEGAL_STAND = '30.12.2026';

/** Angaben zur Anbieterin. Leere Felder erscheinen in der App als „[offen: …]“. */
export const OPERATOR = {
  name: 'Maria Arkadieff',
  /** Ladungsfähige Geschäftsadresse bei Online-Impressum, kein Postfach (Daria, 15.11.2026). */
  street: 'c/o Online-Impressum 13086\nEuroparing 90',
  city: '53757 Sankt Augustin',
  /** Postfach bei Proton für Impressum, Datenschutz und Meldungen (Daria, 15.11.2026). */
  email: 'kontakt@kiezcoins.de',
  /** Zweiter schneller Kontaktweg nach § 5 DDG: Telefon oder Kontaktformular. */
  phone: '',
  /** Zuständige Datenschutz-Aufsichtsbehörde am Wohnort der Anbieterin in Sachsen (Daria, 15.11.2026). Nicht am Ort der c/o-Adresse. */
  authority: 'Die Sächsische Datenschutz- und Transparenzbeauftragte, Devrientstraße 5, 01067 Dresden',
};

const open = (value: string, what: string) => (value.trim() ? value.trim() : `[offen: ${what}]`);

const name = OPERATOR.name;
/** Ohne eingetragene Anschrift nennt der Text sie auf Anfrage (Schutz der Wohnadresse, bis eine c/o-Adresse steht). */
const hasAddress = Boolean(OPERATOR.street.trim() && OPERATOR.city.trim());
const onRequest = 'Die ladungsfähige Anschrift teilen wir bei berechtigtem Interesse auf Anfrage per E-Mail mit.';
const email = open(OPERATOR.email, 'E-Mail-Adresse');
const phone = open(OPERATOR.phone, 'Telefonnummer');
const authority = open(OPERATOR.authority, 'Datenschutz-Aufsichtsbehörde');

export type LegalSection = { heading?: string; paragraphs: string[] };
export type LegalDoc = { title: string; intro?: string; sections: LegalSection[] };
export type LegalDocId = 'impressum' | 'datenschutz' | 'bedingungen' | 'regeln';

export const legalDocIds: LegalDocId[] = ['regeln', 'bedingungen', 'datenschutz', 'impressum'];

export const legalDocs: Record<LegalDocId, LegalDoc> = {
  impressum: {
    title: 'Impressum',
    sections: [
      {
        heading: 'Angaben nach § 5 DDG',
        paragraphs: hasAddress ? [`${name}\n${OPERATOR.street.trim()}\n${OPERATOR.city.trim()}\nDeutschland`] : [name, onRequest],
      },
      {
        heading: 'Kontakt',
        paragraphs: [OPERATOR.phone.trim() ? `E-Mail: ${email}\nTelefon: ${phone}` : `E-Mail: ${email}\nIn der App: „Dein Konto“ › Support`],
      },
      {
        heading: 'Verantwortlich für den Inhalt nach § 18 Abs. 2 MStV',
        paragraphs: [hasAddress ? `${name}, Anschrift wie oben` : name],
      },
      {
        heading: 'Kontaktstelle nach dem Digital Services Act',
        paragraphs: [
          `Behörden, die EU-Kommission und Nutzer:innen erreichen uns unter ${email}, auf Deutsch oder Englisch. Rechtswidrige Inhalte meldest Du direkt in der App über die Fahne an Challenges und Kommentaren, über „Person melden“ im Profil oder per E-Mail.`,
        ],
      },
      {
        heading: 'Testbetrieb',
        paragraphs: ['KiezCoins ist eine kostenlose Testversion. Es gelten die Nutzungsbedingungen für die Testphase.'],
      },
    ],
  },

  datenschutz: {
    title: 'Datenschutz',
    intro: 'Hier steht, welche Daten KiezCoins verarbeitet, wozu und wie lange. KiezCoins schaltet selbst keine Werbung und nutzt kein Tracking und keine fremden Analyse-Werkzeuge.',
    sections: [
      {
        heading: 'Verantwortlich ist die Anbieterin',
        paragraphs: [hasAddress ? `${name}, ${OPERATOR.street.trim().replace(/\n/g, ', ')}, ${OPERATOR.city.trim()}, E-Mail: ${email}` : `${name}, E-Mail: ${email}`],
      },
      {
        heading: 'Dein Konto',
        paragraphs: [
          'Für das Konto speichern wir Deine E-Mail-Adresse und, wenn Du eines festlegst, Dein Passwort als verschlüsselten Hash. Meldest Du Dich per Code an, bekommst Du einen Einmalcode per E-Mail. Auf Deinem Gerät bleibt die Sitzung gespeichert, damit Du angemeldet bleibst.',
          'Rechtsgrundlage ist die Erfüllung des Nutzungsvertrags (Art. 6 Abs. 1 lit. b DSGVO).',
        ],
      },
      {
        heading: 'Dein Profil und Deine Beiträge',
        paragraphs: [
          'Wir speichern Deinen Decknamen, Dein Profilbild, Deine Ansprache, Deinen Kiez (als Text, zum Beispiel „Prenzlauer Berg, 10435 Berlin“), Deine Einstellungen und die Zeitpunkte Deiner Zustimmung zu diesen Bedingungen.',
          'Zu Challenges speichern wir Titel, Text, Fotos, Ort als Text, Frist, Coins, Status und einen auf rund 100 Meter gerundeten Punkt. Dazu kommen Kommentare, Likes, private Operationsnamen und Gruppen samt Mitgliedschaft.',
          'Andere angemeldete Personen sehen Deinen Decknamen, Dein Profilbild, Deinen Kiez, Deine Challenges und Kommentare. Challenges in Gruppen sehen nur die Mitglieder der Gruppe, private Posts nur Du. Fotos aus öffentlichen Posts liegen unter einer öffentlichen Adresse. Wer diese Adresse kennt, kann das Foto auch ohne Konto öffnen. Fotos aus privaten Posts, aus Gruppen und aus sehr privaten Posts liegen in einem geschützten Speicher. Die App zeigt sie nur Personen, die den Post sehen dürfen. Die Links dazu gelten 24 Stunden.',
          // Videos in Posts (Maria Arkadieff, 2026-12-22, #1100): Cloudflare R2, Eimer `kiezcoins-videos` (EU), Löschregel 7 Tage
          'Zu einem Post mit Foto kannst Du bis zu zwei Videos hochladen. Sie liegen bei Cloudflare in der EU und werden 7 Tage nach dem Hochladen automatisch gelöscht. Danach zeigt der Post an ihrer Stelle das Standbild, das wie ein Foto gespeichert bleibt. Nur Personen, die den Post sehen dürfen, können ein Video abspielen. Die Links dazu gelten 6 Stunden.',
          'Mit „Teilen erlauben“ legst Du für jeden Post fest, ob er sich teilen lässt. Ist der Schalter aus, gibt es keinen Teilen-Knopf und keine öffentliche Seite. Schaltest Du „Teilen erlauben“ später aus, bekommen die Fotos neue Adressen, und schon versendete Links funktionieren nicht mehr. Kopien, die jemand vorher gespeichert oder weitergepostet hat, können wir nicht zurückholen.',
          'Teilst Du einen eigenen öffentlichen Post, steht er mit Foto, Deckname, Kiez, Titel und Text unter kiezcoins.de/c/ im Internet, auch für Menschen ohne Konto, solange der Post öffentlich ist. Suchmaschinen nehmen diese Seite nicht auf. Messenger zeigen beim Teilen eine Vorschau. Besuche der Seite zählen wir ohne Kennung.',
          'Rechtsgrundlage ist die Erfüllung des Nutzungsvertrags (Art. 6 Abs. 1 lit. b DSGVO).',
        ],
      },
      {
        heading: 'Dein Standort bleibt auf Deinem Gerät',
        paragraphs: [
          'Gibst Du den Standort frei, ermittelt Dein Handy daraus Ortsteil, Postleitzahl und Straße. Dafür nutzt es den Ortsdienst des Betriebssystems (Apple bei iPhone, Google bei Android). KiezCoins speichert Deinen genauen Standort nicht. Gespeichert wird nur der Kiez als Text und bei Challenges der gerundete Punkt. Entfernungen im Feed berechnet Dein Handy selbst.',
          'In der Web-App fragt Dein Browser Kiez und Straße bei OpenStreetMap ab (Dienst Nominatim der OpenStreetMap Foundation, Vereinigtes Königreich). Er sendet dafür nur den auf etwa 100 Meter gerundeten Punkt, technisch bedingt auch Deine IP-Adresse. Grundlage ist Deine Einwilligung (Art. 6 Abs. 1 lit. a DSGVO) und der Angemessenheitsbeschluss der EU für das Vereinigte Königreich.',
          'Die Freigabe ist freiwillig und lässt sich jederzeit in den Einstellungen Deines Handys oder Browsers zurücknehmen. Ohne Freigabe trägst Du Deinen Kiez von Hand ein.',
          'Tippst Du bei einer Erinnerung einen Ort ein, schlägt die App passende Orte vor. Dafür sendet sie den getippten Text an Photon, einen Suchdienst der komoot GmbH (Deutschland) mit Daten von OpenStreetMap. Damit nahe Orte oben stehen, sendet sie einen auf etwa 10 Kilometer gerundeten Punkt mit: Deinen Standort, wenn Du ihn freigegeben hast, sonst Deinen Kiez. Technisch bedingt erhält der Dienst auch Deine IP-Adresse. Rechtsgrundlage ist die Erfüllung des Nutzungsvertrags (Art. 6 Abs. 1 lit. b DSGVO).',
          // Wegzeit vom Standort im Kalender (Maria Arkadieff, 2026-12-30: per Karte freigegeben), dazu Deine Orte (2026-12-30) und Kiez bzw. eingetragener Startpunkt als letzte Stufe (2026-12-30), Standort kurz vorher als Schalter (2026-12-31)
          'Um im Kalender die Wegzeit zu einem Termin schätzen zu können, fragt die App Deinen Standort nur ab, wenn Du in einem geöffneten Termin „Von hier schätzen“ antippst oder unter „Deine Orte“ „Kurz vorher vom Standort schätzen“ einschaltest. Dann fragt sie ihn einmal ab, wenn Du einem Termin, der in den nächsten 12 Stunden beginnt, einen Weg gibst. Die Schätzung rechnet Dein Gerät selbst aus der Luftlinie zum Ort des Termins. Dein Standort verlässt dabei Dein Gerät nicht und wird nicht gespeichert. Den Ort des Termins sucht die App bei Photon, wie oben beschrieben. Die Wegzeit rechnet die App vom Ort, an dem Du vor dem Termin bist: vom Ort des Termins davor, von einem Deiner Orte oder von zu Hause. Passt nichts davon, rechnet sie von der Mitte Deines Kiezes aus dem Profil. Den Punkt dazu sucht sie bei Photon, wie oben beschrieben. Das lässt sich unter „Deine Orte“ ausschalten. Hast Du keinen Kiez eingetragen, kannst Du stattdessen einmal einen Startpunkt angeben, zum Beispiel eine Straße oder einen Stadtteil. Diesen Startpunkt und den Schalter speichert nur Dein Gerät: den Namen, wie Du ihn eingibst, und einen auf etwa 100 Meter gerundeten Punkt. Trägst Du ein Zuhause oder weitere Orte ein, speichern wir je Ort nur einen Namen, einen auf etwa 100 Meter gerundeten Punkt und die Tage und Uhrzeiten, die Du dazu angibst, keine Adresse. Fahrzeiten speichern wir je Termin. Beides siehst nur Du.',
        ],
      },
      // Nachrichten, Routine, Kalender und Weiterposten (Daria, 2026-11-14: fehlten bisher)
      {
        heading: 'Nachrichten an Freund:innen',
        paragraphs: [
          'Nachrichten kannst Du nur Personen senden, mit denen Du befreundet bist. Wir speichern Absender:in, Empfänger:in, Text und Zeitpunkte. In der App können nur Ihr beide sie lesen. Nach einem Monat löschen wir Nachrichten automatisch.',
          'Wir öffnen einen Chat nur bei einer Meldung oder einem Hinweis auf Missbrauch. Jedes Öffnen protokollieren wir dauerhaft mit Zeitpunkt, Person und Grund.',
          'Rechtsgrundlage ist die Erfüllung des Nutzungsvertrags (Art. 6 Abs. 1 lit. b DSGVO), für das Öffnen bei Meldungen unser berechtigtes Interesse an einem sicheren Betrieb (Art. 6 Abs. 1 lit. f DSGVO).',
        ],
      },
      {
        heading: 'Deine Erinnerungen sind privat',
        paragraphs: [
          'Für Erinnerungen und Termine in Routine speichern wir Titel, Beschreibung, Tag, Uhrzeit, Ort, Telefon und Link, soweit Du sie einträgst, und wann Du etwas erledigt, abgesagt oder gelöscht hast. Nur Du siehst sie.',
          'Was Du auf „später“ schiebst und welche importierten Termine Du ausblendest, merkt sich nur Dein Gerät.',
          'Rechtsgrundlage ist die Erfüllung des Nutzungsvertrags (Art. 6 Abs. 1 lit. b DSGVO).',
          'Fragt Dich der Kater, wie es Dir heute geht, speichern wir Deine Antwort mit dem Datum in Deiner Statistik. „Bin krank“ ist eine Angabe zu Deiner Gesundheit. Du gibst sie freiwillig und ausdrücklich, indem Du die Antwort antippst (Art. 9 Abs. 2 lit. a DSGVO). Nur Du siehst sie, und sie verschwindet mit Deinem Konto. Du kannst die Frage auch einfach unbeantwortet lassen.',
        ],
      },
      // KI-Kater (Maria Arkadieff, 2026-12-22): Edge Function kater, Migration 20261222000100
      {
        heading: 'Der KI-Kater',
        paragraphs: [
          'Schreibst Du dem Kater in „Meine Struktur“, antwortet ein Sprachmodell: Claude von Anthropic. Dafür senden wir Deine Nachrichten von heute an Anthropic und, wenn der Kater sie braucht, Deine Aufgaben, Termine und Stapel. In Deinem Auftrag legt er Aufgaben und Termine an, ändert, verschiebt und hakt sie ab.',
          'Wir speichern den Text Deiner Nachrichten nicht. Für die Grenze von 30 Nachrichten am Tag speichern wir nur, wann Du geschrieben hast, und löschen das nach zwei Tagen. Anthropic löscht Nachrichten und Antworten in der Regel nach 30 Tagen und nutzt sie nicht zum Trainieren.',
          'Rechtsgrundlage ist die Erfüllung des Nutzungsvertrags (Art. 6 Abs. 1 lit. b DSGVO). Schreibst Du dem Kater etwas über Deine Gesundheit, tust Du das freiwillig und ausdrücklich, indem Du es sendest (Art. 9 Abs. 2 lit. a DSGVO).',
        ],
      },
      // Termine aus Nachrichten (Maria Arkadieff, 2026-12-29): Kalender /aus-nachricht, Edge Function nachricht
      {
        heading: 'Termine aus Nachrichten',
        paragraphs: [
          'Du kannst eine Nachricht mit einem Termin aus einem anderen Messenger-Dienst an KiezCoins weiterleiten. KiezCoins wird versuchen, daraus eine Verabredung oder einen Termin zu generieren.',
          'Dabei liest die App die Nachricht auf Deinem Gerät. Die Inhalte der Nachricht verlassen Dein Gerät nicht und werden innerhalb der darauffolgenden 15 Minuten gelöscht. Findet die App keinen Termin, steht die Nachricht als Beschreibung im Formular „Neuer Termin“. Speicherst Du den Termin, bleibt sie dort wie jede andere Beschreibung.',
          'Die App schreibt Sprachnachrichten bis 5 Minuten direkt auf Deinem Gerät auf. Die Aufnahme verlässt Dein Gerät nicht.',
          'Am iPhone ab iOS 26 nutzt sie dafür die Spracherkennung von Apple. Voreingestellt ist die Sprache Deines iPhones, Du kannst eine andere wählen. Beim ersten Mal lädt Dein iPhone dafür Sprachdateien von Apple. In allen anderen Fällen nutzt die App das Sprachmodell des Kalenders.',
          'Den aufgeschriebenen Text liest die App danach wie eine Textnachricht. An Claude geht höchstens dieser Text, und nur, wenn Du auf „Mit Claude probieren“ tippst.',
          'Erkennt die App den Termin nicht richtig, kannst Du die Nachricht per Knopfdruck („Mit Claude probieren“) an unseren Claude-Zugang bei Anthropic senden. Vorher ersetzt die App auf Deinem Gerät Telefonnummern, Mail-Adressen und Links sowie Namen und Gesundheitsangaben, die sie erkennt, durch Platzhalter wie „[Person 1]“. Sie zeigt Dir genau den Text, der gesendet wird. Weitere Wörter kannst Du dort antippen und entfernen. Vor der ersten Nachricht fragt die App nach Deiner Einwilligung. Dein Name und Dein Konto werden nicht mitgeschickt. Claude schickt strukturierte Daten an die App zurück. Daraus trägt die App den Termin ein und setzt für die Platzhalter auf Deinem Gerät wieder die Originale ein. Du kannst den Termin danach ändern oder zurücknehmen.',
          'Die Nachricht selbst kann Worte und Namen anderer Menschen enthalten. Namen und Gesundheitsangaben erkennt die App nicht immer. Prüf den Text deshalb vor dem Senden, und schick nur Nachrichten, die Du dafür weitergeben darfst.',
          'Wir speichern den Text der Nachricht nicht. Für die Grenze von 30 Anfragen am Tag speichert unser Server, wann Du gefragt hast, und löscht das nach zwei Tagen. Anthropic löscht Anfragen und Antworten in der Regel nach 30 Tagen und nutzt sie nicht zum Trainieren. Die erkannten Termine speichern wir wie Deine übrigen Erinnerungen.',
          'Rechtsgrundlage ist Deine Einwilligung (Art. 6 Abs. 1 lit. a DSGVO). Du widerrufst sie jederzeit im Kalender unter „Dein Konto“ › „Termine aus Nachrichten“. Danach fragt der Kalender wieder, bevor KiezCoins eine Nachricht an Claude schickt.',
        ],
      },
      // Sprechen im Kalender (Maria Arkadieff, 2026-12-30): apps/kalender SpeechDock, Edge Function sprache
      {
        heading: 'Sprechen im Kalender',
        paragraphs: [
          'Im Kalender kannst Du Termine per Sprache anlegen, verschieben, absagen und abhaken. Die Funktion ist aus, bis Du sie einschaltest.',
          'Beim Einschalten lädt der Kalender ein Sprachmodell (Whisper, rund 570 MB) von Hugging Face, Inc. (USA) auf Dein Gerät. Dabei sieht Hugging Face, wie bei jedem Download, Deine IP-Adresse. Weitere Daten bekommt Hugging Face nicht. Schaltest Du die Funktion aus, löscht der Kalender das Modell.',
          'Was Du sagst, erkennt das Modell auf Deinem Gerät. Die Aufnahme verlässt Dein Gerät nicht und verschwindet, wenn Du das Fenster schließt. Auch die Deutung des Satzes geschieht zunächst auf Deinem Gerät, mit festen Sätzen und, auf neueren iPhones, mit Apples Sprachmodell auf dem Gerät.',
          'Versteht das Gerät einen Satz nicht sicher, oder korrigierst Du die letzte Änderung („Ups, ich meinte 19 Uhr“), kannst Du ihn per Knopfdruck („Von Claude auswerten lassen“) an unseren Claude-Zugang bei Anthropic senden. Vor dem ersten Mal fragt die App nach Deiner Einwilligung. Gesendet werden nur der erkannte Satz als Text, Titel, Tag und Uhrzeit von höchstens 40 Einträgen aus Deinem Kalender, die er meinen kann, und, falls Du in den letzten 30 Minuten etwas per Sprache geändert hast, Titel und Zeit dieser Änderung. Ton, Orte, Beschreibungen, Dein Name und Dein Konto werden nicht mitgeschickt. Claude schickt zurück, was sich ändern soll. Die App prüft das und fragt Dich vor jeder Änderung.',
          'Wir speichern den Satz nicht. Für die Aufrufgrenze speichert unser Server, wann Du gefragt hast, und löscht das nach zwei Tagen. Anthropic löscht Anfragen und Antworten in der Regel nach 30 Tagen und nutzt sie nicht zum Trainieren. Geänderte Termine speichern wir wie Deine übrigen Erinnerungen.',
          'Rechtsgrundlage für die Erkennung auf dem Gerät ist die Erfüllung des Nutzungsvertrags (Art. 6 Abs. 1 lit. b DSGVO), für das Senden an Claude Deine Einwilligung (Art. 6 Abs. 1 lit. a DSGVO). Du widerrufst sie jederzeit im Kalender unter „Dein Konto“ › „Sprechen“. Danach fragt der Kalender wieder, bevor KiezCoins einen Satz an Claude schickt.',
        ],
      },
      // Dauer mit Claude schätzen (Maria Arkadieff, 2026-12-30): apps/kalender/lib/durationClaude.ts, Edge Function dauer
      {
        heading: 'Dauer mit Claude schätzen',
        paragraphs: [
          'Im Kalender kann Claude beim Anlegen einer Aufgabe vorschlagen, wie lange sie dauert. Die Funktion ist aus, bis Du sie unter „Dein Konto“ › „Passende Zeiten“ einschaltest. Danach sendet der Kalender den Titel jeder neuen Aufgabe an unseren Claude-Zugang bei Anthropic, sobald Du eine kurze Pause beim Tippen machst.',
          'Vorher ersetzt die App auf Deinem Gerät Telefonnummern, Mail-Adressen, Links und Namen nach einer Anrede wie „Dr. Weber“ durch Platzhalter. Andere Namen und Gesundheitsangaben im Titel erkennt sie nicht sicher. Schreib sie nicht in den Titel, wenn sie nicht an Anthropic gehen sollen, oder lass die Funktion aus. Beschreibung, Ort, Tag, Dein Name und Dein Konto werden nicht mitgeschickt. Claude schickt eine Dauer zurück, die Du ändern kannst.',
          'Wir speichern den Titel dafür nicht. Für die Aufrufgrenze speichert unser Server, wann Du gefragt hast, und löscht das nach zwei Tagen. Anthropic löscht Anfragen und Antworten in der Regel nach 30 Tagen und nutzt sie nicht zum Trainieren.',
          'Rechtsgrundlage ist Deine Einwilligung (Art. 6 Abs. 1 lit. a DSGVO), die Du mit dem Schalter gibst. Du widerrufst sie jederzeit mit demselben Schalter.',
        ],
      },
      // „Gesicht zeigen“ (Maria Arkadieff, 2026-12-22): public/gesicht/, src/data/faceExpression.ts, Function kater
      {
        heading: 'Gesicht zeigen',
        paragraphs: [
          'Hast Du „Gesicht zeigen“ eingeschaltet und tippst im Gespräch mit dem Kater auf die Kamera, schaltet die App für etwa zwei Sekunden die Frontkamera ein. Dein Gerät erkennt daran Deinen Gesichtsausdruck, zum Beispiel ein Lächeln, geschlossene Augen oder eine gerunzelte Stirn. Dafür nutzt es MediaPipe, eine Software von Google, die wir von unserem eigenen Server laden. Die Erkennung läuft vollständig auf Deinem Gerät. Kein Bild und kein Video verlässt es.',
          'Nur der erkannte Ausdruck geht als kurze Beschreibung, zum Beispiel „ein Lächeln“, an den KI-Kater, Claude von Anthropic. Das Cat The Käptn Modell errät daraus, wie es Dir möglicherweise geht, und fragt Dich, ob es richtig liegt. Das ist eine Emotionserkennung im Sinne der KI-Verordnung (Art. 50 Abs. 3). Darauf weisen wir Dich hiermit hin. Sie dient dem Gespräch, nicht dazu, Dich zu erkennen oder zu bewerten.',
          'Auf unseren Servern speichern wir weder Bilder noch Messwerte noch den Ausdruck. Das Gespräch liegt nur auf Deinem Gerät und verschwindet 12 Stunden nach Deiner letzten Nachricht. Anthropic löscht Anfragen in der Regel nach 30 Tagen und nutzt sie nicht zum Trainieren. Dein Gerät merkt sich lediglich, dass Du die Funktion schon einmal benutzt hast.',
          'Die Funktion ist aus, bis Du sie einschaltest. Rechtsgrundlage ist Deine ausdrückliche Einwilligung (Art. 6 Abs. 1 lit. a und Art. 9 Abs. 2 lit. a DSGVO), die Du mit dem Schalter „Gesicht zeigen“ unter „Dein Konto › Funktionen“ oder im Onboarding gibst. Dort kannst Du sie jederzeit widerrufen. Die Kamera kannst Du außerdem in den Einstellungen Deines Handys oder Browsers sperren.',
        ],
      },
      {
        heading: 'Kalender verbindest Du selbst',
        paragraphs: [
          'Termine exportieren: Du bekommst einen persönlichen, geheimen Abo-Link. Dein Kalenderdienst, zum Beispiel Apple, Google oder Microsoft, ruft darüber regelmäßig Deine Termine aus KiezCoins ab und speichert sie nach seinen eigenen Regeln. Wer den Link kennt, sieht Deine Termine. „Neuen Link erstellen“ macht den alten ungültig. Schaltest Du den Export aus, liefert der Link keine Termine mehr.',
          'Termine anzeigen über einen Link: Wir speichern die iCal-Adresse und den Namen, den Du dem Kalender gibst. Öffnest Du Routine, ruft unser Server bei Supabase die Adresse ab und sendet die Termine der nächsten 60 Tage an Deine App. Die Termine selbst speichern wir nicht. Der Kalenderdienst sieht dabei die Anfrage unseres Servers, nicht Deine IP-Adresse.',
          'Kalender auf dem Handy (Android): Gibst Du den Zugriff frei, liest die App die gewählten Kalender direkt auf dem Gerät. Die Termine verlassen Dein Handy nicht. Den Zugriff nimmst Du in den Einstellungen des Handys zurück.',
          'Rechtsgrundlage ist die Erfüllung des Nutzungsvertrags (Art. 6 Abs. 1 lit. b DSGVO).',
        ],
      },
      {
        heading: 'Weiterposten nur auf Deinen Wunsch',
        paragraphs: [
          'Verbindest Du ein Konto bei BlueSky, Mastodon, Instagram oder Facebook, speichern wir Deinen Namen dort, die Adresse des Dienstes und den Zugang. Den Zugang speichern wir verschlüsselt. Verbindest Du einen Telegram-Kanal, speichern wir seinen Namen und seine Kennung. In den Kanal postet der Bot von KiezCoins.',
          'Teilst Du einen Post über „Weiterposten“, senden wir Titel, Text, Fotos, Videos und den Link zu Deinem Post an diesen Dienst. Dort gelten dessen Datenschutzregeln. Meta (Instagram, Facebook) verarbeitet Daten auch in den USA. BlueSky und Mastodon bekommen das erste Video statt der Fotos, Telegram alle Videos an ihrer Stelle im Album. Das erste Video holt Meta über einen Link, der 6 Stunden gilt, bei Cloudflare ab und zeigt es auf Instagram und Facebook als Reel. Weitergepostete Videos bleiben dort, bis Du sie löschst. „Trennen“ löscht den Zugang bei uns.',
          'Rechtsgrundlage ist die Erfüllung des Nutzungsvertrags (Art. 6 Abs. 1 lit. b DSGVO).',
        ],
      },
      // Schaufenster für Läden, Vereine und Clubs (Rechtsprüfung 11.11.2026, Documentation, kiez-coins/offen/2026-11-11_offen_schaufenster-recht.md)
      {
        heading: 'Schaufenster sind öffentlich',
        paragraphs: [
          'Für ein Schaufenster speichern wir Name, Kurzname, Logo, Titelbild, Kurztext, Services, Kiez, Adresse, Links, Öffnungszeiten, Impressum, Hintergrundfarbe, Sichtbarkeit, Posts und Termine. Dazu kommen, wer dem Schaufenster folgt, wer Zugang anfragt oder eingeladen ist und wer einen Termin gespeichert hat. Das Team sieht nur die Zahl der Speichernden, keine Namen.',
          'Ein öffentliches Schaufenster sieht jede Person im Internet unter kiezcoins.de/s/, auch ohne Konto. Suchmaschinen dürfen die Seite aufnehmen. Das gilt auch für Namen und Anschrift im Impressum. Die Adresse des Schaufensters sehen in der App nur Personen mit Zugang. Ein Schaufenster „nur für Eingeladene“ zeigt Posts und Termine nur dem Team und den Eingeladenen.',
          'Herzen an Terminen zählen wir ohne Kennung. Dein Browser merkt sich auf Deinem Gerät, welche Termine Du mit einem Herz markiert hast. Das ist technisch nötig, damit das Herz gefüllt bleibt (§ 25 Abs. 2 Nr. 2 TDDDG).',
          // Zahlen fürs Team (2026-11-23, Migration 20261123000100_schaufenster_zahlen)
          'Für das Team zählen wir, wie oft ein öffentliches Schaufenster und seine Visitenkarte aufgerufen werden, wie oft jemand die Visitenkarte in die eigenen Kontakte speichert und wie oft jemand dem Schaufenster den eigenen Kontakt sendet. Gespeichert wird nur eine Zahl pro Tag, ohne Kennung, ohne IP-Adresse und ohne etwas auf Deinem Gerät. Das Team sieht die Summen der letzten 30 Tage. Rechtsgrundlage ist unser berechtigtes Interesse, Teams zu zeigen, wie ihr Schaufenster ankommt (Art. 6 Abs. 1 lit. f DSGVO).',
          'Rechtsgrundlage ist die Erfüllung des Nutzungsvertrags (Art. 6 Abs. 1 lit. b DSGVO).',
        ],
      },
      {
        heading: 'Zahlungsdaten gibst Du gezielt frei',
        paragraphs: [
          'Kontoinhaberin oder Kontoinhaber, IBAN und PayPal-Adresse speichern wir nur, wenn Du sie einträgst. Sie sind privat. Für Coins gibst Du sie genau der Person frei, die Dir die Coins zahlt. KiezCoins wickelt keine Zahlungen ab.',
          'Rechtsgrundlage ist die Erfüllung des Nutzungsvertrags (Art. 6 Abs. 1 lit. b DSGVO).',
        ],
      },
      {
        heading: 'Meldungen, Support und Sicherheit',
        paragraphs: [
          'Meldest Du eine Person oder Challenge oder schreibst Du dem Support, speichern wir Deine Nachricht, um sie zu bearbeiten. Die gemeldete Person erfährt nicht, wer gemeldet hat. Blockierst Du eine Person, speichern wir, wen Du blockiert hast. Lobst Du jemanden, speichern wir, wen Du gelobt hast. Andere sehen nur die Anzahl, nicht wer gelobt hat. Zum Schutz vor Missbrauch speichert unser Hosting-Dienst technische Protokolle mit IP-Adresse und Zeitpunkt für kurze Zeit. Legst Du ein Konto ohne E-Mail an, speichern wir einen Tag lang einen nicht umkehrbaren Fingerabdruck Deiner IP-Adresse, um Massenanmeldungen zu verhindern.',
          // Wunsch-Seite kiezcoins.de/de/wunsch (Maria Arkadieff, 2026-12-30, Wortlaut abgesegnet), Migration 20261230004000_wuensche.sql
          'Schickst Du uns auf kiezcoins.de einen Wunsch für eine fehlende Funktion, speichern wir Deinen Text, die angehängten Screenshots und Deine E-Mail-Adresse, wenn Du sie angibst. Wir nutzen diese Angaben nur, um Deinen Wunsch zu bearbeiten und Dir zu antworten. Nur wir sehen sie. Das System löscht sie 180 Tage nach dem Eingang.',
          'Rechtsgrundlage ist unser berechtigtes Interesse an einem sicheren, fairen Betrieb (Art. 6 Abs. 1 lit. f DSGVO) und die Bearbeitung von Meldungen nach dem Digital Services Act (Art. 6 Abs. 1 lit. c DSGVO).',
        ],
      },
      {
        heading: 'Diese Dienste verarbeiten Daten in unserem Auftrag',
        paragraphs: [
          'Supabase Pte. Ltd. hostet Datenbank, Anmeldung und Fotos. Die Server stehen in der EU (Paris, Frankreich). Für mögliche Zugriffe aus den USA gelten EU-Standardvertragsklauseln.',
          'Brevo (Sendinblue SAS, Paris, Frankreich) versendet die E-Mails mit Anmeldecodes. Brevo erhält dafür Deine E-Mail-Adresse und den Code.',
          'Vercel Inc. (USA) liefert die Download-Seite und die Web-App aus und verarbeitet dafür Deine IP-Adresse. Grundlage sind das EU-US Data Privacy Framework und EU-Standardvertragsklauseln.',
          'Cloudflare, Inc. (USA) speichert die Videos aus Posts in Rechenzentren in der EU und löscht sie nach 7 Tagen. Beim Hochladen und Abspielen verbindet sich Dein Gerät direkt mit Cloudflare, das dafür Deine IP-Adresse verarbeitet. Grundlage sind das EU-US Data Privacy Framework und EU-Standardvertragsklauseln.',
          'Anthropic PBC (USA) betreibt das Sprachmodell hinter dem KI-Kater und erhält, was Du ihm schreibst, die Aufgaben und Termine, die er dafür braucht, bei „Gesicht zeigen“ den erkannten Gesichtsausdruck, bei „Mit Claude probieren“ die Nachricht, die Du auswerten lässt, bei „Von Claude auswerten lassen“ den gesprochenen Satz als Text mit Titel und Zeit passender Termine und bei „Dauer mit Claude schätzen“ den Titel neuer Aufgaben. Grundlage sind EU-Standardvertragsklauseln.',
          'Mit diesen Diensten besteht ein Vertrag zur Auftragsverarbeitung nach Art. 28 DSGVO.',
        ],
      },
      // Anonyme Zählung, z. B. welcher Kamera-Knopf häufiger gedrückt wird (Daria, 31.10.2026)
      {
        heading: 'Erheben von Nutzungsdaten',
        paragraphs: [
          'Wir zählen anonym, wie oft einzelne Knöpfe gedrückt werden, zum Beispiel welcher Kamera-Knopf häufiger genutzt wird. Gespeichert werden nur Knopf, gewählter Look und Zeitpunkt, ohne Konto, ohne Gerät und ohne IP-Adresse. Daraus lässt sich niemand erkennen.',
          // Themenseiten auf kiezcoins.de (Maria Arkadieff, 2026-12-22), Migration 20261222000700_seiten_zaehlung.sql
          'Auf den Themenseiten von kiezcoins.de, zum Beispiel kiezcoins.de/de/to-do-liste-app, zählen wir anonym, wie oft die Seite geöffnet wird, bis zu welchem Abschnitt gescrollt wird und welcher Knopf oder welche Frage angetippt wird. Gespeichert wird nur eine Summe je Tag, Seite und Abschnitt oder Knopf, ohne Cookie, ohne Kennung, ohne Uhrzeit und ohne IP-Adresse. Einzelne Besuche lassen sich daraus nicht zusammensetzen. So sehen wir, welche Texte verständlich sind.',
          'Rechtsgrundlage ist unser berechtigtes Interesse, die Webseite und die App verständlich zu gestalten (Art. 6 Abs. 1 lit. f DSGVO). Weitere Nutzungsdaten erheben wir nicht.',
        ],
      },
      {
        heading: 'So lange bleiben Deine Daten',
        paragraphs: [
          'Deine Daten bleiben, bis Du Dein Konto löschst. „Konto löschen“ entfernt Konto, Profil, Fotos, Challenges, Kommentare, Nachrichten, Erinnerungen, Zeitpunkte der Nachrichten an den KI-Kater und der Anfragen an Claude, verbundene Kalender und Konten fürs Weiterposten, Zahlungsdaten, Meldungen, Blockierungen, Lob und Support-Anfragen sofort. Reste in Sicherungskopien verschwinden, wenn Supabase diese turnusmäßig überschreibt. Videos löscht Cloudflare spätestens 7 Tage nach dem Hochladen.',
          'Am Ende der Testphase können wir alle Daten löschen. Darüber informieren wir Dich vorher per E-Mail.',
        ],
      },
      {
        heading: 'Deine Rechte',
        paragraphs: [
          `Du hast das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung, Datenübertragbarkeit und Widerspruch (Art. 15 bis 21 DSGVO). Schreibe dafür an ${email} oder nutze den Support in der App. Vieles änderst oder löschst Du direkt unter „Dein Konto“.`,
          `Du kannst Dich bei einer Datenschutz-Aufsichtsbehörde beschweren. Zuständig für uns ist: ${authority}.`,
        ],
      },
      {
        heading: 'Alter',
        paragraphs: ['KiezCoins ist für Personen ab 18 Jahren. Wir verarbeiten keine Daten von Kindern.'],
      },
    ],
  },

  bedingungen: {
    title: 'Nutzungsbedingungen',
    intro: 'Diese Bedingungen gelten für die kostenlose Testphase von KiezCoins.',
    sections: [
      {
        heading: '1. Anbieterin und Testbetrieb',
        paragraphs: [
          `KiezCoins betreibt ${name}${hasAddress ? ' (Anschrift im Impressum)' : `, erreichbar unter ${email}`}. Die App ist eine Testversion und kostenlos. Funktionen können sich ändern, ausfallen oder wegfallen. Am Ende der Testphase können wir Daten zurücksetzen und kündigen das vorher per E-Mail an.`,
        ],
      },
      {
        heading: '2. Konto',
        paragraphs: [
          'Mitmachen dürfen Personen ab 18 Jahren. Jede Person hat ein Konto und hält ihre Zugangsdaten geheim. Die E-Mail-Adresse muss Dir gehören und erreichbar sein.',
        ],
      },
      {
        heading: '3. So gehen wir miteinander um',
        paragraphs: [
          'Es gelten die Community-Regeln. Du stellst nur Challenges, Fotos und Kommentare ein, die Du einstellen darfst. Verboten sind rechtswidrige, beleidigende, diskriminierende oder gefährliche Inhalte, Spam und Fotos von Menschen ohne deren explizites Einverständnis. Werbung ist nur im Schaufenster und in seinen Posts erlaubt.',
          'Challenges beschreiben kleine, sichere Hilfen in der Nachbarschaft. Aufgaben, die eine Erlaubnis oder eine Ausbildung voraussetzen oder besonders gefährlich sind (zum Beispiel Arbeiten an Strom, Gas oder auf Dächern), gehören nicht in die App.',
          '„Gesicht zeigen“ ist für Dein eigenes Gesicht gedacht. Richte die Kamera dabei nicht auf andere Menschen, und setze die Funktion nicht am Arbeitsplatz oder in Schule und Ausbildung ein, um andere einzuschätzen. Was der Kater dazu sagt, ist eine Vermutung im Gespräch und keine Aussage über Deine Gesundheit.',
          'Für das Anzeigen in der App räumst Du uns ein einfaches, kostenloses Recht an Deinen Inhalten ein. Für Inhalte eines öffentlichen Schaufensters gilt dieses Recht auch für die Seite unter kiezcoins.de und für Suchmaschinen. Es endet, wenn Du den Inhalt oder Dein Konto löschst.',
        ],
      },
      {
        heading: '4. Schaufenster für Läden, Vereine und Clubs',
        paragraphs: [
          'Mit einem Schaufenster stellen Läden, Vereine und Clubs sich, ihre Posts und Termine vor. Wer ein Schaufenster geschäftsmäßig betreibt, trägt ein eigenes Impressum ein (§ 5 Digitale-Dienste-Gesetz) und ist für Angaben, Angebote, Termine und Werbung selbst verantwortlich. Werbung muss als solche erkennbar sein.',
          'Logos, Fotos und Texte stellst Du nur ein, wenn Du die Rechte daran hast. Verträge über Waren, Dienstleistungen oder Termine schließt Du direkt mit Deinen Kund:innen; KiezCoins ist nicht Vertragspartei.',
          'Ein öffentliches Schaufenster ist ohne Anmeldung im Internet sichtbar und kann in Suchmaschinen erscheinen.',
        ],
      },
      {
        heading: '5. Coins laufen direkt zwischen Euch',
        paragraphs: [
          'Coins sind Versprechen von realem Geld. Das Konzept befindet sich in der Testphase. KiezCoins ist nicht Vertragspartei, nimmt kein Geld an und zahlt keins aus. Das Geld fließt direkt per Überweisung oder PayPal. Barzahlung und Treffen zur Zahlung sind nicht vorgesehen.',
          'Jede Person ist selbst dafür verantwortlich, eine Aufgabe sorgfältig zu erledigen, zugesagte Coins zu zahlen und Einnahmen gegebenenfalls zu versteuern. Eine Challenge begründet kein Arbeitsverhältnis.',
          'Edensteine sind eine ideelle Anerkennung. Sie lassen sich weder kaufen noch in Geld tauschen.',
        ],
      },
      {
        heading: '6. Melden und Moderation',
        paragraphs: [
          'Über die Fahne an Challenges und Kommentaren, über „Person melden“ oder per E-Mail meldest Du Verstöße und rechtswidrige Inhalte. Wir prüfen jede Meldung und entfernen Inhalte, die gegen diese Bedingungen oder geltendes Recht verstoßen. Bei Verstößen können wir ein Konto sperren oder das Anbieten von Coins beschränken. Wir begründen solche Entscheidungen per E-Mail. Du kannst ihnen per E-Mail widersprechen.',
        ],
      },
      {
        heading: '7. Haftung',
        paragraphs: [
          'Wir haften unbeschränkt für Vorsatz und grobe Fahrlässigkeit sowie für Schäden an Leben, Körper und Gesundheit. Sonst haften wir für den kostenlosen Testbetrieb nicht. Für Absprachen, Aufgaben und Zahlungen zwischen Nutzer:innen haften die beteiligten Personen.',
        ],
      },
      {
        heading: '8. Ende der Nutzung',
        paragraphs: [
          'Du kannst Dein Konto jederzeit unter „Dein Konto“ löschen. Wir können die Testphase jederzeit beenden und kündigen das vorher per E-Mail an.',
        ],
      },
      {
        heading: '9. Änderungen und Recht',
        paragraphs: [
          'Ändern sich diese Bedingungen, informieren wir Dich in der App oder per E-Mail. Es gilt deutsches Recht. Zwingende Verbraucherschutzvorschriften Deines Wohnsitzlandes bleiben unberührt.',
        ],
      },
    ],
  },

  regeln: {
    title: 'Community-Regeln',
    intro:
      'Die Idee hinter KiezCoins ist, dass Menschen glücklicher und gesünder sind, wenn sie miteinander kooperieren und robuste soziale Netzwerke bilden. Das setzt gegenseitige Achtung voraus. Missbräuchliches Verhalten, Sexismus, Übergriffe, Antisemitismus, politischer oder religiöser Fundamentalismus, Rassismus und Behindertenfeindlichkeit werden nicht toleriert.',
    sections: [
      {
        heading: 'Respekt gilt für alle',
        paragraphs: [
          'Wir begegnen allen Menschen mit Respekt: unabhängig von Herkunft, Hautfarbe, Religion, Geschlecht, sexueller Orientierung, geschlechtlicher Identität, Behinderung, Alter und sozialer Lage.',
        ],
      },
      {
        heading: 'Diskriminierung hat hier keinen Platz',
        paragraphs: [
          'Diskriminierung ist in Worten, Bildern, Symbolen und Codes verboten. Verfassungsfeindliche Kennzeichen, Volksverhetzung und das Leugnen oder Verharmlosen des Holocaust zeigen wir an.',
        ],
      },
      {
        heading: 'Belästigung und Bedrohung sind verboten',
        paragraphs: [
          'Verboten sind Beleidigungen, Bedrohungen, Einschüchterung, sexuelle Belästigung, Stalking und Bloßstellen.',
          'Private Daten anderer (Adresse, Klarname, Telefonnummer) dürfen niemals veröffentlicht werden. Fotos dürfen ausschließlich mit dem expliziten Einverständnis der Person veröffentlicht werden. Ein Nein beendet den Kontakt.',
        ],
      },
      {
        heading: 'Gewalt bleibt draußen',
        paragraphs: [
          'Physische und verbale Gewalt werden nicht toleriert, ebenso wenig Aufrufe zu und Verherrlichung jener. Challenges dürfen niemanden gefährden, nicht einmal Dich selbst.',
          'Herausforderungen mit Waffen, Drogen, Feuer oder besonderer Gefahr gehören nicht hierher.',
        ],
      },
      {
        heading: 'KiezCoins baut auf gegenseitiges Vertrauen',
        paragraphs: [
          'Ein Profil gehört zu einem echten Menschen oder einer Gruppe echter Menschen. KI-generierte Posts sind nicht erwünscht. Fake-Profile, Täuschung und Spam sind verboten.',
        ],
      },
      {
        heading: 'Gemeinschaft braucht Verlässlichkeit',
        paragraphs: ['Erledigte Aufgaben meldest Du wahrheitsgemäß als erledigt, sonst bleibt der Spaß auf der Strecke.'],
      },
      {
        heading: 'Fotos zeigen Orte, Ergebnisse und Erlebnisse',
        paragraphs: [
          'Bilder von erkennbaren Menschen dürfen nur mit deren explizitem Einverständnis online gehen. Pornografische Inhalte und Nacktheit sind nicht erwünscht.',
        ],
      },
      {
        heading: 'Kinder',
        paragraphs: [
          'Kinder dürfen die App nutzen, wenn Du sie als Elternteil oder Lehrkraft zu einer Gruppe hinzufügst. Du darfst Fotos Deiner Kinder posten, wenn sie sich damit wohlfühlen und damit einverstanden sind. Du darfst keine fremden Kinder ansprechen – besser Vorsicht als Nachsicht.',
        ],
      },
      {
        heading: 'So meldest Du einen Verstoß',
        paragraphs: [
          'Tippe auf die Fahne an einer Challenge oder einem Kommentar oder auf „Person melden“ im Profil. Die gemeldete Person erfährt nicht, wer sie gemeldet hat. Beabsichtigte Falschmeldungen sind selbst ein Verstoß.',
          'Rufe bei akuter Gefahr die Polizei unter 110 oder den Rettungsdienst unter 112.',
          `Für alles andere erreichst Du uns unter ${email}.`,
        ],
      },
      {
        heading: 'Blockieren schützt Dich unmittelbar',
        paragraphs: [
          'Im Profil einer Person tippst Du auf „Person blockieren“. Du siehst ihre Challenges und Kommentare dann nicht mehr und sie kann Deine Challenges weder annehmen noch kommentieren. Sie erfährt nicht den Grund. Unter „Dein Konto“ kannst Du die Blockierung wieder aufheben.',
          'Im Gruppenkalender seht Ihr beide nicht mehr, was die andere Person einträgt.',
        ],
      },
      {
        heading: 'So reagiert die Moderation',
        paragraphs: [
          'Wir prüfen Meldungen zeitnah. Bei Verstößen entfernen wir Inhalte, verwarnen, beschränken oder sperren das Konto, bei schweren Verstößen sofort und dauerhaft. Straftaten zeigen wir an.',
          'Unsere Entscheidung begründen wir per E-Mail. Du kannst ihr per E-Mail widersprechen, wir prüfen den Fall dann erneut.',
        ],
      },
      {
        paragraphs: ['Let’s have fun & do some good', 'Cat The Käptn'],
      },
    ],
  },
};
