// Design-Tokens aus Figma (Datei „KiezCoins“, Variablen-Sammlungen und Text Styles).
// Die Namen folgen den Figma-Variablen: `color/bg/screen` → `color.bg.screen`.
// Nach Änderungen in Figma hier abgleichen (siehe README, Abschnitt „Figma abgleichen“).

import { Platform, type TextStyle, type ViewStyle } from 'react-native';

import { WIDE_FROM } from './gap';
import { appLook, lookVersion, onLookChange } from './look';
import { copy, refillEntries, refillInPlace } from './refill';

// Wechsel des Looks ohne Neustart (Daria, 2026-11-30): Alles, was vom Look abhängt, steht in einem Objekt aus `live`.
// Beim Wechsel füllt `live` es an Ort und Stelle neu, in der Reihenfolge dieser Datei, so dass z. B. `text` schon die
// neue `font` liest. Komponenten halten deshalb nie eine Kopie, sondern lesen `color.…` beim Zeichnen.
const refills: (() => void)[] = [];
onLookChange(() => refills.forEach((refill) => refill()));

/** Werte, die vom Look abhängen: einmal gebaut, beim Wechsel an Ort und Stelle neu gefüllt */
function live<T extends object>(make: () => T): T {
  const value = copy(make());
  refills.push(() => refillInPlace(value as Record<string, unknown>, copy(make()) as Record<string, unknown>));
  return value;
}

/** Wie `live`, für Sammlungen von Stilen, die Komponenten direkt in `style` setzen: jeder Eintrag neu (refill.ts) */
function liveStyles<T extends object>(make: () => T): T {
  const value = copy(make());
  refills.push(() => refillEntries(value as Record<string, unknown>, copy(make()) as Record<string, unknown>));
  return value;
}

/**
 * Stylesheet, das dem Look folgt: `themed(() => StyleSheet.create({ … }))` statt `StyleSheet.create({ … })` auf
 * oberster Ebene eines Moduls. Es baut beim ersten Lesen und nach jedem Wechsel des Looks neu, `styles.x` liest wie
 * gewohnt. Taugt auch für andere Werte, die beim Laden aus den Tokens berechnet werden (Farbtabellen, Varianten).
 */
export function themed<T extends object>(make: () => T): T {
  let built: T | undefined;
  let at = -1;
  const current = (): T => {
    if (at !== lookVersion() || !built) {
      built = make();
      at = lookVersion();
    }
    return built;
  };
  return new Proxy({} as T, {
    get: (_, key) => Reflect.get(current(), key),
    has: (_, key) => Reflect.has(current(), key),
    ownKeys: () => Reflect.ownKeys(current()),
    getOwnPropertyDescriptor: (_, key) => {
      const d = Reflect.getOwnPropertyDescriptor(current(), key);
      return d ? { ...d, configurable: true } : undefined;
    },
  });
}

// Primitives
// Kiez-Look „Warm und tief“ (Daria, 2026-11-01): fast schwarzer Grund und Flächen mit warmem Unterton,
// helle Schrift leicht warm, Nebenschrift mit mehr Kontrast.
// Dark-UI-Überarbeitung (Daria, 2026-11-05): Lila #8F90FA statt #7E94FF (weniger gesättigt, wärmer, gleiche Helligkeit),
// Grund #232326 (Daria, 2026-11-05, neutral statt warm), Karten #303034 eine Stufe heller, damit sie sich ohne Rand abheben.
// Zweite Akzentfarbe Grün #89F269 statt #93F4A7. Seit 2026-11-17 #72F377: etwas Richtung Blau (Daria), Farbe des
// Systems und der Herzen in der Brille des Katers. Danach #7EE798: noch etwas blauer, weniger kräftig (Daria).
const kiezPalette = {
  /**
   * Grund: neutrales, tiefes Schwarz (Daria, 2026-11-28). Darauf leuchtet die Überschrift, und die Farben stehen rein.
   * Vorher `#252025`, Grau mit Aubergine-Ton.
   */
  black: '#161617',
  // Schrift in einem Ton (Daria, 2026-11-11): Puder, Farbton 342°. Haupt- und Nebenschrift unterscheiden sich nur
  // in Helligkeit und Sättigung, nicht im Farbton.
  /** Hauptschrift: helles Puder, H 342° S 60 % L 96 % (Daria, 2026-11-11). */
  white: '#FBEFF2',
  /** Nebenschrift: Puder, runtergeregelt, H 342° S 27 % L 83 % (Daria, 2026-11-11), auch für den gedämpften Teil großer Überschriften. */
  grey: '#E0C9D0',
  purple: '#8F90FA',
  orange: '#FFAD7E',
  /** Zweite Akzentfarbe (Daria, 2026-11-05). Auch die Herzen in den Augen des Katers. */
  green: '#7EE798',
  red: '#FF7E8B',
  pink: '#FFB2E5',
  /**
   * Flächen: neutral, eine Stufe über dem Grund (Daria, 2026-11-28). Die getönten Versuche vom selben Tag (`#372D33`,
   * Pflaume `#3A2F3D`) wirkten „schmutzig“ und „im Schleier“.
   */
  graphite: '#232325',
};

export const palette = Object.freeze(kiezPalette);

/**
 * Weitere Grundfarben des Kiez-Looks (Daria, 2026-11-13). Hier steht jede Farbe genau einmal als Wert. Komponenten
 * nutzen sie nie direkt, sondern über eine semantische Rolle in `color` unten. Teilen sich zwei Rollen eine Farbe
 * (z. B. Fokus und Menü-Icon), zeigen beide auf dieselbe Grundfarbe und lassen sich später einzeln umstellen.
 */
const swatch = {
  /** Senf: Me & Myself, Kalender, Aufgaben-Karten, „Du bist dran“ */
  senf: '#ECCF55',
  /** Senf, etwas ruhiger: Aufgaben-Karten in Routine (Daria, 2026-11-16: „ein wenig absetzen in der Intensität“) */
  senfRuhig: '#E0C96C',
  /**
   * Gelbgrün: Signalfarbe des Schaufensters (Folgen, Merken, Datum), Kreis der Bildmarke. Bis 2026-11-17 Farbe des
   * Systems (Menü, Theme Functional, Krabbe); Daria hat System und Schaufenster getauscht, das System ist jetzt Grün.
   */
  gelbgruen: '#F0FFA6',
  /** Oliv dunkel: Schrift und Rand in Gelbgrün-Ton auf den hellen Schaufenster-Karten (6,5 : 1 auf Papier) */
  olivDunkel: '#4D5A08',
  /**
   * Papierweiß: das eine Weiß für helle Flächen auf dunklem Grund (Designprinzipien 2026-11-29, Daria: „Sehe hier
   * unterschiedliches weiß“). Rahmen der Feed-Wand, gewählter Umschalter, Karten im Schaufenster, Textposts. Warm wie
   * ein Passepartout, blendet weniger als reines Weiß. Vorher gab es dafür vier Töne: #EFEEEA, #FBF7EE, #EEE0C9, #FFFFFF.
   */
  papier: '#FBF7EE',
  /** Beige: große Icons und Leisten-Icons. Keine Fläche: Flächen sind Papier. */
  beige: '#EEE0C9',
  /** Schneeweiß: aktives Nachrichten-Icon */
  schnee: '#FFFAF3',
  /** Olive hell: feste Termine in der Routine */
  olive: '#C6D195',
  /** Puder: vorgemerkte Termine in der Routine */
  puder: '#E6D6C0',
  /** Tinte auf hellen Karten */
  tinte: '#1A1A1A',
  /**
   * Aus-Zustand der An/Aus-Schalter, je Theme dunkel getönt, gleich dunkel (Daria, 2026-11-14). Friendship seit
   * 2026-11-15 ein dunkles Grau mit wenig Violett statt Lila: Aus soll nicht nach Akzent aussehen.
   */
  schalterAus: '#4A4852',
  /** Functional: dunkles Grün, passend zum Grün des Systems */
  schalterAusGruen: '#304535',
  schalterAusSenf: '#585137',
  /** Schaufenster: dunkles Oliv, passend zum Gelbgrün */
  schalterAusOliv: '#4A4E34',
  /**
   * Schrift im Ton des Themes (Daria, 2026-11-24: „eine weniger rosa Farbe, … konsistent mit gelben Buttons“). Gleiche
   * Helligkeit und Sättigung wie Puder (Haupt S 60 % L 96 %, Neben S 27 % L 83 %), nur der Farbton folgt dem Akzent:
   * Gelbgrün 70°, Senf 48°, Grün 135°. Friendship bleibt Puder 342°.
   */
  schriftGelbgruen: '#F9FBEF',
  schriftGelbgruenNeben: '#DBDFC8',
  schriftSenf: '#FBF8EF',
  schriftSenfNeben: '#DFDBC8',
  schriftGruen: '#EFFBF2',
  schriftGruenNeben: '#C8DFCE',
  /**
   * Startfarben der Kontoseite (Daria, 2026-11-17: „alle Startfarben ähnlich hell und intensiv“). Abgeglichen über die
   * Helligkeit in OKLCH: Senf, Rosa und Grün liegen bei L 0,85. Lila startet heller als der Akzent (L 0,79 statt 0,70),
   * Gelbgrün dunkler als die Signalfarbe (L 0,92 statt 0,97). Blau und Gelb wirken bei gleicher Zahl unterschiedlich hell.
   */
  lilaKonto: '#ADB1FF',
  gelbgruenKonto: '#E0F088',
  /** Reines Weiß: Rand der Herzen, Schrift auf Fotos beim Beschriften, Blatt der Textposts */
  weiss: '#FFFFFF',
  /** Fast Schwarz mit kühlem Ton: Schrift auf hellen Flächen (Systemmeldung, Abzeichen-Icon) */
  nacht: '#1F2123',
  /** Dunkles Lila, deckend: Sprechblase des Katers über anderem Inhalt */
  lilaNacht: '#3B3B55',
  /** Helles Flieder: Kreuz in der Kater-Blase, Uhr und Text der Routine-Pille */
  flieder: '#C9C9FF',
  /** Dunkles Grün: inaktive Punkte in der Finanzübersicht */
  waldgruen: '#547E49',
  /** Textposts (Blätter): Schrift, gedämpfte Schrift und Links */
  blattTinte: '#232326',
  blattTinteMatt: '#AB7C8A',
  blattLink: '#E8590C',
  /** Schriftfarbe der Wortbildmarke, wie in assets/marke/wortbildmarke.svg */
  markenLila: '#7E94FF',
  /** Platzhalter-Schaufenster: Kater-Maske und schwarzer Kreis dahinter */
  maske: '#F0F0F0',
  schwarz: '#000000',
} as const;

/** Farbe „#RRGGBB“ mit Deckkraft `a` (0 … 1) als rgba */
export function withAlpha(hex: string, a: number): string {
  const n = parseInt(hex.slice(1, 7), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

// Farben des Kiez-Looks (semantische Rollen)
const kiezColor = {
  bg: {
    screen: palette.black,
    surface: palette.graphite,
    /** Halbtransparente Fläche über Fotos (Bounty-Chip, Info-Leiste, Tab-Leiste) */
    glass: 'rgba(35, 35, 38, 0.86)',
    /** Leichte Glasfläche, z. B. das eingeklappte Blatt im Challenge-Detail */
    sheet: 'rgba(35, 35, 38, 0.45)',
    /** Overlays (Hinweise, Dialoge, Umfrage): Blur mit leichtem Stich aus Dunkel-Lila (Daria, 2026-11-02) */
    frost: 'rgba(44, 26, 70, 0.5)',
    /** Abgedunkelter, unscharfer Grund hinter Dialogen */
    scrim: 'rgba(30, 16, 50, 0.3)',
    /** Zahnrad-Menü (Daria, 2026-11-06): Kartenfarbe #303034 halbdurchsichtig über Blur, der Text dahinter verschwimmt */
    menu: 'rgba(48, 48, 52, 0.78)',
    /** Dunkle Glasfläche über Fotos, in beiden Looks dunkel */
    onPhoto: 'rgba(35, 35, 38, 0.3)',
  },
  /** Haarlinie auf dunklem Grund */
  line: {
    hairline: 'rgba(255, 240, 225, 0.12)',
    /** Feiner warmer Rand um Karten und Sprechblase im Kiez-Look, damit sie sich vom Grund abheben (2026-11-01) */
    raised: 'rgba(255, 240, 225, 0.08)',
    /** Feine Linie in der zweiten Akzentfarbe (palette.green), z. B. auf der Karte in „Meine Posts“ (Daria, 2026-11-05) */
    confirmation: 'rgba(126, 231, 152, 0.22)',
    /** Linie zwischen den Zeilen einer Liste ohne Kasten (Seitenaufbau, siehe `page`) */
    row: withAlpha(kiezPalette.white, 0.2),
    /** Kräftigere Linie zwischen Abschnitten und zwischen Einträgen ohne Karte */
    section: withAlpha(kiezPalette.white, 0.28),
  },
  /**
   * Markierter Text (Maus oder langes Drücken): Fläche wie ein Textmarker, Schrift darauf in Tinte, in jedem Look und
   * Erscheinungsbild lesbar. Im Web über `::selection` (public/index.html, Variablen aus `paintLookPage` in look.ts).
   */
  selection: { fill: swatch.senf, text: swatch.tinte },
  text: {
    primary: palette.white,
    secondary: palette.grey,
    /** Platzhalter in Eingabefeldern: deutlich blasser als eingegebener Text, damit ein Beispiel nicht wie ein Wert aussieht (Daria, 2026-11-13) */
    placeholder: 'rgba(224, 201, 208, 0.45)',
    /** Schrift auf der Akzentfläche (Primary-Button, eigene Chatblase) */
    onAccent: palette.black,
    /** Zahl auf `accent.unread` (Ungelesenes am Chat-Icon, UnreadBadge): Orange ist hell, darauf Schwarz */
    onUnread: palette.black,
    /** Schrift auf Fotos, in beiden Looks hell. Im Kiez-Look helles Puder wie die Hauptschrift, kein Grau (Daria, 2026-11-11) */
    onPhoto: kiezPalette.white,
    /** @-Namen in Beiträgen und Kommentaren: im Kiez-Look Grün (Daria, 2026-11-09), im Light-Modus Tannengrün */
    mention: palette.green,
    /** Kleine Marke auf dunklem Glas über dem Foto (z. B. „Wave“), in beiden Looks Rosa */
    /** #InDiesemMoment auf dem Foto; ohne Wert die Farbe der Marke */
    photoTag: undefined as string | undefined,
    onPhotoAccent: palette.pink,
  },
  /** Große Icons (Daria, 2026-11-05): etwas gedämpfter als die Schrift, damit Symbole nicht heller als Text wirken */
  icon: {
    large: swatch.beige,
    /**
     * Start-Animation (Daria, 2026-11-17: „färbe 2-3 kleine Zahnräder“): die drei kleinen Räder in den Akzentfarben,
     * die großen bleiben Beige. Kein Lila, das steckt schon im Schriftzug (Daria, 2026-11-17). Reihenfolge wie in gearsSvgs: oben rechts, unten Mitte, unten rechts.
     */
    startGears: { 3: palette.pink, 4: swatch.senf, 5: palette.green } as Record<number, string>,
    /** Pfeil am Ende einer Zeile (›, ↗). Ohne Wert: Nebenschrift. Klartext: Tinte wie alle Linien (Daria, 2026-11-29: „icon“) */
    trail: undefined as string | undefined,
  },
  /**
   * Startanimation (StartKater): in jedem Look der dunkle Grund und die Zahnräder des Kiez-Looks (Daria, 2026-11-28:
   * „Startanimation braucht einen dunklen Hintergrund, damit das Logo wirkt“). Die Wortbildmarke mit gelbgrünem Kreis
   * steht immer auf dunklem Grund (Designsystem). Light und Mono überschreiben diese Rolle deshalb nicht.
   */
  start: {
    ground: palette.black,
    gear: swatch.beige,
    gears: { 3: palette.pink, 4: swatch.senf, 5: palette.green } as Record<number, string>,
    /** Buchstaben der Wortbildmarke in der Startanimation */
    wordmark: swatch.markenLila,
  },
  /**
   * Untere Leiste im Kiez-Look (Daria, 2026-11-12): Aubergine statt Grau, Icons in Beige. Jede Seite hat ihre Farbe:
   * Kalender Senf, Feed Rosa, Nachrichten Schneeweiß, Menü Gelbgrün. Die aktive Seite sitzt auf einer grauen Blase.
   * In Mono zeigt der ausgewählte Tab seinen Namen auf zart lila Pille (Daria, 2026-11-27), vorerst nur dort.
   */
  nav: {
    bar: 'rgba(59, 47, 60, 0.94)',
    icon: swatch.beige,
    /** Aktive Seite im Kiez-Look: graue Blase */
    bubble: palette.graphite,
    /** Fläche des ausgewählten Tabs in Mono. Ohne Wert: seine Farbe mit 16 % Deckkraft (TabBar) */
    selectedFill: undefined as string | undefined,
    /** Fläche beim Zeigen mit der Maus. Ohne Wert: kein eigener Ton */
    hoverFill: undefined as string | undefined,
    /** Marker unter Feed und Chats, wenn der Look Farbcodes trägt. Ohne Wert: `selectedFill` */
    markerFeed: undefined as string | undefined,
    markerChat: undefined as string | undefined,
    markerGroups: undefined as string | undefined,
    /** Schrift auf einem Marker (gewählte Gruppe in der Liste); ohne Wert `text.primary` */
    onMarker: undefined as string | undefined,
    /** Verlauf statt Fläche unter dem ausgewählten Tab, von links nach rechts */
    selectedGradient: undefined as readonly [string, string] | undefined,
    /** Rand des ausgewählten Tabs, nur in Mono */
    selectedLine: undefined as string | undefined,
    /** Kalender = Me & Myself, dieselbe Grundfarbe wie accent.private */
    calendar: swatch.senf,
    /** Feed = Herz, dieselbe Grundfarbe wie accent.affection (Daria, 2026-11-13: zwei Rollen, ein Ziel) */
    feed: palette.pink,
    chat: swatch.schnee,
    /** Menü = Einstellungen. Dieselbe Grundfarbe wie accent.functional, eigene Rolle (Daria, 2026-11-13) */
    menu: palette.green,
    create: palette.purple,
    onCreate: palette.black,
    /** Plus („Neue Erinnerung“) in der Leiste. Ohne Wert die Farbe des Kalenders; bei Nacht trägt der Kalender die
     *  dunkle Tinte für den Marker, das Plus bleibt der helle Hauptknopf wie „Etwas posten“ */
    plus: undefined as string | undefined,
  },
  /** Signaturfarbe für Logo und Kater. Fashionable Look vorerst Schwarz: Das Violett #7B2FF7 hat Daria verworfen (23.10.2026), die neue Farbe steht noch aus. */
  brand: {
    signature: palette.purple,
    /** Schriftzug im Logo: im Kiez-Look und Light-Modus wie in der Marke (undefined), in Mono Schwarz */
    wordmark: undefined as string | undefined,
    /** Schriftzug, wo er einfarbig gezeichnet wird (Seitenleiste am Desktop) und der Look keinen eigenen setzt */
    wordmarkOriginal: swatch.markenLila,
  },
  accent: {
    primary: palette.purple,
    /**
     * Rand und Schrift zweitrangiger Knöpfe: im Kiez-Look der Akzent (derselbe Wert wie `primary`, damit die Bereiche
     * ihn umfärben), im Light-Modus Tinte, da helle Akzente auf Papier nicht lesbar sind.
     */
    outline: palette.purple,
    /** Rand um den Primary-Button: im Kiez-Look keiner, im Light-Modus Tinte */
    primaryLine: undefined as string | undefined,
    affection: palette.pink,
    /** „Privat“ gewählt, in jedem Umschalter: Senf wie der Kalender in der Leiste (Daria, 2026-11-12) */
    private: swatch.senf,
    /**
     * „Du bist dran“ (Daria, 2026-11-13): Gelb wie Me & Myself statt Orange. Orange bleibt Fehlern und Warnungen.
     * Im Fashionable Look wie bisher die Signalfarbe.
     */
    turn: swatch.senf,
    confirmation: palette.green,
    /**
     * Fokus (Rahmen und Cursor im aktiven Feld) und eingeschaltete Schalter im Theme Friendship (Feeds): Lila wie
     * der Akzent (Daria, 2026-11-15, vorher Gelbgrün). Happy und Functional haben eigene Farben (theme/signal.tsx).
     */
    focus: palette.purple,
    /**
     * Theme „Functional“ (Daria, 2026-11-14): Knöpfe, Schalter und Fokus auf den Seiten unter dem Menü, wie das Menü-Icon.
     * Seit 2026-11-17 Grün wie die Herzen in der Brille des Katers, dasselbe Ziel wie `confirmation` (Daria: „zwei
     * semantische Variablen, aber mit demselben Ziel“).
     */
    functional: palette.green,
    /**
     * Theme „Schaufenster“ (Daria, 2026-11-17): Knöpfe, Schalter und Fokus auf dem öffentlichen Schaufenster und seinen
     * Unterseiten in Gelbgrün, wie „Folgen“ und die Termine.
     */
    showcase: swatch.gelbgruen,
    signal: palette.orange,
    /** Zeichen für Ungelesenes am Chat-Icon (UnreadBadge), in diesem Look die Signalfarbe */
    unread: palette.orange,
    /**
     * Fehler und Pflichtfeld-Hinweise: im Kiez-Look Orange wie die Signalfarbe (Daria, 2026-11-12). Das alte Korallrot
     * #FF7E8B lag zu nah am Herz-Rosa #FFB2E5. Fashionable bleibt Rot.
     */
    error: palette.orange,
  },
  /** Routine-Karten (Daria, 2026-11-12): eigene Kartenfarben, Lila und Gelbgrün bleiben der Bedienung vorbehalten */
  routine: {
    task: swatch.senfRuhig,
    /** Aufgaben auf einem Stapel: Flieder, so heben sie sich von den übrigen Aufgaben ab (Daria, 2026-11-30: „Find another
     *  Color for batch Task“) */
    stack: swatch.flieder,
    fixed: swatch.olive,
    saved: swatch.puder,
    /** Gemerkte Termine aus einem Schaufenster: Signalfarbe des Schaufensters, so sieht man die Herkunft (Daria, 2026-11-17) */
    showcase: swatch.gelbgruen,
    ink: swatch.tinte,
    inkSoft: withAlpha(swatch.tinte, 0.68),
    inkTrack: withAlpha(swatch.tinte, 0.16),
    /** Kalendertage ohne Eintrag und die Schraffur ausgefallener Tage */
    day: withAlpha(kiezPalette.white, 0.08),
    hatch: withAlpha(kiezPalette.white, 0.16),
    /** Uhr und Text der Routine-Pille */
    pill: swatch.flieder,
    /** Rand der Karten in Routine; ohne Wert kein Rand */
    cardLine: undefined as string | undefined,
    /** Ring um den Kater auf den Karten; ohne Wert in der Farbe des Grunds */
    katerRing: undefined as string | undefined,
    /** Karten in Routine mit leichtem Schatten, z. B. weiße Karte auf getöntem Grund */
    cardRaised: false,
    /** Blasen im Tageskreis je Art: nur Klartext (2026-11-29), sonst keine */
    bubble: undefined as { event: string; task: string; saved: string } | undefined,
  },
  /** Systemmeldungen und Antworten (Frage und Krabbe): grüne Fläche mit dunkler Schrift, Grün des Systems (Daria, 2026-11-17) */
  system: {
    bg: palette.green,
    text: swatch.nacht,
    crab: palette.green,
  },
  /** Sprechblase des Katers */
  kater: {
    bubbleSolid: swatch.lilaNacht,
    close: swatch.flieder,
    /** Fläche der Blase; ohne Wert die Akzentfarbe zu 22 % */
    bubble: undefined as string | undefined,
    /** Rand der Blase; ohne Wert kein Rand */
    bubbleLine: undefined as string | undefined,
    /** Schrift in der Blase; ohne Wert die Textfarbe */
    bubbleText: undefined as string | undefined,
  },
  /** Helle Fläche auf dunklem Grund: Rahmen der Feed-Wand, Kacheln, Karten. Siehe `swatch.papier`. */
  paper: swatch.papier,
  /** Gewählter Knopf im Umschalter oben im Feed */
  segmentSelected: swatch.papier,
  /** Herzen (Likes, Herzen in der Brille): Grün mit weißem Rand */
  heart: {
    fill: palette.green,
    outline: swatch.weiss,
  },
  /** Textposts als Blätter (TextSheets, Teilen-Bilder) */
  sheet: {
    paper: swatch.papier,
    ink: swatch.blattTinte,
    inkMuted: swatch.blattTinteMatt,
    link: swatch.blattLink,
  },
  /** Schrift, die man direkt auf ein Foto schreibt */
  photoText: swatch.weiss,
  /** Schwarze Linien in Abzeichen-Icons */
  badgeInk: swatch.nacht,
  /** Inaktive Punkte in der Finanzübersicht */
  financeDotInactive: swatch.waldgruen,
  /** Offenes oder ausgeblendetes Abzeichen: Darias helle Fassung. Helle Looks brauchen ein Grau, das auf Papier trägt. */
  badgeMuted: '#F0F0F0',
  /** Platzhalter für ein leeres Schaufenster */
  showcasePlaceholder: {
    cover: [palette.purple, palette.pink, palette.orange] as const,
    mask: swatch.maske,
    circle: swatch.schwarz,
    /** Standard-Posts als kleine Plakate (Daria, 2026-11-28): Tinte und Gelbgrün, fest wie das Bild der Visitenkarte */
    posterInk: '#161616',
    posterLime: swatch.gelbgruen,
    posterRule: 'rgba(22,22,22,0.25)',
    /** „Gut zu wissen“ als weißes Plakat (Daria, 2026-11-29) */
    posterPaper: '#FFFFFF',
  },
  /**
   * Karten im Schaufenster (Daria, 2026-11-17): Gefühl wie im Kalender. Eine neutrale Kartenfarbe, die Signalfarbe (Gelbgrün) als einziger
   * Akzent, sparsam (Folgen, Merken, Datum). Schrift in Tinte.
   */
  /**
   * Karten auf „Dein Konto“ (Daria, 2026-11-17): Papier mit Schrift und Icon in Tinte, der Kreis hinter dem Icon trägt die
   * Farbe der Karte. Jede Farbe zeigt auf dieselbe Grundfarbe wie ihre Rolle: Me Senf, Schaufenster Gelbgrün (Theme
   * Schaufenster), Funktionen und Sprache Grün (Theme Functional), Gruppen, Kontakte und Tour Lila, Meine Posts Rosa,
   * Kater Weiß.
   */
  /**
   * Kontoseite (Daria, 2026-11-17): jede Zeile in der Farbe ihres Bereichs, alle Zeilen einer Gruppe im selben Ton.
   * Senf Me & Myself, Rosa Feed und Posts, Lila Friendship, Gelbgrün Schaufenster, Grün Functional. Der Kater steht
   * allein in der Farbe seiner Sprechblase.
   */
  accountCards: {
    ink: swatch.tinte,
    /** Unterzeile und Pfeil auf den Farbflächen, über 6 : 1 auf allen Stufen */
    inkSoft: withAlpha(swatch.tinte, 0.82),
    activity: swatch.senf,
    posts: palette.pink,
    // Ohne Aufhellung (Daria, 2026-11-28): die helleren Stufen wirkten milchig, feine Fugen trennen die Zeilen
    friendship: [swatch.lilaKonto, swatch.lilaKonto],
    showcase: swatch.gelbgruenKonto,
    functional: [palette.green, palette.green, palette.green],
    cat: swatch.lilaNacht,
    catInk: palette.white,
    catInkSoft: swatch.flieder,
    /** Feine Linie zwischen den Zeilen einer Gruppe; ohne Wert keine Linie (Gruppen stehen dann auf Farbflächen) */
    divider: undefined as string | undefined,
  },
  /** Karte „Du bist dran“ in „Was Du so machst“: die eine laute Fläche über den Zielen (Daria, 2026-11-28) */
  turnCard: { bg: swatch.senf, ink: swatch.tinte, inkSoft: withAlpha(swatch.tinte, 0.82) },
  /**
   * Fortschritt in „Was Du so machst“ (Balken, nächstes Ziel, offene Abzeichen) in der Farbe des Bereichs statt in Grau
   * (Designprinzipien 2026-11-29: „Kein Zustand steht nur in Grau“). `fill`: erreicht und als Nächstes, `open`: später,
   * `track`: Rinne des Balkens. Geholt bleibt Grün.
   */
  progress: { fill: swatch.senf, open: withAlpha(swatch.senf, 0.55), track: withAlpha(swatch.senf, 0.2) },
  showcaseCards: {
    /** Infokarten, Services und Termine: eine Kartenfarbe (Daria, 2026-11-17) */
    card: swatch.papier,
    /** Signal: Folgen, Merken, Datum. Gelbgrün seit dem Tausch mit dem System (Daria, 2026-11-17) */
    event: swatch.gelbgruen,
    /**
     * Zweitrangige Knöpfe: Rand und Schrift auf dem dunklen Grund in der Signalfarbe, auf den hellen Karten in Tinte.
     * Keine schwarz gefüllten Knöpfe auf den Karten (Daria, 2026-11-17).
     */
    secondaryOnDark: swatch.gelbgruen,
    secondaryOnCard: swatch.tinte,
    /** Hauptaktion als gefüllte Pille (Folgen, Zur Gruppe); ohne Wert die Signalfarbe `event` */
    action: undefined as string | undefined,
    /** Schrift auf `action`; ohne Wert Tinte */
    onAction: undefined as string | undefined,
    /**
     * Hervorgehobener Text auf den Karten (Datum): wie mit Textmarker, Signalfarbe abgeblasst, ohne Knopfform, Schrift
     * in Tinte (Daria, 2026-11-17). Leuchtgelb zu 60 % auf Papier; das helle Gelbgrün allein wäre auf Papier unsichtbar.
     */
    highlight: '#E8F897',
    /** Unterstreichung auf den Karten: Oliv dunkel zu 70 %, im Ton der Signalfarbe (Daria, 2026-11-17) */
    underlineOnCard: withAlpha(swatch.olivDunkel, 0.7),
    ink: swatch.tinte,
    inkSoft: withAlpha(swatch.tinte, 0.68),
    /** Grauer Grund unter „Neu im Schaufenster“, wie die Kartenfarbe der Feeds; Posts darauf etwas heller */
    band: palette.graphite,
    post: 'rgba(255, 240, 225, 0.06)',
  },
  /** An/Aus-Schalter im Kiez-Look */
  /** Haupt- und Nebenschrift je Theme (siehe swatch.schriftGelbgruen); `text.primary` und `text.secondary` sind Friendship */
  textTone: {
    showcase: { primary: swatch.schriftGelbgruen, secondary: swatch.schriftGelbgruenNeben },
    me: { primary: swatch.schriftSenf, secondary: swatch.schriftSenfNeben },
    // Functional wieder in Puder (Daria, 2026-11-28): grün getönte Schrift machte die Seiten unter dem Menü kalt
    functional: { primary: kiezPalette.white, secondary: kiezPalette.grey },
  },
  toggle: {
    /** Friendship: dunkles Lila */
    off: swatch.schalterAus,
    /** Functional: dunkles Grün */
    offFunctional: swatch.schalterAusGruen,
    /** Happy: dunkles Senf */
    offPrivate: swatch.schalterAusSenf,
    /** Schaufenster: dunkles Oliv */
    offShowcase: swatch.schalterAusOliv,
  },
  /** Abdunklung über Fotos, damit helle Schrift darauf lesbar bleibt (Grundfarbe des Kiez-Looks, verschieden stark) */
  overlay: {
    light: withAlpha(kiezPalette.black, 0.25),
    soft: withAlpha(kiezPalette.black, 0.3),
    medium: withAlpha(kiezPalette.black, 0.35),
    strong: withAlpha(kiezPalette.black, 0.6),
    heavy: withAlpha(kiezPalette.black, 0.72),
    /** Verlauf am unteren Fotorand statt Glasleiste (`PhotoFade`); ohne Wert bleibt die Glasleiste */
    fade: undefined as string | undefined,
  },
  /**
   * Schatten und Licht über Fotos und Bildern (2026-11-30): reines Schwarz und Weiß, in jedem Look gleich, da sie auf
   * dem Bild liegen und nicht auf dem Grund. Die Deckkraft setzt die Stelle mit `withAlpha`.
   */
  shade: {
    black: swatch.schwarz,
    white: swatch.weiss,
  },
} as const;

/**
 * Light-Modus (Daria, 2026-11-25: „das cleane Design, gleiche UI“, „wir nennen das einfach Light-Modus“). Gleicher Aufbau und dieselben
 * Rollen wie im Kiez-Look, nur auf hellem Grund: warmes Papierweiß, Tinte als Schrift. Die bunten Akzente des
 * Kiez-Looks bleiben (Daria, 2026-11-25: „Stick with bright accent colors, adjust subtle“), leicht angepasst an den
 * hellen Grund. Sie stehen als Flächen mit Tinte darauf (mindestens 4,7 : 1). Schrift und Ränder auf dem Grund sind
 * Tinte, da die hellen Akzente dort nicht lesbar wären. Die Leiste unten ist dunkel, darauf leuchten die Akzente wie
 * im Kiez-Look. Hier stehen nur die Rollen, die sich gegenüber dem Kiez-Look ändern.
 */
const light = {
  /** Grund: warmes Papierweiß */
  paper: '#F6F4F0',
  /** Flächen: Umschalter, Suchfeld, Hinweise */
  surface: '#ECE9E3',
  /** Karten, die sich vom Grund abheben (Schaufenster) */
  card: '#FFFFFF',
  /** Tinte: Hauptschrift, Ränder und Schrift auf den Akzentflächen, 14,4 : 1 auf Papier */
  ink: '#24221F',
  /** Nebenschrift: 5,6 : 1 auf Papier */
  inkSoft: '#66615A',
  /** Icons: eine Stufe weicher als die Tinte */
  icon: '#3B3732',
  /** Leiste unten: dunkle Tinte, darauf die Akzente */
  bar: '#2E2B28',
  /** Icons in der dunklen Leiste */
  barIcon: '#EEE6D8',
  /** Lila etwas tiefer als im Kiez-Look (#8F90FA): 3,1 : 1 auf Papier, Tinte darauf 4,7 : 1 */
  lila: '#7F80F2',
  /** Senf etwas kräftiger als #ECCF55, damit er auf Papier nicht verblasst */
  senf: '#E8C640',
  /** Grün etwas kräftiger als #7EE798 */
  gruen: '#5FDB82',
  /** Gelbgrün kräftiger als #F0FFA6, das auf Papier fast verschwindet */
  gelbgruen: '#DDF26B',
  /** Rosa etwas kräftiger als #FFB2E5 */
  rosa: '#F79BD6',
  /** Tannengrün: @-Namen als Schrift auf Papier, 5,8 : 1 */
  tanne: '#2E6A49',
  /** Fehler und Signal als Schrift: Rost, 5,1 : 1 auf Papier */
  rost: '#B0461A',
  /** Ausgeschaltete Schalter */
  aus: '#D3CEC6',
} as const;

const lightOverrides = {
  selection: { fill: light.senf, text: light.ink },
  paper: light.card,
  segmentSelected: light.icon,
  sheet: { paper: light.card },
  bg: {
    screen: light.paper,
    surface: light.surface,
    glass: withAlpha(light.paper, 0.92),
    sheet: withAlpha(light.paper, 0.7),
    frost: withAlpha(light.paper, 0.78),
    scrim: withAlpha(light.ink, 0.22),
    menu: withAlpha(light.card, 0.9),
  },
  line: {
    hairline: withAlpha(light.ink, 0.12),
    raised: withAlpha(light.ink, 0.07),
    confirmation: withAlpha(light.tanne, 0.25),
    row: withAlpha(light.ink, 0.2),
    section: withAlpha(light.ink, 0.28),
  },
  text: {
    primary: light.ink,
    secondary: light.inkSoft,
    placeholder: withAlpha(light.inkSoft, 0.6),
    onAccent: light.ink,
    /** Zahl auf Rost (UnreadBadge) */
    onUnread: light.paper,
    mention: light.tanne,
    onPhotoAccent: light.rosa,
  },
  icon: { large: light.icon },
  nav: {
    bar: withAlpha(light.bar, 0.96),
    icon: light.barIcon,
    bubble: '#45413C',
    calendar: light.senf,
    feed: light.rosa,
    chat: swatch.schnee,
    menu: light.gruen,
    create: light.lila,
    onCreate: light.ink,
  },
  accent: {
    primary: light.lila,
    outline: light.ink,
    primaryLine: light.ink,
    affection: light.rosa,
    private: light.senf,
    turn: light.senf,
    confirmation: light.gruen,
    focus: light.lila,
    functional: light.gruen,
    showcase: light.gelbgruen,
    signal: light.rost,
    /** Zeichen für Ungelesenes am Chat-Icon (UnreadBadge), in diesem Look die Signalfarbe */
    unread: light.rost,
    error: light.rost,
  },
  routine: {
    day: withAlpha(light.ink, 0.06),
    hatch: withAlpha(light.ink, 0.12),
    pill: light.inkSoft,
  },
  turnCard: { bg: light.senf },
  progress: { fill: light.senf, open: withAlpha(light.senf, 0.7), track: withAlpha(light.senf, 0.3) },
  system: { bg: light.gruen, text: light.ink, crab: light.tanne },
  kater: { bubbleSolid: light.card, close: light.inkSoft },
  heart: { fill: light.gruen, outline: light.ink },
  financeDotInactive: light.aus,
  badgeMuted: '#B9B3AA',
  showcaseCards: {
    card: light.card,
    event: light.gelbgruen,
    secondaryOnDark: light.ink,
    band: light.surface,
    post: light.card,
  },
  textTone: {
    showcase: { primary: light.ink, secondary: light.inkSoft },
    me: { primary: light.ink, secondary: light.inkSoft },
    functional: { primary: light.ink, secondary: light.inkSoft },
  },
  toggle: { off: light.aus, offFunctional: light.aus, offPrivate: light.aus, offShowcase: light.aus },
};

/**
 * Mono (Daria, 2026-11-25: „noch cleaner, überwiegend schwarz-weiß mit dem anderen Set an Icons“): baut auf dem
 * Light-Modus auf. Weißer Grund, Schwarz als einzige Bedienfarbe (Knöpfe, Fokus, Schalter, gewählte Reiter), Flächen
 * in hellem Grau. Farbe tragen nur noch das Herz und Fehler. Die Icons sind Linien (Phosphor, `icons/lineSvgs.ts`).
 */
const mono = {
  white: '#FFFFFF',
  /** Flächen: Umschalter, Suchfeld, Karten */
  surface: '#F2F2F2',
  /** Zweite Grau-Stufe, z. B. feste Termine */
  surface2: '#E4E4E4',
  /** Schwarz: Schrift und alle Bedienelemente, 18,9 : 1 auf Weiß */
  ink: '#111111',
  /** Nebenschrift: 5,3 : 1 auf Weiß */
  inkSoft: '#6B6B6B',
  /** Herz: einziges Rot, 3,9 : 1 auf Weiß (Symbol, keine Schrift) */
  herz: '#E5484D',
  /** Fehler als Schrift: 4,9 : 1 auf Weiß */
  fehler: '#C93A1E',
  /** Zarte Tönung für Ausgewähltes */
  lila: '#E1E2FE',
  /** Lila des Kiez-Looks für den Hauptknopf in der Leiste (Daria, 2026-11-28), Tinte darauf 6,4 : 1 */
  lilaKraeftig: '#8F90FA',
  /**
   * Karten in Routine: derselbe Farbton wie im Kiez-Look, nur heller und leichter (Daria, 2026-11-28: „Gleiche Farben
   * wie im Kiez Look, nur heller / leichter“). Nicht mit Weiß gemischt, das wirkte grau („Bitte weniger grau, hell,
   * sanft, aber gleiche Farbe“): gleicher Farbton, Helligkeit 86–88 %, Sättigung höher. Senf, Olive, Puder, Gelbgrün.
   */
  senfHell: '#FFF1B8',
  oliveHell: '#EAF3C3',
  puderHell: '#F8E4C9',
  gelbgruenHell: '#F5FFC2',
  /** Sprechblase des Katers, Gelb aus seinem Kreis */
  katerGelb: '#FFF4C2',
  /** Ausgeschaltete Schalter */
  aus: '#D4D4D4',
  /** Blasen im Tageskreis, dieselben Töne wie in Klartext (`klartext.bubbleEvent` usw.) */
  blaseTermin: '#C0DE71',
  blaseAufgabe: '#F0D266',
  blaseGespeichert: '#F9A782',
} as const;

const monoOverrides = {
  /** Markierter Text in der zarten Tönung für Ausgewähltes, Schrift in Tinte */
  selection: { fill: mono.lila, text: mono.ink },
  paper: mono.white,
  segmentSelected: mono.ink,
  sheet: { paper: mono.white },
  bg: {
    screen: mono.white,
    surface: mono.surface,
    glass: withAlpha(mono.white, 0.92),
    sheet: withAlpha(mono.white, 0.7),
    frost: withAlpha(mono.white, 0.8),
    scrim: withAlpha(mono.ink, 0.2),
    menu: withAlpha(mono.white, 0.94),
  },
  line: {
    hairline: withAlpha(mono.ink, 0.1),
    raised: withAlpha(mono.ink, 0.06),
    confirmation: withAlpha(mono.ink, 0.15),
    row: withAlpha(mono.ink, 0.2),
    section: withAlpha(mono.ink, 0.28),
  },
  text: {
    primary: mono.ink,
    secondary: mono.inkSoft,
    placeholder: withAlpha(mono.inkSoft, 0.6),
    onAccent: mono.white,
    /** Zahl auf Fehlerrot (UnreadBadge) */
    onUnread: mono.white,
    mention: mono.ink,
    onPhotoAccent: mono.white,
    // #InDiesemMoment auf dem Foto weiß mit weichem Schatten (Daria, 2026-11-25: „change to white“)
    photoTag: mono.white,
  },
  overlay: { fade: '#000000' },
  icon: { large: mono.ink, startGears: { 3: mono.ink, 4: mono.ink, 5: mono.ink } as Record<number, string> },
  nav: {
    bar: withAlpha(mono.white, 0.96),
    /** Nicht ausgewählte Tabs in derselben Tinte, nur zu 85 % (Daria, 2026-11-28: „für alle Strokes of Icons gleiche
     *  Farbe … nur für die nicht ausgewählten ein wenig durchsichtig, also so 85%“). Fest auf Weiß gemischt statt
     *  Alpha, sonst werden überlappende Striche (Doppelherz) an den Kreuzungen dunkler. */
    icon: '#353535',
    /** Ausgewählter Tab: zart lila wie die Aufgaben, schwarz umrandet (Daria, 2026-11-27) */
    selectedFill: mono.lila,
    // Grün-gelber Verlauf aus dem Grund des Katers (Daria, 2026-11-28: „grün-gelb Verlauf aus dem Icon hinterlegen“)
    selectedGradient: ['#C3E5A0', '#F8EE9C'] as const,
    selectedLine: mono.ink,
    calendar: mono.ink,
    feed: mono.ink,
    chat: mono.ink,
    menu: mono.ink,
    // Hauptknopf (Plus, Kamera) probeweise lila statt schwarz, Lila aus dem Kiez-Look, Tinte darauf (Daria, 2026-11-28)
    create: mono.lilaKraeftig,
    onCreate: mono.ink,
  },
  brand: { signature: mono.ink, wordmark: mono.ink },
  accent: {
    primary: mono.ink,
    outline: mono.ink,
    primaryLine: undefined,
    affection: mono.herz,
    private: mono.ink,
    turn: mono.ink,
    confirmation: mono.ink,
    focus: mono.ink,
    functional: mono.ink,
    showcase: mono.ink,
    signal: mono.fehler,
    /** Zeichen für Ungelesenes am Chat-Icon (UnreadBadge), in diesem Look die Signalfarbe */
    unread: mono.fehler,
    error: mono.fehler,
  },
  // Kartenfarben wie im Kiez-Look, nur heller (Daria, 2026-11-28). Schwarz darauf über 14 : 1.
  routine: {
    task: mono.senfHell,
    // Stapel: das zarte Lila des gewählten Reiters
    stack: mono.lila,
    fixed: mono.oliveHell,
    saved: mono.puderHell,
    showcase: mono.gelbgruenHell,
    // Blasen im Tageskreis wie im Kiez-Look (Maria, 2026-12-22: „Ja das wäre schön“): dieselben drei Töne, Termin,
    // Aufgabe, gespeicherter Termin. Die hellen Kartentöne gingen auf dem grauen Tageskreis unter.
    bubble: { event: mono.blaseTermin, task: mono.blaseAufgabe, saved: mono.blaseGespeichert },
    ink: mono.ink,
    pill: mono.inkSoft,
    // Schwarzer Ring um den Kater (Daria, 2026-11-27: „Katzenrand schwarz“)
    katerRing: mono.ink,
  },
  // Wie die Aufgaben-Karten der Routine: Senf, nur heller, Schwarz darauf
  turnCard: { bg: mono.senfHell, ink: mono.ink, inkSoft: mono.inkSoft },
  // Mono: Bedeutung über Füllung, gefüllt Schwarz heißt erreicht oder als Nächstes, Kontur heißt offen
  progress: { fill: mono.ink, open: mono.inkSoft, track: withAlpha(mono.ink, 0.1) },
  system: { bg: mono.surface, text: mono.ink, crab: mono.ink },
  // Der Kater spricht im Gelb seines Kreises, so hebt sich die Blase von den Karten ab (Daria, 2026-11-26)
  kater: { bubble: mono.katerGelb, bubbleSolid: mono.katerGelb, close: mono.inkSoft },
  heart: { fill: mono.herz, outline: mono.white },
  financeDotInactive: mono.aus,
  badgeMuted: '#B8B8B8',
  showcasePlaceholder: { cover: ['#EDEDED', '#F7F7F7', '#E2E2E2'] },
  accountCards: {
    // Alle Bereiche ohne graue Fläche, Zeilen durch feine Linien getrennt (Daria, 2026-11-25: „maybe thin Trennlinien?“;
    // Du in KiezCoins seit 2026-11-27 ebenso)
    activity: 'transparent',
    posts: 'transparent',
    friendship: ['transparent', 'transparent'],
    showcase: 'transparent',
    functional: ['transparent', 'transparent', 'transparent'],
    divider: withAlpha(mono.ink, 0.12),
    cat: mono.ink,
    catInk: mono.white,
    catInkSoft: mono.aus,
  },
  showcaseCards: {
    card: mono.surface,
    event: mono.surface2,
    secondaryOnDark: mono.ink,
    // Hauptaktion schwarz mit weißer Schrift, die zweite nur mit Rand, wie „Done“ und „Give up“ (Daria, 2026-11-26)
    action: mono.ink,
    onAction: mono.white,
    highlight: mono.surface2,
    underlineOnCard: withAlpha(mono.ink, 0.5),
    band: mono.surface,
    post: mono.white,
  },
  textTone: {
    showcase: { primary: mono.ink, secondary: mono.inkSoft },
    me: { primary: mono.ink, secondary: mono.inkSoft },
    functional: { primary: mono.ink, secondary: mono.inkSoft },
  },
  toggle: { off: mono.aus, offFunctional: mono.aus, offPrivate: mono.aus, offShowcase: mono.aus },
};


/**
 * Kiez in der Fassung Klartext (Daria, 2026-11-29: „Klartext ist eine Weiterentwicklung von Kiez“). Baut auf Mono
 * auf: weißer Grund, Tinte als einzige Bedienfarbe, Flächen ohne Grau. Anders als Mono bleiben die Formen von Hand
 * gezeichnet, Knöpfe sind gefüllte Tinte, Karten gezeichnete Rahmen. Senf markiert das Gewählte wie ein Textmarker.
 * Farbe tragen die Blasen im Tageskreis (je Typ eine) und die hellen Karten der Routine.
 */
const klartext = {
  /**
   * Zwei Weißtöne, Objekte immer heller als der Grund (Daria, 2026-11-29: „Objekte immer TICK heller als der
   * Hintergrund. Keine grauen Objekte“). `ground` ist der Grund der Seite. Alles, was aufliegt, ist `white`: Karten,
   * Kacheln, Termine, Papier, Leisten. Ein Objekt trägt Ton oder Linie, nie beides; mit Linie bleibt es auf dem Grund.
   */
  ground: '#EDEBE2',
  white: '#F8F7F3',
  /**
   * Post-Karte beim Zeigen und mit Tastaturfokus, eine Stufe heller als `white` (Vorschlag B, Daria, 2026-11-29: „über
   * die Helligkeit absetzt“). Beim Berühren und Drücken noch eine Stufe: reines Weiß.
   */
  surfaceHover: '#FCFBF8',
  surfacePressed: '#FFFFFF',
  /** Tinte: Schrift, Linien, Knöpfe, 16,1 : 1 auf dem Grund, 17,9 : 1 auf Weiß */
  ink: '#0D0E19',
  /** Nebenschrift: 5,3 : 1 auf dem Grund, 5,9 : 1 auf Weiß */
  inkSoft: '#5C5F70',
  /**
   * Feine Trennlinie: Tinte mit 13 % Deckkraft wie im Entwurf des Kalenders (Blatt F, 2026-12-28), auf dem Grund ein warmes
   * Mittelgrau. Das bläuliche Hellgrau #E2E2EA stammte vom weißen Grund des ersten Klartext-Schritts und war auf dem warmen
   * Grund kaum zu sehen (Maria Arkadieff, 2026-12-29: „ist das derselbe Strich wie in den Mockups?“). Festgelegt vom
   * Koordinator nach Entwurf, nicht von Maria selbst; gilt für den ganzen hellen Kiez-Look.
   */
  hairline: 'rgba(13, 14, 25, 0.13)',
  /** Marker unter dem Gewählten (Leiste, Seitenleiste, kurze Liste), Tinte darauf 13,2 : 1 */
  marker: '#F0D266',
  /** Rosa und Lila in der Helligkeit des Markers (OKLCH L 0,85 und 0,82): Tinte darauf 11,6 : 1 und 10,7 : 1 */
  markerRosa: '#F7B5D6',
  markerLila: '#BBBCFF',
  /**
   * Blasen im Tageskreis: Termin, Erinnerung, Gemerktes. In voller Stärke des Markers (Daria, 2026-11-29: „Farben
   * kräftig“), ohne Aufhellung. Grün wie Senf in OKLCH (L 0,86, C 0,14), Farbton 122°. Apricot 45° erreicht so hell
   * auf dem Bildschirm nicht dieselbe Buntheit und steht daher etwas dunkler (L 0,80, C 0,11), damit es gleich kräftig
   * wirkt.
   */
  bubbleEvent: '#C0DE71',
  bubbleTask: '#F0D266',
  bubbleSaved: '#F9A782',
} as const;

const klartextOverrides = {
  /** Markierter Text in Senf wie mit Textmarker, Tinte darauf 13,2 : 1 (Designsystem: „Senf als Marker für Gewähltes“) */
  selection: { fill: klartext.marker, text: klartext.ink },
  paper: klartext.white,
  segmentSelected: klartext.ink,
  sheet: { paper: klartext.white },
  bg: {
    screen: klartext.ground,
    surface: klartext.white,
    glass: withAlpha(klartext.ground, 0.92),
    sheet: withAlpha(klartext.ground, 0.7),
    frost: withAlpha(klartext.ground, 0.8),
    menu: withAlpha(klartext.white, 0.94),
  },
  line: {
    hairline: klartext.hairline,
    // Leiser als die Linie, wie in den anderen Looks; Fläche „hat keine Zeit“ im Kalender wie im Entwurf (Blatt F: 6 %)
    raised: withAlpha(klartext.ink, 0.06),
    row: klartext.hairline,
    section: withAlpha(klartext.ink, 0.28),
  },
  text: {
    primary: klartext.ink,
    secondary: klartext.inkSoft,
    placeholder: withAlpha(klartext.inkSoft, 0.7),
    mention: klartext.ink,
    /**
     * Schrift auf Tinte (Primary-Knopf, Mini-Fan „Teilen“, eigene Blase) im Papierweiß des Looks wie `onCreate` in der
     * Nav. Vorher kam reines #FFFFFF aus dem Mono-Look durch (Maria, 21.12.2026: „welches weiß ist das? … Passt sie zum
     * Style?“).
     */
    onAccent: klartext.white,
    onUnread: klartext.white,
  },
  icon: { large: klartext.ink, trail: klartext.ink, startGears: { 3: klartext.ink, 4: klartext.ink, 5: klartext.ink } as Record<number, string> },
  nav: {
    bar: withAlpha(klartext.white, 0.96),
    icon: klartext.ink,
    // Gewählt: Senf wie ein Textmarker unter dem Icon (Daria, 2026-11-29: „Highlight statt Pille“)
    bubble: klartext.marker,
    selectedFill: klartext.marker,
    // Zeigen: ein Ton in der ganzen App, die helle Fläche (Daria, 2026-11-29: „Hover - zwei unterschiedliche Farben.
    // nicht nötig“). Senf bleibt Gewählt.
    hoverFill: klartext.white,
    // Farbcodes bleiben (Daria, 2026-11-30: „Lila, Rosa, Gelb beibehalten, nur ästhetisch anpassen“), zugeordnet nach
    // dem Code der Bereiche (Designsystem, „Drei Themes“): Rosa für den Feed (Herz), Lila für Friendship, also Chats
    // und Gruppen (Daria, 2026-11-30: „Na Lila, wenn sie unterlegt sind“), Senf für Routine und alles Übrige. Alle drei
    // gleich hell.
    markerFeed: klartext.markerRosa,
    markerChat: klartext.markerLila,
    markerGroups: klartext.markerLila,
    selectedGradient: undefined,
    selectedLine: undefined,
    calendar: klartext.ink,
    feed: klartext.ink,
    chat: klartext.ink,
    menu: klartext.ink,
    // Hauptknopf in Tinte, Schrift und Icon weiß (Daria, 2026-11-29: „Schwarz wäre eventuell doch besser“)
    create: klartext.ink,
    onCreate: klartext.white,
  },
  brand: { signature: klartext.ink, wordmark: klartext.ink },
  accent: {
    primary: klartext.ink,
    outline: klartext.ink,
    private: klartext.ink,
    turn: klartext.ink,
    confirmation: klartext.ink,
    focus: klartext.ink,
    functional: klartext.ink,
    showcase: klartext.ink,
    /** Zeichen für Ungelesenes (Maria Arkadieff, 2026-12-23: „Zahl im Kreis“, aber „ne andere Farbe“ als Fehlerrot) */
    /** Zahl für Ungelesenes in Tinte mit weißer Ziffer (Maria Arkadieff, 2026-12-23, statt Fehler-Rot) */
    unread: klartext.ink,
  },
  routine: {
    ink: klartext.ink,
    pill: klartext.inkSoft,
    katerRing: klartext.ink,
    day: klartext.white,
    hatch: withAlpha(klartext.ink, 0.28),
    bubble: { event: klartext.bubbleEvent, task: klartext.bubbleTask, saved: klartext.bubbleSaved },
  },
  // Spur in Tinte zu 10 % wie in Mono: Die Haarlinie verschwand auf der Fläche der Karten (2026-11-29)
  progress: { fill: klartext.ink, open: klartext.inkSoft, track: withAlpha(klartext.ink, 0.1) },
  // Offene Abzeichen: Darias helle Fassung, der Kreis in Tinte statt Grau (Daria, 2026-11-29: „Keine grauen Objekte“)
  badgeMuted: klartext.ink,
  system: { bg: klartext.white, text: klartext.ink, crab: klartext.ink },
  showcaseCards: { card: klartext.white, event: klartext.white, band: klartext.white, highlight: klartext.marker },
  accountCards: { divider: klartext.hairline },
  toggle: { off: klartext.white, offFunctional: klartext.white, offPrivate: klartext.white, offShowcase: klartext.white },
};

/**
 * Kiez bei Nacht (Entwurf, Daria, 2026-11-30: „dark mode in Kiez“, „Hintergrund darf etwas grainy sein“). Klartext auf
 * dunklem Grund, mit denselben Regeln: zwei Töne, Objekte einen Tick heller als der Grund, eine Bedienfarbe, Marker
 * für Gewähltes. Der Grund ist ein warmes Dunkelgrau, Karten und Leisten eine deutliche Stufe heller (Daria, 2026-11-30,
 * als Bild). Davor stand ein Grau-Grün, OKLCH L 0,25.
 * Schrift und Linien kommen aus dem Papier (95°). Keine Fassung ist ein abgedunkeltes Hell:
 * - Tiefe über Helligkeit statt Schatten: Grund, Fläche, Zeigen, Drücken werden Stufe um Stufe heller.
 * - Schrift nicht reinweiß: Papier bei L 0,925 blendet auf Dunkel nicht und läuft nicht aus.
 * - Marker und Blasen dunkler und bunter als hell. Auf dunklem Grund wirken bunte Töne heller, als sie sind
 *   (Helmholtz-Kohlrausch), Lila am stärksten zurückgenommen, damit Senf, Rosa und Lila gleich laut stehen.
 * - Zettel bleiben Papier: Routine-Karten und Textblätter stehen hell mit Tinte darauf, gedämpft auf L 0,83 bis 0,88.
 * - Korn nur auf dem Grund (`grain`), Flächen bleiben glatt und heben sich so zusätzlich ab.
 * Kontraste (WCAG): Schrift 10,0 : 1 auf dem Grund (7,1 : 1 auf Karten), Nebenschrift 6,5 : 1 (4,6 : 1 auf Karten), Tinte auf
 * jedem Marker über 8 : 1.
 */
const nacht = {
  /** Grund: warmes Dunkelgrau (Daria 2026-11-30, Vorlage als Bild: #37342C, Leiste #636057 halb deckend). Davor Grau-Grün #1E231F */
  ground: '#37342C',
  /** Aufliegende Fläche: Karten, Leisten, Menüs. Darias Leiste (#636057 zu 50 % auf dem Grund) */
  surface: '#4D4A42',
  surfaceHover: '#56534B',
  surfacePressed: '#605D55',
  /** Feine Trennlinie */
  hairline: '#636058',
  /** Schrift und Linien: Papier, 10,0 : 1 auf dem Grund, 7,1 : 1 auf der Fläche */
  ink: '#E9E6DD',
  /** Nebenschrift: Papier gedämpft, 6,5 : 1 auf dem Grund, 4,6 : 1 auf der Fläche */
  inkSoft: '#BEBBB1',
  /** Tinte auf hellen Flächen: Marker, Zettel, Blätter */
  dark: '#0D0E19',
  /**
   * Marker für Gewähltes: dieselben Farbcodes wie hell, Senf, Rosa für den Feed, Lila für Chats und Gruppen. Jeder Ton
   * behält seinen Farbton (OKLCH H) und wird für den dunklen Grund nur dunkler und ruhiger: L 0,78 / 0,75 / 0,72, Buntheit
   * um ein Fünftel gesenkt (Daria, 2026-11-30: „Keep Color Codes consistent across different Modes, adjusting saturation
   * and lightness, not replacing one color by another“; davor Mint). Tinte darauf über 7,5 : 1.
   */
  marker: '#CDB665',
  markerRosa: '#CF9CB5',
  markerLila: '#9FA0D6',
  /** Blasen im Tageskreis: Termin, Erinnerung, Gemerktes. Farbton wie hell, dunkler (L 0,75 bis 0,80) */
  bubbleEvent: '#ABC663',
  bubbleTask: '#D8BC56',
  bubbleSaved: '#E69671',
  /** Zettel der Routine: Aufgabe, fester Termin, Gemerktes, aus einem Schaufenster. Farbton wie hell, gedämpft */
  task: '#DDCB82',
  /** Aufgaben auf einem Stapel: Flieder wie hell, gedämpft wie die anderen Zettel */
  stack: '#C4C3E6',
  fixed: '#C4CF93',
  saved: '#DAC3A4',
  showcase: '#CDDB85',
  /** Spur eines ausgeschalteten Schalters: 3,5 : 1 auf dem Grund, der Knopf im Grundton steht darauf (Prüfung 2026-11-30) */
  switchOff: '#8C887E',
  /** Herz (Rosa wie hell) und Fehler (Orange wie hell), dunkler gestellt: 5,3 : 1 und 5,8 : 1 auf dem Grund */
  herz: '#DC92C4',
  /** Herz-Symbol (Likes): Grün wie hell (#7EE798), dunkler gestellt, 6,5 : 1 auf dem Grund */
  herzGruen: '#6ED087',
  fehler: '#EE9E70',
} as const;

const nachtOverrides = {
  /** Markierter Text auf dem gedämpften Senf der Nacht, Tinte darauf über 7,5 : 1 */
  selection: { fill: nacht.marker, text: nacht.dark },
  paper: nacht.surface,
  segmentSelected: nacht.ink,
  // Papier bleibt weiß wie am Tag (Daria, 2026-11-30: „Bilderrahmen und Papier weiterhin weiß“)
  sheet: { paper: klartext.white, ink: nacht.dark },
  bg: {
    screen: nacht.ground,
    surface: nacht.surface,
    glass: withAlpha(nacht.ground, 0.92),
    sheet: withAlpha(nacht.ground, 0.7),
    frost: withAlpha(nacht.ground, 0.82),
    scrim: withAlpha('#000000', 0.5),
    menu: withAlpha(nacht.surface, 0.96),
  },
  line: {
    hairline: nacht.hairline,
    raised: nacht.hairline,
    confirmation: withAlpha(nacht.ink, 0.15),
    row: nacht.hairline,
    section: withAlpha(nacht.ink, 0.28),
  },
  text: {
    primary: nacht.ink,
    secondary: nacht.inkSoft,
    placeholder: withAlpha(nacht.inkSoft, 0.8),
    onAccent: nacht.ground,
    /** Zahl auf hellem Nacht-Orange (UnreadBadge) */
    onUnread: nacht.ground,
    mention: nacht.ink,
  },
  icon: { large: nacht.ink, trail: nacht.ink, startGears: { 3: nacht.ink, 4: nacht.ink, 5: nacht.ink } as Record<number, string> },
  nav: {
    bar: withAlpha(nacht.surface, 0.96),
    icon: nacht.ink,
    bubble: nacht.marker,
    selectedFill: nacht.marker,
    hoverFill: nacht.surface,
    markerFeed: nacht.markerRosa,
    markerChat: nacht.markerLila,
    markerGroups: nacht.markerLila,
    // Auf dem hellen Marker steht Tinte, nicht die helle Schrift der Nacht
    onMarker: nacht.dark,
    // Gewählte Icons liegen auf dem Marker und stehen deshalb in dunkler Tinte, wie in Klartext hell
    calendar: nacht.dark,
    feed: nacht.dark,
    chat: nacht.dark,
    menu: nacht.dark,
    create: nacht.ink,
    onCreate: nacht.ground,
    plus: nacht.ink,
  },
  brand: { signature: nacht.ink, wordmark: nacht.ink },
  accent: {
    primary: nacht.ink,
    outline: nacht.ink,
    affection: nacht.herz,
    private: nacht.ink,
    turn: nacht.ink,
    confirmation: nacht.ink,
    focus: nacht.ink,
    functional: nacht.ink,
    showcase: nacht.ink,
    signal: nacht.fehler,
    /** Zeichen für Ungelesenes am Chat-Icon (UnreadBadge), in diesem Look die Signalfarbe */
    unread: nacht.fehler,
    error: nacht.fehler,
  },
  routine: {
    task: nacht.task,
    stack: nacht.stack,
    fixed: nacht.fixed,
    saved: nacht.saved,
    showcase: nacht.showcase,
    ink: nacht.dark,
    pill: nacht.inkSoft,
    katerRing: nacht.ink,
    day: nacht.surface,
    hatch: withAlpha(nacht.ink, 0.28),
    bubble: { event: nacht.bubbleEvent, task: nacht.bubbleTask, saved: nacht.bubbleSaved },
  },
  turnCard: { bg: nacht.surface, ink: nacht.ink, inkSoft: nacht.inkSoft },
  progress: { fill: nacht.ink, open: nacht.inkSoft, track: withAlpha(nacht.ink, 0.12) },
  badgeMuted: nacht.ink,
  system: { bg: nacht.surface, text: nacht.ink, crab: nacht.ink },
  // Kater im Ring: Ring in der Farbe der Schrift (Daria, 2026-11-30: „Farbe des Rands passt nicht zur Schrift“), innen das
  // Gelbgrün des Logos, für die Nacht eingestellt („gelblicher“, „Keine komplett neue Farbe“)
  kater: { bubble: nacht.surface, bubbleSolid: nacht.surface, close: nacht.inkSoft },
  heart: { fill: nacht.herzGruen, outline: nacht.ground },
  financeDotInactive: nacht.hairline,
  showcasePlaceholder: { cover: [nacht.surface, nacht.surfaceHover, nacht.surfacePressed] },
  accountCards: { ink: nacht.ink, inkSoft: nacht.inkSoft, divider: nacht.hairline, cat: nacht.surface, catInk: nacht.ink, catInkSoft: nacht.inkSoft },
  // Karten im Schaufenster sind Papier wie am Tag: heller Weißton, Tinte darauf (Daria, 2026-11-30: „Bilderrahmen und
  // Papier weiterhin weiß“, zur dunklen Termin-Karte „Suboptimal“). Das Band und die Posts darauf bleiben Fläche mit
  // heller Schrift wie im Feed.
  showcaseCards: {
    card: klartext.white,
    event: klartext.white,
    band: nacht.surface,
    post: nacht.surface,
    highlight: nacht.marker,
    secondaryOnDark: nacht.ink,
    secondaryOnCard: klartext.ink,
    action: nacht.ink,
    onAction: nacht.ground,
    underlineOnCard: withAlpha(klartext.ink, 0.5),
    ink: klartext.ink,
    inkSoft: klartext.inkSoft,
  },
  textTone: {
    showcase: { primary: nacht.ink, secondary: nacht.inkSoft },
    me: { primary: nacht.ink, secondary: nacht.inkSoft },
    functional: { primary: nacht.ink, secondary: nacht.inkSoft },
  },
  toggle: { off: nacht.switchOff, offFunctional: nacht.switchOff, offPrivate: nacht.switchOff, offShowcase: nacht.switchOff },
};

/**
 * Korn auf dem Grund (Daria, 2026-11-30: „Hintergrund darf etwas grainy sein“): feines Rauschen als CSS-Hintergrund,
 * nur im Web und nur bei Nacht, Kachel 160 px. Helle und dunkle Körner im warmen Ton des Grunds, so abgewogen, dass der
 * Grund im Mittel seine Farbe behält (gemessen: ±1 von 255). Leisten und Blasen im Ton des Grunds stehen deshalb
 * nahtlos darauf. Abweichung je Pixel etwa 6 von 255. Flächen decken das Korn ab und bleiben glatt.
 */
const GRAIN_SVG =
  "<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='k' color-interpolation-filters='sRGB'>" +
  "<feTurbulence type='fractalNoise' baseFrequency='1.3' numOctaves='3' stitchTiles='stitch'/>" +
  "<feColorMatrix values='3 0 0 0 -1 3 0 0 0 -1 3 0 0 0 -1 3 0 0 0 -1'/>" +
  "<feComponentTransfer><feFuncR type='discrete' tableValues='0.06 0.74'/><feFuncG type='discrete' tableValues='0.055 0.71'/>" +
  "<feFuncB type='discrete' tableValues='0.04 0.64'/><feFuncA type='table' tableValues='0.32 0 0.06'/></feComponentTransfer>" +
  "</filter><rect width='100%' height='100%' filter='url(%23k)'/></svg>";
/**
 * Verlauf unter dem Korn (Daria, 2026-11-30, Figma „Frame 16“): ein bunter Mesh-Verlauf unter #37342C zu 96 %. Es scheinen
 * 4 % durch, oben warm rötlich (#3F3A2E), unten leicht grün (#353831). Als 5 × 7 Pixel aus Darias Rahmen gemessen, der
 * Browser zieht sie weich auf die ganze Seite. Nur im Web, wie das Korn.
 */
const MESH_PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAUAAAAHCAIAAABPxRC5AAAAPUlEQVR42i3MsQ3AMBDDwJPhfVKmy/5TvVLYJQmQ+d7HagJllbgw7R4ZphB246jWkjVSCkZ2o3LF+Z3yXH8ULhiqIXMbYQAAAABJRU5ErkJggg==';
const GRAIN =
  Platform.OS === 'web' ? `url("data:image/svg+xml;utf8,${GRAIN_SVG}"), url("data:image/png;base64,${MESH_PNG}")` : undefined;
/** Größen der beiden Ebenen: Korn als Kachel, Verlauf über die ganze Seite */
const GRAIN_SIZE = '160px 160px, 100% 100%';
/** Korn und Verlauf als CSS-Hintergrund, nur bei Nacht im Web; sonst `undefined` */
export const grain = () => (appLook.isDark ? GRAIN : undefined);
/** Größe der Ebenen zu `grain()` */
export const grainSize = () => (appLook.isDark ? GRAIN_SIZE : undefined);
/**
 * Grund mit Korn für Flächen, die den Grund der Seite malen (Seite, Rahmen, Navigator). Ohne Korn setzt es den
 * Hintergrund ausdrücklich zurück, damit ein Wechsel von Nacht auf Tag das Korn entfernt.
 */
export const groundStyle = live(() =>
  GRAIN
    ? ({ backgroundImage: appLook.isDark ? GRAIN : 'none', backgroundSize: appLook.isDark ? GRAIN_SIZE : 'auto', backgroundAttachment: 'fixed' } as object)
    : ({} as object),
);

/** Überschreibt Blätter eines verschachtelten Objekts, Arrays als Ganzes */
function override<T>(base: T, patch: unknown): T {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return (patch ?? base) as T;
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const [k, v] of Object.entries(patch as Record<string, unknown>)) out[k] = override(out[k], v);
  return out as T;
}

// Theme (semantische Farben, nur diese in Komponenten verwenden)
// Klartext: kein Verlauf und kein Rand am Gewählten, nur der Marker (2026-11-29). `override` lässt undefined stehen,
// daher hier ausdrücklich.
const markerOnly = (c: typeof kiezColor): typeof kiezColor => ({ ...c, nav: { ...c.nav, selectedGradient: undefined, selectedLine: undefined } });
const klartextColor = override(override(override(kiezColor, lightOverrides), monoOverrides), klartextOverrides);
export const color: typeof kiezColor = live(() =>
  appLook.isKlartext
    ? markerOnly(appLook.isDark ? override(klartextColor, nachtOverrides) : klartextColor)
    : appLook.isMono
      ? override(override(kiezColor, lightOverrides), monoOverrides)
      : appLook.isLight
        ? override(kiezColor, lightOverrides)
        : kiezColor,
);

/**
 * Gezeichnete Formen (Knöpfe, Felder, Blasen, Spuren der Umschalter): mit Linie in Tinte (Klartext hell) oder als
 * Fläche (Kiez bei Nacht, Daria, 2026-11-30: „eher über Flächen denn über Linien, Linien nur für Text und gezeichnete
 * Icons“). `outlined: false` heißt: Die Form steht als Fläche `fill`, eine Stufe heller als der Grund, ohne Linie.
 * Gestrichelte Rahmen (noch offen) und der Fokus behalten ihre Linie, sie tragen einen Zustand.
 */
export const shapes = live(() => ({
  outlined: !appLook.isDark,
  /**
   * Linie in Tinte um gezeichnete Formen: nur Klartext hell und handgezeichnet. In Kiez glatt (`keepOwnLook` mit `smooth`, Kalender)
   * stehen die Formen als Fläche ohne Rand wie in den Entwürfen. Komponenten fragen das hier ab, nicht den Look.
   */
  inkOutline: appLook.isKlartext && !appLook.isDark && appLook.handDrawn,
  /**
   * Schalter mit Linie in Tinte: hell auch in Kiez glatt (Kalender). In den Entwürfen F, G und M hat der ausgeschaltete
   * Schalter eine klare Kontur; als Fläche allein stünde er hell auf hellem Grund kaum sichtbar (2026-12-29, Abgleich Blatt M).
   */
  switchOutline: appLook.isKlartext && !appLook.isDark,
  fill: color.bg.surface,
  /**
   * Ausgeschnittener Ring im Grundton um ein Abzeichen, das auf einem Avatar liegt. Auf hellem Grund eine Lücke, auf
   * dunklem ein schwarzer Strich um das helle Avatar (Daria, 2026-11-30: „Schwarzer Strich um avater im dark Mode -
   * gern anpassen“). Bei Nacht liegt das Abzeichen deshalb ohne Ring auf.
   */
  cutout: !appLook.isDark,
  /**
   * Kante um Karten, die als Fläche stehen (`outlined: false`), z. B. Zettel im Stapel der Routine: dünn, gestrichelt,
   * damit gleichfarbige Karten im Stapel nicht ineinander verschwimmen (Daria, 2026-11-30: „Dünne gestrichelte Linien
   * um die Karten täten dem ganzen Vlt gut“). `undefined`: ohne Kante.
   */
  cardEdge: (appLook.isDark ? { color: nacht.dark, width: 1, dash: [4, 4] } : undefined) as { color: string; width: number; dash: number[] } | undefined,
  /** Hervorgehobene Fläche statt Rahmen, z. B. die eigene Zeile in einer Liste: eine Stufe heller als `fill` */
  strong: (appLook.isDark ? nacht.surfacePressed : color.bg.surface) as string,
  /** Gezeichnete Dinge stehen leicht schräg, z. B. Segmente und Karten im Schaufenster; Mono steht gerade */
  tilted: appLook.handDrawn as boolean,
}));

// Spacing
export const space = {
  0: 0,
  2: 2,
  4: 4,
  6: 6,
  8: 8,
  12: 12,
  16: 16,
  20: 20,
  24: 24,
  32: 32,
  // Spaltenabstand der Desktop-Fassung (Daria, 2026-11-28)
  40: 40,
  48: 48,
} as const;

/**
 * Gewählter Eintrag der Navigation in Klartext: eine Form für Seitenleiste und Leiste am Handy (Daria, 2026-11-29: „Why
 * round again“). Ein Markerstrich mit ungleichen Ecken, leicht schräg, nie eine runde Pille. Gewählt in Senf
 * (`klartext.marker`), Hover in derselben Form auf Weiß (`klartext.white`).
 */
export const markerShape = {
  borderTopLeftRadius: 3,
  borderTopRightRadius: 6,
  borderBottomRightRadius: 2,
  borderBottomLeftRadius: 5,
  transform: [{ rotate: '-1deg' }],
} as const;

export const radius = {
  // Flacher (Daria, 2026-11-13): Post 6, Eingabe 8, Karten wie die To-dos 10, große Flächen höchstens 16.
  // Pillen und Kreise bleiben rund (`full`).
  /** Eingabefelder, Suchfeld, kleine Flächen wie Vorschaubilder */
  sm: 8,
  /** Karten, Kacheln, Zeilen, Menüs, Fotos in Listen; Maß sind die To-dos */
  md: 10,
  /** Etwas größere Kästen, z. B. Hinweise und Vorschauen */
  lg: 12,
  /** Große Flächen: Dialoge, Blätter von unten, Sprechblasen */
  xl: 16,
  /** Posts im Feed und Karten im Schaufenster: kleine Rundung wie die Blätter der Text-Posts (Daria, 2026-11-07) */
  post: 6,
  full: 999,
} as const;

// Seitenaufbau
/**
 * Ein Aufbau für alle Looks (Daria, 2026-11-28: „Beide Looks haben denselben Aufbau, aber manche Elemente sind in einem
 * bestimmten Look ausgebildet. Ist ein Padding oder ein Gap anders, bekommt er eine semantische Variable, die mit dem
 * Look schaltet“). Unterseiten haben einen Kopf mit großer Überschrift, Inhalte stehen ohne Kästen auf dem Grund und
 * werden durch Linien getrennt (`color.line.row`, `color.line.section`). Große Farbflächen bleiben dem Kalender
 * vorbehalten. Komponenten lesen diese Werte und fragen nie nach dem Look.
 */
const kiezPage = {
  head: {
    /** Große Illustration im Kopf (Kater oder Motiv der Seite): bildet nur der Kiez-Look aus (Daria, 2026-11-28:
     *  „Mono hat keine große Illu im Header“) */
    illustration: true as boolean,
    /** Mit Illustration braucht der Kopf ihre Höhe, ohne sie nur die der Überschrift */
    minHeight: 200,
    paddingTop: 0 as number,
    /** So viele Zeichen je Zeile passen im Rang Titel und im Rang Überschrift in den Kopf. Neben der Illustration
     *  ist weniger Platz als ohne sie. Längere Zeilen stehen einen Rang kleiner. */
    titleFit: { title: 7 as number, heading: 13 as number },
  },
  /** Unterkante einer gehobenen Kopf-Fläche, z. B. in „Was Du so machst“ */
  heroRadius: 28,
  /** Kacheln, Fotos und Flächen ohne Kasten: im Kiez-Look kantig wie ausgeschnittenes Papier */
  tileRadius: 4 as number,
  row: {
    /** Zeile einer Gruppe im Konto */
    minHeight: 68 as number,
    /** Feld für das Icon vor der Zeile: gezeichnete Icons stehen mittig, Linien-Icons bündig mit der Überschrift */
    leadingWidth: 40 as number,
    leadingAlign: 'center' as 'center' | 'flex-start',
  },
  /** Linie des Wegs in „Deine Ziele“: Strichstärke und wie stark sie von Hand gezogen wirkt (0 = glatt) */
  route: { strokeWidth: 3 as number, wobble: 1.5 as number },
};
const monoPage = {
  head: { illustration: false, minHeight: 0, paddingTop: space[32], titleFit: { title: 13, heading: 17 } },
  tileRadius: radius.md,
  row: { minHeight: 60, leadingWidth: space[32], leadingAlign: 'flex-start' },
  route: { strokeWidth: 2, wobble: 0 },
};
// Klartext: Kopf ohne große Illustration wie Mono, Zeilen und Weg aber von Hand (2026-11-29)
const klartextPage = { ...monoPage, route: kiezPage.route };
export const page: typeof kiezPage = live(() =>
  appLook.isKlartext ? override(kiezPage, klartextPage) : appLook.isMono ? override(kiezPage, monoPage) : kiezPage,
);

// Size (Safe Areas und Bildschirmgröße kommen im Code aus useSafeAreaInsets)
export const size = {
  touchTarget: 44,
  avatar: 36,
  thumbnail: 60,
  /** Icons in Aktions- und Tab-Leisten (Figma-Icons verkleinert) */
  icon: 20,
  /**
   * Höhe von Knöpfen und antippbaren Listenzeilen (Knopfregel, Daria, 2026-12-01: „alle 52 hoch“). Eine Zahl für
   * `Button`, `NavRow` und das Verzeichnis der Gruppen, damit sie nicht auseinanderlaufen (2026-12-08).
   */
  control: 52,
} as const;

// Leiste unten am Handy
/**
 * Eine Leiste für alle Looks (2026-11-30, Daria: „Kiez und Mono teilen sich Layout und Spacing, Abweichungen erfolgen
 * über das Theme“). Aufbau, Abstände und Bewegung sind gleich; diese Werte bestimmen, wie der Look das Gewählte und die
 * Hauptaktion (Kamera im Feed, Plus in der Routine) ausbildet. TabBar liest nur sie und fragt nie nach dem Look.
 */
const kiezNavBar = {
  /**
   * Gewählter Bereich: `bubble` Fläche hinter dem Icon (Kiez dunkel, Light-Modus), `marker` Markerstrich unter der
   * ganzen Gruppe samt Hauptaktion (Klartext), `tint` Tönung mit Namen, die zum neuen Tab gleitet (Mono)
   */
  selection: 'bubble' as 'bubble' | 'marker' | 'tint',
  /** Abstand zwischen Hauptaktion und Tab in der gewählten Gruppe */
  groupGap: space[6] as number,
  /** Die übrigen Knöpfe werden schon bei der Kamera im Feed kleiner, nicht erst beim Plus in der Routine */
  compactWithCamera: false as boolean,
  main: {
    /** Breite der Hauptaktion */
    width: 72 as number,
    /** So weit ragt sie oben und unten über den Marker, damit er an ihren Rundungen nicht hervorschaut */
    overhang: 0 as number,
    /** Verlauf aus dem Kreis des Katers (FancyFill) mit leichtem Schatten statt einer Fläche */
    fancy: false as boolean,
    /** Abstand des Plus zum Kalender in der gewählten Gruppe */
    plusGap: 0 as number,
  },
  icon: {
    /** Nicht gewählte Icons kleiner, das gewählte voll (Daria, 2026-11-13) */
    idle: 0.8 as number,
    selected: 1 as number,
    /**
     * Drei Striche gleich hoch wie Kalender und Herz, gemessen an der sichtbaren Form (Daria, 2026-11-13): die
     * Striche füllen 21,5 von 35. Die Sprechblase brauchte denselben Ausgleich (30,3 von 35), seit 2026-12-23 füllt
     * sie das Raster an der Quelle (Icon-Regelwerk, „Raster für Höhe und Federbreite“) und steht wie alle anderen.
     */
    message: size.icon as number,
    burger: Math.round(((size.icon * 35) / 21.5) * 10) / 10,
    /** Kamera ohne Pille, mit eigenem Maßstab in Icon.tsx (CAMERA_SCALE 1,2) so hoch wie die anderen */
    camera: 25 as number,
    /** So klein werden die nicht gewählten Icons, wenn die Hauptaktion steht */
    compact: 0.88 as number,
  },
};
/**
 * Mono (Daria, 2026-11-27): Gewählt mit Namen auf gleitender Tönung, Hauptaktion im Verlauf. Phosphor-Linien haben
 * überall dieselbe Strichstärke: kein Höhenausgleich, alle Icons gleich groß (2026-11-27: „weirdly small“, 2026-11-28:
 * „ungleiche Strichdicke“).
 */
const monoNavBar = {
  selection: 'tint',
  groupGap: 0,
  compactWithCamera: true,
  main: { width: 64, fancy: true, plusGap: space[4] },
  // Kleiner neben der Hauptaktion als in Kiez: 0,88 × 0,88, so stand es seit 2026-11-27 in der Mono-Leiste
  icon: { idle: 1.05, selected: 1.05, message: size.icon, burger: size.icon, camera: size.icon, compact: 0.88 * 0.88 },
};
/** Klartext (2026-11-29): Markerstrich unter der Gruppe, die Hauptaktion deckt sein Ende */
const klartextNavBar = { selection: 'marker', main: { overhang: 3 } };
export const navBar: typeof kiezNavBar = live(() =>
  appLook.isKlartext ? override(kiezNavBar, klartextNavBar) : appLook.isMono ? override(kiezNavBar, monoNavBar) : kiezNavBar,
);

// Seitenleiste am Desktop
/**
 * Eine Seitenleiste für alle Looks (2026-11-30), wie `navBar` für die Leiste am Handy. DesktopNav liest nur diese
 * Werte und fragt nie nach dem Look.
 */
const kiezSideNav = {
  /** Gewählt: `tint` Fläche in der Farbe des Bereichs, `marker` Markerstrich unter Text und Icon (Klartext) */
  selection: 'tint' as 'tint' | 'marker',
  /** Gewähltes in der Farbe seines Bereichs; ohne: in der Schriftfarbe (Mono) */
  selectedInRole: true as boolean,
  /** Hauptaktion („Etwas posten“, „Neue Erinnerung“): `solid` Fläche, `drawn` gezeichnete Form (Klartext), `fancy` Verlauf mit Linie beim Zeigen (Mono) */
  main: 'solid' as 'solid' | 'drawn' | 'fancy',
  /**
   * Icon vor dem Namen, in fester Breite, damit die Namen bündig stehen (Daria, 02.12.2026: „hab mich geirrt, Icons
   * auch im Hauptmenu wieder links“). Gilt für die Seitenleiste wie für die Zeilen im Menü, nicht für Knöpfe und Pillen
   * im Inhalt, dort bleibt das Icon nach dem Label. `true` stellt den Text zuerst und das Icon dahinter.
   */
  labelFirst: false as boolean,
  /** Schrift im Gewicht des Icon-Strichs: Medium statt SemiBold (Klartext, Daria, 2026-11-29) */
  labelMedium: false as boolean,
  /** Krone für „Was Du so machst“: gezeichnet (30 hoch) oder als Linie in der Höhe der Linien-Icons (Mono) */
  crown: 'drawn' as 'drawn' | 'line',
  /**
   * Optischer Ausgleich je Icon, als Faktor auf die Größe (Daria, 02.12.2026: „bitte vereinheitlichen wie die Icons
   * aussehen“): Gleich hoch gezeichnet wirkten Kalender, Dorf und Visitenkarte groß, Haus und Krone klein, das Menü
   * winzig. Gemessen wurde die gezeichnete Fläche jedes Icons in der Leiste (Breite × Höhe, 2026-12-02); der Faktor
   * bringt sie auf dieselbe Grundfläche wie das Haus (rund 29 × 29 bei 20 pt). Der Strich bleibt 1,5 pt, weil Icon.tsx
   * ihn aus der Größe zurückrechnet. Leer: alle Icons wie gezeichnet (Mono: Phosphor ist schon gleichmäßig).
   */
  iconBalance: {} as Partial<Record<string, number>>,
};
const monoSideNav = { selectedInRole: false, main: 'fancy', crown: 'line' };
const klartextSideNav = {
  selection: 'marker',
  main: 'drawn',
  labelMedium: true,
  // Bis 2026-12-23 glich dieser Faktor die Grundfläche (Breite × Höhe) aus und machte breite Icons kleiner (Dorf 0,87,
  // Visitenkarte 0,94, Feed 0,94). Das widersprach Marias Raster vom 2026-12-23 („Breite darf abweichen, Höhe nicht“):
  // Die Flächen-Icons füllen jetzt alle dieselbe Höhe an der Quelle und stehen ohne Faktor. Nur die Krone (30 hoch
  // gezeichnet) und das Menü (drei Striche, 21,5 von 35) behalten ihren Ausgleich.
  iconBalance: { crown: 1.04, burger: 1.15 },
};
export const sideNav: typeof kiezSideNav = live(() =>
  appLook.isKlartext ? override(kiezSideNav, klartextSideNav) : appLook.isMono ? override(kiezSideNav, monoSideNav) : kiezSideNav,
);

// Blasen im Inhalt
/**
 * Fragen, Antworten, Hinweise und die Kater-Blase für alle Looks (2026-11-30), wie `navBar` und `sideNav`. Content liest
 * nur diese Werte und fragt nie nach dem Look.
 */
const kiezBubbles = () => ({
  /** Umriss jeder Blase: `plain` Fläche wie bisher, `drawn` weiß mit gezeichneter Linie und Spitze (Klartext, Daria, 2026-11-29) */
  frame: 'plain' as 'plain' | 'drawn',
  /** Kater-Blase: `plain` Fläche, `fancy` Verlauf des Kater-Kreises, atmet im selben Takt (Mono, Daria, 2026-11-28) */
  kater: 'plain' as 'plain' | 'fancy',
  /** Krabbe mit gezeichneter Außenlinie statt der äußeren Pixelkante (Klartext) */
  crabOutline: false as boolean,
});
type KiezBubbles = ReturnType<typeof kiezBubbles>;
const monoBubbles = { kater: 'fancy' };
const klartextBubbles = { frame: 'drawn', crabOutline: true };
export const bubbles: KiezBubbles = live(() =>
  appLook.isKlartext ? override(kiezBubbles(), klartextBubbles) : appLook.isMono ? override(kiezBubbles(), monoBubbles) : kiezBubbles(),
);

// Stroke
/**
 * Zurückgenommene Tinte als eigene Stufe (Daria, 2026-11-28: „eine 2. semantische Variable, font humble oder so“):
 * Schrift, Striche und Knöpfe in derselben Tinte, nur zu 85 % deckend. Die Fläche darunter bleibt, wie sie ist.
 */
export const emphasis = { humble: 0.85 };

export const stroke = live(() => ({
  ultraThin: 0.5,
  thin: 1,
  /** Rand um ein aktives Eingabefeld (Daria, 27.10.2026). Im Light-Modus deutlich dicker (Daria, 2026-11-25), da die hellen Akzente auf Papier schwächer wirken. */
  focus: appLook.isLight ? 3 : 2,
  /** Rand um den Primary-Button im Light-Modus (Daria, 2026-11-25: „Primary Button mit Stroke“) */
  primary: 1.5,
  ring: 3,
}));

// Schriften (Inter, Karla, Inter Tight, Unbounded, geladen in src/app/_layout.tsx)
// Kiez-Look: Karla statt Inter für Fließtext und Oberfläche (Daria, 2026-11-11), Fließtext in Light.
// Die Inter wirkte leblos und technisch. Den engeren Buchstabenabstand der Karla setzt `Text` (components/T.tsx).
const kiezFont = {
  light: 'Karla_300Light',
  /** Fließtext: Kiez-Look Karla Light (Daria, 2026-11-11), Fashionable Inter Light */
  text: 'Karla_300Light',
  regular: 'Karla_400Regular',
  medium: 'Karla_500Medium',
  semiBold: 'Karla_600SemiBold',
  /** Inter Tight für große Überschriften und Zahlen */
  display: 'InterTight_600SemiBold',
  /** Text über dem Foto: breite Unbounded als Kontrast zur Inter der Oberfläche (Daria, 2026-11-07) */
  onPhoto: 'Unbounded_500Medium',
  onPhotoLight: 'Unbounded_300Light',
  /** Angaben am Rand (Ort, Zeit, Zählung): im Kiez-Look dieselbe Schrift wie der Text */
  meta: 'Karla_400Regular',
  /** Angabe am Rand, hervorgehoben: Uhrzeit fester Termine im Kalender (Maria Arkadieff, 2026-12-30: „feste termine fett“) */
  metaStrong: 'Karla_600SemiBold',
};

// Felder und Auswahlknöpfe
/**
 * Eine Linie für alles Umrandete (Daria, 2026-11-29: „Vlt macht gleicher stroke Sinn“): Felder, Auswahlknöpfe und
 * Fotofelder tragen in Klartext dieselbe Linie wie Knöpfe und Pillen, 1,5 pt in Tinte. Form liest nur diese Werte.
 */
const kiezFields = {
  /** Linie in Tinte statt in der zurückgenommenen Farbe */
  inkLine: false as boolean,
  /** Stärke der Linie um Felder und Fotofelder */
  line: stroke.thin as number,
  /** Stärke der Linie um Radio und Checkbox */
  controlLine: 2 as number,
};
const klartextFields = { inkLine: true, line: stroke.primary, controlLine: stroke.primary };
export const fields: typeof kiezFields = live(() =>
  appLook.isKlartext ? override(kiezFields, klartextFields) : kiezFields,
);
/**
 * Klartext (2026-11-29): Space Grotesk für alles Gelesene, Space Mono für Angaben am Rand (Ort, Zeit, Wochentage).
 * Große Überschriften stehen in Regular mit enger Laufweite, Hervorhebung über Medium.
 */
const klartextFont: typeof kiezFont = {
  light: 'SpaceGrotesk_300Light',
  text: 'SpaceGrotesk_400Regular',
  regular: 'SpaceGrotesk_400Regular',
  medium: 'SpaceGrotesk_500Medium',
  semiBold: 'SpaceGrotesk_600SemiBold',
  display: 'SpaceGrotesk_500Medium',
  onPhoto: 'SpaceGrotesk_400Regular',
  onPhotoLight: 'SpaceMono_400Regular',
  meta: 'SpaceMono_400Regular',
  metaStrong: 'SpaceMono_700Bold',
};
export const font: typeof kiezFont = live(() => (appLook.isKlartext ? klartextFont : kiezFont));

/**
 * Schrift für einen Eigennamen in einem festen Satz, z. B. „Deine {name} Visitenkarte“ (Daria, 02.12.2026: „wäre kursiv
 * hier möglich?“). Der Name setzt sich vom festen Wort ab, damit die Zeile auch bei langen Namen lesbar bleibt. Karla
 * hat echte Kursivschnitte, die nimmt sie. Space Grotesk (Klartext) hat keinen, eine schräg gerechnete Schrift kommt
 * nicht in Frage; dort hebt Medium den Namen hervor, wie überall in Klartext.
 */
const karlaItalic: Record<string, string> = {
  Karla_300Light: 'Karla_300Light_Italic',
  Karla_400Regular: 'Karla_400Regular_Italic',
};
export function nameFont(family: string): string {
  if (appLook.isKlartext) return font.medium;
  return karlaItalic[family] ?? family;
}

// Schriftskala
/**
 * Alle Schriftgrößen der App stammen aus dieser Skala (Daria, 2026-11-28: „Hierarchien nicht klar. Größenverhältnis
 * zwischen Logo und Überschriften scheinen willkürlich“). Anker ist der Fließtext mit 15 px, jede ganze Stufe ist das
 * 1,3-fache der vorigen: 12 · 15 · 20 · 26 · 34 · 44. Die ganzen Stufen sind die Ränge der Hierarchie. Dazwischen liegen
 * halbe Stufen (Faktor 1,14) für Feinheiten innerhalb eines Rangs: 10, 13 und 17. Vorher standen 19 Größen zwischen 9
 * und 44 px nebeneinander. Rollen wählen eine Stufe, sie setzen nie eine eigene Zahl. Ausnahmen: Text-Posts
 * (`TextSheets.tsx`) und Initialen im Avatar rechnen ihre Größe aus der Breite ihrer Fläche.
 */
export const typeScale = {
  /** Halbe Stufe unter der Anmerkung: winzige Marken, z. B. Wortmarke in einer Vorschau */
  micro: 10,
  /** Rang Anmerkung: Zusatzzeilen, Zähler, Marken, Chips */
  caption: 12,
  /** Halbe Stufe: Nebenzeile unter einem Titel, Untertitel, Reiter */
  small: 13,
  /** Rang Text: Fließtext, Beschriftungen, Zeilentitel */
  body: 15,
  /** Halbe Stufe: Knöpfe, größerer Lesetext, kleine Kartentitel */
  lead: 17,
  /** Rang Abschnitt: Abschnittsüberschriften, Kartentitel, Namen, Kennzahlen */
  section: 20,
  /** Rang Überschrift: große Überschrift einer Ansicht, Titel im Detail, langer Seitentitel */
  heading: 26,
  /** Rang Titel: Seitentitel im Kopf, Willkommen */
  title: 34,
  /** Rang Schauzahl: eine sehr große Zahl je Ansicht */
  hero: 44,
} as const;

// Text Styles
/**
 * Lesegrößen am Desktop eine Stufe höher (Daria, 2026-11-29, Audit A3): Fließtext 16/21, Lesetext 16/24, Hilfstext 13.
 * Am Desktop sitzt die Leserin weiter weg, 16 px ist dort der Standard im Web. Titel, Abschnitte, Kennzahlen, Knöpfe
 * und Schrift auf Fotos bleiben: Sie sind Gestaltung, kein Lesetext, und ein Foto ist am Desktop nicht größer als am
 * Handy. Die Stufe steht wie der Look beim Laden fest (Fensterbreite ab `WIDE_FROM`), nicht bei jeder Größenänderung,
 * weil die Rollen in `StyleSheet.create` fest stehen.
 */
const DESKTOP_TYPE = Platform.OS === 'web' && typeof window !== 'undefined' && window.innerWidth >= WIDE_FROM;
/**
 * Label und Wert nebeneinander (Daria, 02.12.2026: „flex wrap! mit mind. Breite, die in der Variable gespeichert ist und
 * sich je nach Breakpoint oder je nach Theme leicht unterscheiden kann“). Ein Wert bekommt mindestens `valueMin`; reicht
 * die Zeile dafür nicht, rutscht er unter sein Label, statt mitten im Wort zu brechen. Am Desktop ist die Schrift 1 px
 * größer, Klartext (Space Grotesk) läuft breiter als Karla. Bauteil: `pairStyles` in Content.tsx.
 */
export const pair = live(() => ({
  valueMin: (DESKTOP_TYPE ? 176 : 160) + (appLook.isKlartext ? 16 : 0),
}));
/** Eine Lesegröße: am Desktop 1 px größer mit der Zeilenhöhe `desk`, sonst `fontSize` mit `lineHeight` */
const read = (fontSize: number, lineHeight: number, desk: number): { fontSize: number; lineHeight: number } =>
  DESKTOP_TYPE ? { fontSize: fontSize + 1, lineHeight: desk } : { fontSize, lineHeight };

export const text = liveStyles(() => ({
  /**
   * Große Überschrift, z. B. „Chats“, „Was Du so machst“. Im Kiez-Look in der Unbounded wie die Begrüßung im Feed
   * (Daria, 2026-11-10).
   */
  display: { fontFamily: font.onPhoto, fontSize: typeScale.heading, lineHeight: 32, letterSpacing: 0 },
  /** Titel im Challenge-Detail */
  headline: { fontFamily: font.display, fontSize: typeScale.heading, lineHeight: 30, letterSpacing: -0.5 },
  /** Titel auf Karten */
  cardTitle: { fontFamily: font.display, fontSize: typeScale.section, lineHeight: 24, letterSpacing: -0.2 },
  /** Kennzahlen (Bounty, Frist, Bilanz) */
  metric: { fontFamily: font.display, fontSize: typeScale.section, lineHeight: 24 },
  /** Kleine Kennzahlen, z. B. Edensteine in Listen, Karten und Posts (Daria 2026-11-10) */
  metricSm: { fontFamily: font.display, fontSize: typeScale.lead, lineHeight: 21 },
  title: { fontFamily: font.regular, fontSize: typeScale.section, lineHeight: 24 },
  /** Abschnittsüberschrift auf Einstellungsseiten aus mehreren Abschnitten, z. B. Funktionen (Daria, 2026-11-10) */
  settingsHeading: appLook.isLight ? { fontFamily: font.semiBold, fontSize: typeScale.section, lineHeight: 26 } : { fontFamily: font.onPhoto, fontSize: typeScale.section, lineHeight: 26 },
  body: { fontFamily: font.text, ...read(typeScale.body, 19, 21) },
  /**
   * `text/body/dark-on-color`: Fließtext dunkel auf farbiger Fläche, z. B. grüne Antworten und lila Fragen in den
   * Erklär-Blasen. Karla Regular statt Light, minimal kräftiger (Daria, 2026-11-17). Helle Schrift auf dunklem Grund
   * bleibt bei `body`.
   */
  bodyDarkOnColor: { fontFamily: font.regular, ...read(typeScale.body, 19, 21) },
  /** Fließtext halbfett, z. B. Name im Post, Text auf kleinen Buttons */
  bodyStrong: { fontFamily: font.semiBold, ...read(typeScale.body, 19, 21) },
  /** Größerer Fließtext, z. B. Menüeinträge, Zähler unter Posts */
  bodyLarge: { fontFamily: font.regular, ...read(typeScale.lead, 21, 23) },
  /** Zahlen neben den größeren Linien-Icons in Mono (Likes, Kommentare), Daria, 2026-11-26 */
  countLarge: { fontFamily: font.regular, fontSize: typeScale.section, lineHeight: 24 },
  /** Hinweise und Fehlermeldungen unter Formularfeldern, in beiden Looks Light (Daria, 2026-11-09) */
  hint: { fontFamily: font.light, ...read(typeScale.body, 19, 21) },
  /** Name im Chat und kleine Titel in Sprechblasen */
  cardTitleCompact: { fontFamily: font.display, fontSize: typeScale.lead, lineHeight: 22, letterSpacing: -0.2 },
  /** Kartentitel zwei Stufen kleiner: ein Name, dessen längstes Wort sonst nicht in die Zeile passt (große Systemschrift) */
  cardTitleSmall: { fontFamily: font.display, fontSize: typeScale.body, lineHeight: 20, letterSpacing: -0.2 },
  /** Zeile unter Posts, Gruppen und Kennzahl-Beschriftungen (Daria 2026-11-10) */
  meta: { fontFamily: font.meta, ...read(typeScale.small, 16, 17) },
  /** Kleine Zusatzzeile, z. B. Ort, Untertitel, Abzeichen-Name */
  small: { fontFamily: font.regular, ...read(typeScale.small, 16, 17) },
  caption: { fontFamily: font.regular, ...read(typeScale.caption, 15, 16) },
  labelXs: { fontFamily: font.text, fontSize: typeScale.micro, lineHeight: 12 },
  // Ab hier: Rollen aus „Typografie sauber binden“ (Daria, 2026-11-13). Jeder Text nimmt eine Rolle.
  // Im Code danach nur noch Farbe, Ausrichtung und Hervorhebung über font.* (fett im Fließtext, ausgewählt).
  /** Beschriftung halbfett-leicht, z. B. Zustand auf Karten, Zähler, Links in Listen */
  label: { fontFamily: font.medium, ...read(typeScale.body, 20, 21) },
  /** Kleine Beschriftung, z. B. Zeile unter Erinnerungen, gewählter Reiter im Umschalter, Pillen */
  labelSm: { fontFamily: font.medium, ...read(typeScale.small, 17, 18) },
  /** Kleiner Fließtext, z. B. Untertitel, Reiter im Umschalter, Bildunterschrift */
  bodySm: { fontFamily: font.regular, ...read(typeScale.small, 17, 18) },
  /** Kleine Überzeile und Chips, z. B. „Termin“, „Aufgabe“ */
  captionStrong: { fontFamily: font.medium, ...read(typeScale.caption, 15, 16) },
  /** Kleinste Marke: Zähler in Abzeichen, Tags, Schrittnummern */
  tag: { fontFamily: font.semiBold, fontSize: typeScale.caption, lineHeight: 15 },
  /** Lesetext mit mehr Zeilenabstand, z. B. Beschreibungen, Sprechblasen */
  reading: { fontFamily: font.text, ...read(typeScale.body, 22, 24) },
  /** Größerer Lesetext, z. B. Tour, Willkommen, Kater */
  readingLarge: { fontFamily: font.text, ...read(typeScale.lead, 24, 26) },
  /** Großer Name in der Leiste, z. B. Gruppe oben */
  titleLarge: { fontFamily: font.regular, fontSize: typeScale.section, lineHeight: 26 },
  /** Titel auf Erinnerungskarten */
  listTitle: { fontFamily: font.medium, fontSize: typeScale.section, lineHeight: 24, letterSpacing: -0.2 },
  /** Kurzer Titel auf der großen Routine-Karte, Rang Titel (Maria, 2026-12-22: Titel trägt die Karte wie ein Zettel) */
  cardTitleLarge: { fontFamily: font.medium, fontSize: typeScale.title, lineHeight: 38, letterSpacing: -0.6 },
  /** Mittellanger Titel auf der großen Routine-Karte, Rang Überschrift */
  cardTitleMedium: { fontFamily: font.medium, fontSize: typeScale.heading, lineHeight: 31, letterSpacing: -0.4 },
  /** Kleine Überschrift in der Unbounded, z. B. Abschnitte im Inhalt, Kater-Nachricht */
  displaySm: { fontFamily: font.onPhoto, fontSize: typeScale.section, lineHeight: 26 },
  /** Sehr große Überschrift, z. B. Willkommen */
  displayLarge: { fontFamily: font.onPhoto, fontSize: typeScale.title, lineHeight: 42, letterSpacing: -0.4 },
  /** Überschrift im Seitenkopf (Daria, 2026-11-28). Rang Titel. Passt eine Zeile nicht neben die Illustration, steht
   *  sie einen Rang kleiner, sehr lange Wörter zwei (`page.head.titleFit`). */
  pageTitle: { fontFamily: font.onPhoto, fontSize: typeScale.title, lineHeight: 38, letterSpacing: -0.4 },
  pageTitleLong: { fontFamily: font.onPhoto, fontSize: typeScale.heading, lineHeight: 32, letterSpacing: -0.4 },
  pageTitleVeryLong: { fontFamily: font.onPhoto, fontSize: typeScale.section, lineHeight: 26, letterSpacing: -0.2 },
  /** Kiez: Titel eines Eintrags ohne Karte, z. B. in „Meine Posts“ */
  entryTitle: { fontFamily: font.onPhoto, fontSize: typeScale.section, lineHeight: 26, letterSpacing: -0.2 },
  /** Kiez: Satz des Katers direkt unter dem Seitenkopf */
  saying: { fontFamily: font.regular, fontSize: typeScale.section, lineHeight: 28 },
  /** Sehr große Zahl, z. B. Vorher-Nachher-Zähler */
  metricHero: { fontFamily: font.display, fontSize: typeScale.hero, lineHeight: 48, letterSpacing: -1 },
  /** Kleinste Kennzahl, z. B. erledigt, kleine Bounty */
  metricXs: { fontFamily: font.display, fontSize: typeScale.body, lineHeight: 19 },
  /** Auf dem Foto: Titel */
  photoTitle: { fontFamily: font.onPhoto, fontSize: typeScale.lead, lineHeight: 22 },
  /** Titel der Zeilen auf der Kontoseite (Daria, 2026-11-17) */
  listItemTitle: { fontFamily: font.onPhoto, fontSize: typeScale.body, lineHeight: 20 },
  /** Eigener Name im Kopfbereich der Kontoseite (Daria, 2026-11-17) */
  profileName: { fontFamily: font.onPhoto, fontSize: typeScale.section, lineHeight: 26 },
  /** Auf dem Foto: Name, Tag, Überzeile */
  photoLabel: { fontFamily: font.onPhoto, fontSize: typeScale.body, lineHeight: 20 },
  /** Auf dem Foto: Ort */
  photoMeta: { fontFamily: font.onPhotoLight, fontSize: typeScale.small, lineHeight: 18 },
  /** Auf dem Foto: kleine Zusatzzeile */
  photoMetaSm: { fontFamily: font.onPhotoLight, fontSize: typeScale.caption, lineHeight: 16 },
  /** Text, den man selbst aufs Foto legt */
  photoText: { fontFamily: font.semiBold, fontSize: typeScale.lead, lineHeight: 21 },
  photoTextHero: { fontFamily: font.semiBold, fontSize: typeScale.heading, lineHeight: 31 },
  /** `text/button/dark-on-light`: dunkle Schrift auf heller Fläche (Primary) */
  buttonDarkOnLight: { fontFamily: font.medium, fontSize: typeScale.lead, lineHeight: 20 },
  /** `text/button/light-on-dark`: helle Schrift auf dunkler Fläche (Secondary) */
  buttonLightOnDark: { fontFamily: font.regular, fontSize: typeScale.lead, lineHeight: 20 },
}) satisfies Record<string, TextStyle>);

/**
 * Karten, die über die Helligkeit auf Zeigen, Fokus und Berühren antworten (Vorschlag B, Daria, 2026-11-29). `hover`
 * gilt für Zeigen und Tastaturfokus, `pressed` für Berühren und Drücken. Der Tastaturfokus trägt zusätzlich einen
 * Rahmen in Tinte (`focusRing`, 2 pt, 2 pt Abstand). Eingeschaltet (Daria, 2026-11-29: „B einschalten“).
 */
export const cardState = live(() => ({
  on: true as boolean,
  // Der Abzug ist auch bei Nacht weiß (`print`), er wird also wie am Tag heller
  hover: (appLook.isKlartext ? klartext.surfaceHover : color.bg.surface) as string,
  pressed: (appLook.isKlartext ? klartext.surfacePressed : color.bg.surface) as string,
  focusRing: color.text.primary,
  /**
   * Beim Zeigen hebt sich der Abzug um so viele Punkt (Entwurf, Daria, 2026-11-29: „leichte Bewegung up, ganz minimal“).
   * Nur mit Maus, nicht beim Berühren und nicht bei „Bewegung reduzieren“. 0 schaltet es ab.
   */
  lift: 2,
}));

/**
 * Abzug: Papier und Tinte des Rahmens um jeden Post (GalleryFrame). In Klartext der helle Weißton mit Tinte, auch bei
 * Nacht (Daria, 2026-11-30: „Bilderrahmen und Papier weiterhin weiß“). Der Abzug liegt dann hell auf dem dunklen Grund,
 * Text und Knöpfe darauf stehen in dunkler Tinte (17,9 : 1). In den anderen Looks Papierweiß mit fast schwarzer Tinte,
 * nur in der Wand am Desktop.
 */
export const print = live(() => ({
  paper: (appLook.isKlartext ? klartext.white : color.paper) as string,
  ink: (appLook.isKlartext ? klartext.ink : '#161616') as string,
}));

/**
 * Marken auf Fotos: „Vorher“, „Nachher“, „Wave“, „Geschlossen“, die Dauer an der Naht und die Belohnung. Eine Form für
 * alle. Klartext (Daria, 2026-11-29: „Scharfe Ecken, kein Stroke, hellere Farbe“): ein Zettel auf dem Foto, eckig, ohne
 * Linie, im hellen Weißton wie jedes aufliegende Objekt (`bg.surface`, Tinte darauf 17,9 : 1), Schrift Space Mono wie
 * alle Angaben am Rand. So sieht die Marke auf jedem Foto gleich aus. Die anderen Looks behalten ihre dunkle Pille.
 */
type PhotoTag = {
  box: ViewStyle & { backgroundColor: string };
  label: TextStyle;
  blur: boolean;
  duration: ViewStyle & { backgroundColor: string };
  durationLabel: TextStyle;
  durationInk: string;
};
export const photoTag: PhotoTag = liveStyles((): PhotoTag => appLook.isKlartext
  ? {
      box: { borderRadius: 0, paddingTop: space[4], paddingBottom: space[4], paddingHorizontal: space[8], backgroundColor: color.bg.surface },
      label: { fontFamily: font.meta, fontSize: typeScale.caption, lineHeight: 16, color: color.text.primary },
      blur: false,
      /** Dauer an der Naht: dieselbe Marke, halb über beiden Fotos */
      duration: { borderRadius: 0, height: 24, marginTop: -12, paddingHorizontal: space[8], backgroundColor: color.bg.surface },
      durationLabel: { fontFamily: font.meta, fontSize: typeScale.caption, lineHeight: 16, color: color.text.primary },
      durationInk: color.text.primary,
    }
  : {
      box: { paddingTop: space[4], paddingBottom: space[6], paddingHorizontal: space[8], borderRadius: radius.full, backgroundColor: color.overlay.heavy },
      label: { ...text.tag, letterSpacing: 0.4, color: color.text.onPhoto },
      blur: true,
      duration: { height: 26, marginTop: -13, paddingLeft: space[8], paddingRight: space[12], borderRadius: radius.full, backgroundColor: color.bg.screen },
      durationLabel: { ...text.captionStrong, color: color.text.primary },
      durationInk: color.text.primary,
    });

// Bewegung „Schranke“: holt am Anfang langsam und leicht federnd aus, kippt dann zügig und schwingt kurz nach.
// Wie eine locker baumelnde Schranke. Werte unter 0 und über 1 sind gewollt (Ausholen und Nachschwingen).
export const motion = {
  barrier: { duration: 560, bezier: [0.55, -0.3, 0.3, 1.3] as const },
  /** Feder für Dinge, die man mit dem Finger zieht und loslässt */
  barrierSpring: { friction: 5, tension: 70 },
  /** Reiterwechsel: etwas langsamer und schwerer, damit er sich greifbar anfühlt.
    *  exit: so lange gleitet der alte Reiter ganz hinaus, bevor der neue von der Seite hereinkommt. */
  tabSwitch: { duration: 620, offset: 72, exit: 180, spring: { friction: 6, tension: 38 } },
} as const;
