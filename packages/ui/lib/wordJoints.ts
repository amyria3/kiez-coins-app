/**
 * Trennen an der Wortfuge (Maria Arkadieff, 2026-12-20: „Benach-richtigungen“ statt „Benachrichti-gungen“). Die
 * Silbentrennung des Browsers kennt keine Fugen: Sie erlaubt jede Silbengrenze und nimmt die letzte, die noch in die
 * Zeile passt. Auch Trennbibliotheken nach TeX-Mustern (Hyphenopoly, geprüft 2026-12-23) liefern nur Silben.
 *
 * Darum für die langen Wörter, die in der App wirklich umbrechen, ein weiches Trennzeichen (U+00AD) an der Fuge. Ein
 * Wort mit weichem Trennzeichen trennt der Browser nur noch dort, auch bei `hyphens: auto` (in Chromium geprüft). Die
 * Liste gilt für Deutsch; der Wortstamm trifft auch Mehrzahl und Zusammensetzungen („Push-Benachrichtigungen“).
 */
const SHY = '\u00AD';

/** Wortstamm mit Fuge als „-“, nur Deutsch. Neue Wörter hier eintragen, wenn sie in der App unschön umbrechen. */
const JOINTS_DE = [
  'Benach-richtigung',
  'Freundschafts-anfrage',
  'Freundschafts-einladung',
  'Nutzungs-bedingungen',
  'Gruppen-einstellungen',
  'Gruppen-mitglied',
  'Datenschutz-erklärung',
  'System-nachrichten',
  'System-einstellungen',
  'Erscheinungs-bild',
  'Standort-freigabe',
  'Wieder-herstellen',
  'Visiten-karte',
];

const pattern = (list: string[]) => {
  const stems = list.map((w) => w.replace('-', ''));
  const joined = new Map<string, string>();
  for (const w of list) {
    const stem = w.replace('-', '');
    joined.set(stem, w.replace('-', SHY));
    // Klein, wenn das Wort hinten in einer Zusammensetzung steht („Pushbenachrichtigung“)
    joined.set(stem[0].toLowerCase() + stem.slice(1), (w[0].toLowerCase() + w.slice(1)).replace('-', SHY));
  }
  const all = [...joined.keys()].sort((a, b) => b.length - a.length || stems.indexOf(a) - stems.indexOf(b));
  return { re: new RegExp(all.join('|'), 'g'), joined };
};

const DE = pattern(JOINTS_DE);

/** Setzt die weichen Trennzeichen an den Fugen. Texte ohne eines der Wörter kommen unverändert zurück. */
export function withWordJoints(text: string, lang: string): string {
  if (lang !== 'de' || text.length < 10) return text;
  return text.replace(DE.re, (m) => DE.joined.get(m) ?? m);
}

/**
 * Gendern mit Doppelpunkt (Maria Arkadieff, 2026-12-23: „Freund:inn / en“): Der Browser bricht sonst vor dem
 * Doppelpunkt um („Freund“ / „:innen“), ganz ohne Strich. Ein Wortverbinder (U+2060) vor dem Doppelpunkt hält
 * „Freund:innen“, „Gründer:in“, „Follower:innen“ als ein Wort zusammen. Nur wenn das Wort allein nicht in die Zeile
 * passt, bricht der Browser es noch, dann vor dem Doppelpunkt.
 */
const WORD_JOINER = '\u2060';
export const withGenderColon = (text: string): string =>
  text.includes(':') ? text.replace(/(\p{L}):(?=\p{Ll})/gu, `$1${WORD_JOINER}:`) : text;

const NBSP = '\u00A0';
/**
 * Geschützte Leerzeichen für die ganze App (Daria, 2026-11-29: „geschützte Leerzeichen nutzen“): Zahl und Wort bleiben
 * in einer Zeile („12 geschafft“, „5 km“, „15 €“), ebenso ein kurzes Wort vor einer Zahl („um 17:00“, „Sa, 12.12.“)
 * und der Punkt als Trenner („Peter J. · vor 1 Std.“) bleibt am Wort davor. Kurz heißt höchstens drei Buchstaben,
 * damit keine langen Ketten entstehen, die nicht mehr umbrechen können.
 * Ein „&“ hält die Wörter links und rechts zusammen („Fotos & Notizen“), statt allein am Zeilenende zu stehen (Maria
 * Arkadieff, 2026-12-20: „Umbruch vor Fotos“).
 */
/** Längstes Wort, das ein „&“ noch an sich bindet */
const AMP_GLUE_MAX = 8;

export function protectSpaces(value: string): string {
  return value
    .replace(/(\d) (?=[\p{L}€%°])/gu, `$1${NBSP}`)
    .replace(/(^|[\s(])(\p{L}{1,3}\.?,?) (?=\d)/gu, `$1$2${NBSP}`)
    .replace(/ ·/g, `${NBSP}·`)
    // „&“ hält ein kurzes Wort dahinter fest („Fotos & Notizen“). Ist eines der Wörter lang, darf die Zeile umbrechen,
    // nach dem „&“ („Chats & / Freund:innen“) oder, wenn nur das Wort davor lang ist, vor ihm („Discussions / & Ami·e·s“).
    // Sonst klebte alles zu einem Wort, das mitten im Wort brach (Maria Arkadieff, 2026-12-23).
    .replace(/(\S+) & (?=(\S+))/g, (_, prev: string, next: string) =>
      next.length <= AMP_GLUE_MAX && prev.length > AMP_GLUE_MAX ? `${prev} &${NBSP}` : `${prev}${NBSP}&${next.length <= AMP_GLUE_MAX ? NBSP : ' '}`);
}

/**
 * Französisch setzt vor „? ! : ;“ und innerhalb von « » ein Leerzeichen. Als geschütztes Leerzeichen steht das Zeichen nie
 * allein am Zeilenanfang („Par où commencer / ?“, Maria Arkadieff, 2026-12-23).
 */
export const withFrenchSpaces = (value: string, lang: string): string =>
  lang === 'fr' ? value.replace(/ ([?!:;»])/g, `${NBSP}$1`).replace(/« /g, `«${NBSP}`) : value;
