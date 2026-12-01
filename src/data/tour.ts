/**
 * Begrüßung nach dem Anheuern (Route `tour`): kurze Videos zu den Hauptfunktionen.
 *
 * Videos nachreichen: Datei nach `assets/tour/` legen (MP4, H.264, Hochformat 9:16, unter 10 MB)
 * und bei `video` eintragen, z. B. `video: require('../../assets/tour/posten.mp4')`.
 * Alternativ eine öffentliche Adresse, z. B. aus dem Supabase-Storage: `video: 'https://…/posten.mp4'`.
 * Ohne Video zeigt die Seite den Kater.
 */
import type { Extra, Mode } from './features';

/** Funktionen, nach denen die Einführung fragt (Daria, 01.12.2026) */
export type TourChoice = Extra | 'routine';

export type TourStep = {
  key: string;
  title: string;
  text: string;
  /** require('…mp4') oder https-Adresse */
  video?: number | string;
  /**
   * `feedback`: letzte Seite mit der Frage, wie die Erklärung war (Daria, 29.10.2026).
   * `features`: Seite davor mit Schaltern für Bilder und Textposts und die Routine (Daria, 2026-11-13).
   */
  kind?: 'feedback' | 'features' | 'question';
  /**
   * Frage direkt vor der Seite einer Funktion (Daria, 01.12.2026): `kind: 'question'` fragt, die Seite danach trägt
   * dasselbe `extra`. „Nein, ausschalten“ blendet die Seite und die Funktion aus. `routine`: Routine wie unter
   * Dein Konto › Funktionen (setRoutineShown).
   */
  extra?: TourChoice;
  /** Seite erscheint nur, wenn dieses Feature freigeschaltet ist (unlock.ts) */
  feature?: 'routine' | 'schaufenster' | 'weiterposten' | 'kalender';
  /** Seite erscheint nur, wenn dieser Modus sichtbar ist (Dein Konto › Funktionen) */
  mode?: Mode;
  /** Diese Worte im Text werden zum Link in die App (Daria, 01.12.2026: Textlink statt Knopf) */
  link?: { label: string; href: string };
  /** Ausgeblendet: Die Seite bleibt hier stehen, die Tour zeigt sie nicht */
  hidden?: boolean;
};

/** Alle Seiten. Die Route `tour` blendet Seiten zu verborgenen Modi aus. */
export const tourSteps: TourStep[] = [
  {
    key: 'posten',
    // Titel und Text von Daria (31.10.2026)
    title: 'Fotos machen – Challenges und Bilder posten',
    text: 'Siehst Du etwas, das im Kiez zu tun ist? Oder etwas, das Du besonders magst (Sticker, Blumen, Vögel, schöne Orte)? Tippe auf die Kamera, gib einen Titel und den Ort an.',
  },
  // Titel und Text von Daria (31.10.2026)
  {
    key: 'me-challenge',
    title: 'Was ist eine Me-Challenge?',
    text: 'Du packst gern an, gehst mit gutem Beispiel voran oder teilst Life-Hacks und Rezepte? Dann ist das Vorher-Nachher-Format wahrscheinlich genau das Richtige für Dich.\nZeige die Ausgangslage – schieß ein Foto von vorher und starte den Timer. Wenn Du fertig bist, folgt das „Nachher“-Foto. Dein Post zeigt beides.',
  },
  // Zwei Seiten zur We-Challenge, Erstellen und Annehmen, mit wenig Text (Daria, 01.12.2026). Texte von Claude
  {
    key: 'we-challenge',
    title: 'Eine We-Challenge erstellen',
    text: 'Im Kiez gibt es etwas zu tun? Fotografiere die Ausgangslage und poste sie als We-Challenge. Dann können andere mit anpacken.',
  },
  {
    key: 'annehmen',
    title: 'Eine We-Challenge annehmen',
    text: 'Du willst mit anpacken? Nimm eine We-Challenge in Deiner Nähe an. Ist es geschafft, zeigst Du das Ergebnis mit einem Foto.',
  },
  // Nach der We-Challenge (Daria, 31.10.2026)
  // Ergänzt von Daria (29.10.2026). Titel von Claude, Text von Daria
  {
    key: 'bild',
    title: 'Einfach ein schönes Bild',
    text: 'Ist Dir das alles ein wenig zu viel und zu kompliziert für den Anfang? Dann poste doch einfach ein nettes Bild oder Deine Lieblingsstelle im Wald. Share the Moment (aber nur, wenn Dir danach ist).',
  },
  {
    key: 'coins',
    // Titel und erster Satz von Daria (31.10.2026), Rest von Daria (29.10.2026)
    title: 'Was hat es mit den Coins auf sich?',
    text: 'Coins sind eine finanzielle Belohnung, die Nutzer:innen für das Erledigen einer Aufgabe ausschreiben. Wer beim Erstellen einer Challenge „Das ist mir bares Geld wert“ anklickt, verspricht eine materielle Belohnung. Solche Interaktionen basieren auf Vertrauen. Wir können leider nicht kontrollieren, ob das Versprechen eingehalten wird. Doch die Idee hinter KiezCoins ist, dass Menschen mit Geld und Menschen mit Zeit zum Wohl der Gemeinschaft zusammenfinden. Ob das funktioniert, testen wir gerade.',
  },
  {
    key: 'gruppen',
    mode: 'groups',
    // Titel und Text von Daria (31.10.2026)
    title: 'Gruppen: ein Feed für Deine WG, Deine Familie oder Deinen Verein',
    text: 'Verteilt We-Challenges unter Euch und sammelt Edensteine. May the best one win!',
  },
  // Titel von Daria, Text von Claude. Gestrichen (Daria, 01.12.2026)
  {
    key: 'sichtbarkeit',
    hidden: true,
    title: 'Die Sichtbarkeit Deiner öffentlichen Posts kannst Du begrenzen',
    text: 'Schalte beim Posten „Auf einen Umkreis von 5 km begrenzen“ ein. So sehen nur Menschen in Deinem Kiez den Beitrag, nicht in „Überall“. Ändern kannst Du das später im Menü des Beitrags.',
  },
  // Alle Optionen des Umschalters, ohne Einleitung: Der Titel leitet sie ein (Daria, 01.12.2026). Texte von Claude.
  // Gruppen haben eine eigene Seite davor.
  {
    key: 'privat',
    mode: 'private',
    title: 'Privat, Kiez oder Überall',
    text: 'Privat: nur für Dich.\nKiez: für alle im Umkreis von 5 km.\nÜberall: für alle, die KiezCoins nutzen.',
  },
  // Kalender und Schaufenster (Daria, 2026-11-13). Titel und Texte von Claude.
  // Reihenfolge ab hier (Daria, 01.12.2026): Schaufenster, Routine, Visitenkarte, Weiterposten, Kalender, Funktionen
  // Gestrichen (Daria, 01.12.2026): Das Schaufenster erklärt die Frage vor der Visitenkarte
  {
    key: 'schaufenster',
    hidden: true,
    feature: 'schaufenster',
    title: 'Schaufenster: Läden, Vereine und Gruppen aus Deinem Kiez',
    text: 'Im Schaufenster zeigen Läden, Vereine und Gruppen ihre neuesten Posts und Termine. Speichere einen Termin, dann steht er in Deiner Routine. Du findest die Schaufenster in Deinem Konto.',
  },
  // Frage auch vor der Routine; nur, was man nicht von allein sieht (Daria, 01.12.2026). Texte von Claude
  {
    key: 'frage-routine',
    kind: 'question',
    extra: 'routine',
    feature: 'routine',
    title: 'Möchtest Du die Routine nutzen?',
    text: 'Plane Aufgaben und Termine, einmalig oder jede Woche. Der Kater erinnert Dich.',
  },
  {
    key: 'kalender',
    extra: 'routine',
    feature: 'routine',
    title: 'Routine: Dein Kalender mit Aufgaben und Terminen',
    text: 'Halte eine Karte und zieh sie: nach rechts ist sie erledigt, nach oben verschoben. Die Routine findest Du unter „Me & Myself“.',
  },
  // Visitenkarte, Weiterposten und Kalender (Daria, 01.12.2026). Titel und Texte von Claude
  // Fragen vor Visitenkarte, Weiterposten und Kalender (Daria, 01.12.2026: „Bitte frage vor dem Slide“). Texte von Claude
  {
    key: 'frage-visitenkarte',
    kind: 'question',
    extra: 'schaufenster',
    feature: 'schaufenster',
    title: 'Möchtest Du einen öffentlichen Feed mit Visitenkarte?',
    text: 'Mit einem Schaufenster zeigst Du Deinem Kiez Posts und Termine, dazu Deine digitale Visitenkarte. Das passt für Läden, Vereine und Gruppen.',
  },
  {
    key: 'visitenkarte',
    extra: 'schaufenster',
    feature: 'schaufenster',
    title: 'Deine digitale Visitenkarte',
    text: 'Logo, Öffnungszeiten, Kontakt und Links auf einer Seite. Teile sie per Link oder QR-Code.',
  },
  {
    key: 'frage-weiterposten',
    kind: 'question',
    extra: 'weiterposten',
    feature: 'weiterposten',
    title: 'Möchtest Du auch auf anderen Plattformen posten?',
    text: 'KiezCoins gibt Deine öffentlichen Posts auf Wunsch an BlueSky, Mastodon, Instagram und andere Netzwerke weiter.',
  },
  {
    key: 'weiterposten',
    extra: 'weiterposten',
    feature: 'weiterposten',
    title: 'Weiterposten: ein Post, mehrere Netzwerke',
    text: 'Verbinde Deine Konten, zum Beispiel BlueSky oder Instagram. Dann geht jeder öffentliche Post auch dorthin. Beim Posten kannst Du einzelne abwählen.',
  },
  {
    key: 'frage-kalender',
    kind: 'question',
    extra: 'kalender',
    feature: 'kalender',
    title: 'Möchtest Du den Kalender ausprobieren?',
    text: 'Termine aus Google, iCloud oder Outlook landen in Deiner Routine, und Deine Termine aus KiezCoins in Deinem Kalender.',
  },
  {
    key: 'kalender-abo',
    extra: 'kalender',
    feature: 'kalender',
    title: 'Kalender: alle Termine an einem Ort',
    text: 'Schalte einen Kalender ein, dann stehen seine Termine in Deiner Routine.',
  },
  // Am Schluss (Daria, 2026-11-13): Bilder und Textposts und die Routine sind an und lassen sich hier ausschalten.
  // Dazu der Hinweis auf Dein Konto › Funktionen. Titel und Text von Claude
  {
    key: 'funktionen',
    kind: 'features',
    title: 'Nutze KiezCoins so, wie es für Dich passt',
    // Allgemeiner, mit Direktlink zu Dein Konto › Funktionen (Daria, 01.12.2026)
    link: { label: 'Schau Dich um', href: '/account/features' },
    text: 'Es gibt noch viel mehr Funktionen, zum Beispiel Termine aus anderen Kalendern oder Feeds, die Du ein- und ausschaltest. Schau Dich um oder schalte einfach aus, was Du nicht brauchst. Lust, gleich loszulegen?',
  },
  // Frage und Antworten von Daria
  {
    key: 'feedback',
    kind: 'feedback',
    title: 'Wie fandest Du diese Erklärung?',
    text: 'Mehrere Antworten möglich',
  },
];

/** Antworten auf der letzten Seite, Wortlaut von Daria (29.10.2026). Schlüssel wie in `tour_feedback.choices`. */
export const tourFeedbackOptions = [
  { key: 'helpful', label: 'Hilfreich' },
  { key: 'motivating', label: 'Hat mir Lust auf die App gemacht' },
  { key: 'cumbersome', label: 'Umständlich' },
  { key: 'not_needed', label: 'Hätte ich nicht gebraucht' },
] as const;
export const TOUR_FEEDBACK_OTHER_MAX = 1000;

export const TOUR_SEEN_KEY = 'tour_seen_v1';

/** Wann die App anbietet, die Tour zu zeigen (Zeitstempel in ms). Gesetzt am Ende des Onboardings. */
export const TOUR_OFFER_KEY = 'tour_offer_at_v1';
/** Etwa 5 Minuten nach der Anmeldung fragt die App, ob sie die wichtigsten Funktionen zeigen soll (Daria, 28.10.2026). */
export const TOUR_OFFER_DELAY_MS = 5 * 60 * 1000;
