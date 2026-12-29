// Inhalt der Digitalen Visitenkarte, gleich in der App (src/components/showcase/DigitalCard.tsx) und auf
// kiezcoins.de/s/<kurzname>/visitenkarte (api/_visitenkarte.mjs, dort als ortZeile und serviceListe). Reine Logik,
// geprüft in tests/visitenkarteKontakt.test.ts.

/**
 * Ortszeile unter dem Namen: Kiez und Stadt aus der Postleitzahl der Adresse, ohne Doppelung (Daria, 2026-11-23).
 * @param {{ kiez?: string | null; address?: string | null }} s
 * @returns {string}
 */
export function placeLine(s) {
  const kiez = String(s?.kiez ?? '').trim();
  const city = (String(s?.address ?? '').match(/\b\d{5}[ \t]+([^\n,]+)/)?.[1] ?? '').trim();
  if (!city) return kiez;
  if (!kiez || /^\d{5}$/.test(kiez)) return city;
  return kiez.toLowerCase().includes(city.toLowerCase()) ? kiez : `${kiez}, ${city}`;
}

/**
 * Services ohne Auszeichnung, ein Eintrag je Zeile (Aufzählungszeichen, **fett** und *kursiv* fallen weg).
 * @param {unknown} value
 * @returns {string[]}
 */
export function serviceItems(value) {
  return String(value ?? '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.replace(/^\s*[-•·]\s+/, '').replace(/\*\*(.+?)\*\*/g, '$1').replace(/\*(.+?)\*/g, '$1').trim())
    .filter(Boolean);
}

/**
 * Bekannte soziale Netzwerke: Name und Muster für den Host. Ein Link zu einem davon steht unter „Soziale Netzwerke“,
 * alle anderen unter „Webseite(n)“ (Daria, 2026-11-23: „different cards: other social networks, contact, websites“, gilt
 * für die Schaufenster-Seite in App und Web und für die Digitale Visitenkarte).
 * @type {[RegExp, string][]}
 */
export const SOCIAL_NETWORKS = [
  [/(^|\.)instagram\.com$/, 'Instagram'],
  [/(^|\.)facebook\.com$/, 'Facebook'],
  [/(^|\.)tiktok\.com$/, 'TikTok'],
  [/(^|\.)(youtube\.com|youtu\.be)$/, 'YouTube'],
  [/(^|\.)linkedin\.com$/, 'LinkedIn'],
  [/(^|\.)(x\.com|twitter\.com)$/, 'X'],
  [/(^|\.)bsky\.app$/, 'Bluesky'],
  [/(^|\.)threads\.net$/, 'Threads'],
  [/(^|\.)mastodon\.social$/, 'Mastodon'],
  [/(^|\.)pinterest\.(com|de)$/, 'Pinterest'],
  [/(^|\.)behance\.net$/, 'Behance'],
  [/(^|\.)dribbble\.com$/, 'Dribbble'],
  [/(^|\.)github\.com$/, 'GitHub'],
  [/(^|\.)xing\.com$/, 'XING'],
];

/**
 * Kurze Adresse ohne https:// und www.
 * @param {string} url
 */
export const shortUrl = (url) => String(url).replace(/^https:\/\/(www\.)?/i, '').replace(/\/$/, '');

/**
 * Netzwerk und @Name eines Links, oder null für eine gewöhnliche Webseite. Bei LinkedIn und Bluesky steht vor dem
 * Namen ein Pfadteil („linkedin.com/in/<name>“), der nicht als Name zählt (Daria, 2026-11-18).
 * @param {string} link
 * @returns {{ network: string; handle: string } | null}
 */
export function socialLink(link) {
  const short = shortUrl(link);
  const [host, ...path] = short.split('/');
  const network = SOCIAL_NETWORKS.find(([re]) => re.test(host.toLowerCase()))?.[1];
  if (!network) return null;
  const name = path.filter(Boolean).find((p) => !/^(in|company|school|showcase|profile|user|pages|channel|c)$/i.test(p));
  return { network, handle: name && network !== 'YouTube' ? `@${name.replace(/^@/, '')}` : short };
}

/** Wie die Datenbank (showcases_phone_check, Migration 20261124000100): Ziffern, Leerzeichen, + ( ) / -, 5 bis 30 Zeichen */
export const PHONE_PATTERN = /^\+?[0-9 ()/-]{5,30}$/;

/**
 * Link zum Anrufen: nur Ziffern und ein führendes +. Bei „+49 (0)341 …“ fällt die (0) weg.
 * @param {string} phone
 */
export const telLink = (phone) => {
  const p = String(phone).trim();
  return `tel:${(p.startsWith('+') ? p.replace(/\(0\)/g, '') : p).replace(/(?!^\+)[^0-9]/g, '')}`;
};

/**
 * Kontaktangaben in drei Gruppen: Kontakt (Mail, Telefon), Webseiten, soziale Netzwerke. Nur https-Links.
 * @param {{ email?: string | null; phone?: string | null; links?: string[] | null }} s
 * @returns {{ email: string; phone: string; websites: string[]; social: string[] }}
 */
export function contactGroups(s) {
  const email = String(s?.email ?? '').trim();
  const phone = String(s?.phone ?? '').trim();
  const links = (Array.isArray(s?.links) ? s.links : []).filter((l) => /^https:\/\//i.test(String(l)));
  return {
    email: /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? email : '',
    phone: PHONE_PATTERN.test(phone) ? phone : '',
    websites: links.filter((l) => !socialLink(l)),
    social: links.filter((l) => !!socialLink(l)),
  };
}

/**
 * Platzhalter für verdeckte Angaben (Daria, 07.12.2026: „Adresse, Telefonnummer und Email geblurrd darstellen und nur
 * auf Klick kopieren“). Die Karte zeigt Mail, Telefon und Adresse verschwommen; was verschwommen dasteht, ist nicht die
 * echte Angabe, sondern dieser Platzhalter in derselben Form. So steht sie bis zum Antippen weder im Bild noch im Text
 * der Seite, und niemand liest sie aus einem Screenshot oder mit einem Programm heraus. Satzzeichen, Leerzeichen und
 * Zeilen bleiben, damit die Zeile gleich lang wirkt und gleich umbricht.
 * @param {string} value
 * @returns {string}
 */
export function veil(value) {
  const letters = 'aoeinrstlmuc';
  let i = 0;
  return String(value ?? '').replace(/[\p{L}\p{N}]/gu, (ch) => {
    i += 1;
    if (/\p{N}/u.test(ch)) return String((i * 7) % 10);
    const l = letters[(i * 5) % letters.length];
    return ch === ch.toLowerCase() ? l : l.toUpperCase();
  });
}
