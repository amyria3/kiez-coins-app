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
