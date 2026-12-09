// vCard des Schaufensters für „In Kontakte speichern“ (Daria, 2026-11-23). Eine Quelle für die Digitale Visitenkarte in
// der App (src/components/showcase/CardActions.tsx, Datei entsteht im Browser) und für kiezcoins.de/s/<kurzname>/kontakt.vcf
// (api/s.mjs, aus der Android- und iPhone-App). Reines JavaScript ohne Abhängigkeiten wie data/cardActions.mjs: Metro
// lädt .mjs, die Vercel-Funktion importiert die Datei relativ, die Tests bündeln sie mit esbuild.

import { isCardShareToken, withCardKey } from './cardOnly.mjs';
import { serviceItems } from './digitalCard.mjs';
import { cardContact, personCardLinks, splitName } from './teamCard.mjs';

const SITE = 'https://kiezcoins.de';

/** Text für vCard und iCalendar: Backslash, Semikolon, Komma und Zeilenumbruch maskieren (RFC 6350, 3.4; RFC 5545, 3.3.11) */
export const icsText = (s) =>
  String(s ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');

/** Zeilen über 75 Byte falten (RFC 5545, 3.1; RFC 6350, 3.2). Gezählt wird in Zeichen bis 70, das reicht auch für Umlaute. */
export function icsFold(line) {
  const chars = Array.from(line);
  if (chars.length <= 70) return line;
  const parts = [];
  for (let i = 0; i < chars.length; i += 70) parts.push((i ? ' ' : '') + chars.slice(i, i + 70).join(''));
  return parts.join('\r\n');
}

/**
 * Freitext aus einem Formular: eine Zeile bzw. kurzer Absatz, ohne Steuerzeichen, gekürzt
 * @param {unknown} value
 * @param {number} max
 */
export function cleanText(value, max) {
  return String(value ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, ' ')
    .trim()
    .slice(0, max);
}

/** Datum wie „23.11.2026“, in Berliner Zeit */
export const contactDate = (now) =>
  new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', year: 'numeric' }).format(now);

/**
 * Ansicht der Digitalen Visitenkarte auf kiezcoins.de, mit Schlüssel, wenn bekannt (Angaben nur für die Karte,
 * 2026-12-01)
 * @param {string} slug
 * @param {string | null} [key]
 */
export const cardLink = (slug, key) => withCardKey(`${SITE}/s/${slug}/visitenkarte`, key);

/**
 * Daten für „In Kontakte speichern“ begrenzen. Team und ein gültiger, befristeter Freigabeschlüssel dürfen private Angaben
 * behalten. Alte dauerhafte Schlüssel erteilen keine Freigabe mehr. Ohne beides werden ausdrücklich nur für die Karte bestimmte Felder entfernt, ebenso persönliche
 * Ausblendungen und der geheime Linkschlüssel. Die öffentlichen DB-Abfragen filtern ebenfalls; diese Schranke schützt
 * zusätzlich, falls ein Aufrufer versehentlich ein privates Kartenobjekt übergibt.
 * @template {Record<string, any>} T
 * @param {T} card
 * @param {boolean} owner
 * @returns {T}
 */
export function contactCardForViewer(card, owner = false) {
  if (owner || isCardShareToken(card.cardKey ?? card.card_key) || isCardShareToken(card.person?.cardKey)) return card;
  const cardOnly = Array.isArray(card.cardOnly) ? card.cardOnly : [];
  const privateLinks = new Set(Array.isArray(card.cardOnlyLinks) ? card.cardOnlyLinks : []);
  const person = card.person
    ? {
        ...card.person,
        cardKey: '',
        email: card.person.hidden?.includes('email') ? undefined : card.person.email,
        phone: card.person.hidden?.includes('phone') ? undefined : card.person.phone,
        links: (card.person.links ?? []).filter((link) => !card.person.hiddenLinks?.includes(link)),
      }
    : card.person;
  return {
    ...card,
    cardKey: undefined,
    card_key: undefined,
    address: cardOnly.includes('address') ? undefined : card.address,
    email: cardOnly.includes('email') ? undefined : card.email,
    phone: cardOnly.includes('phone') ? undefined : card.phone,
    links: (card.links ?? []).filter((link) => !privateLinks.has(link)),
    website: privateLinks.has(card.website) ? undefined : card.website,
    person,
  };
}

/**
 * vCard 3.0 des Schaufensters. Die Notiz beginnt mit dem Datum und, wenn angegeben, dem Ort der Begegnung, danach
 * folgen die eigene Notiz, Kompetenzen & Services und Öffnungszeiten.
 * Mit `person` (Personenkarte, Daria, 2026-12-01) ist der Eintrag ein Mensch: Name und Rolle der Person, Firma ist
 * das Schaufenster, Mail und Telefon der Person, sonst die des Schaufensters, Link zur Personenkarte.
 * `standalone`: Karte ohne Schaufenster (Daria, 02.12.2026, V2), dann ohne Firma.
 * @param {{ name: string, slug: string, address?: string | null, email?: string | null, phone?: string | null, links?: string[] | null, website?: string | null, services?: string | null, openingHours?: string | null, cardKey?: string | null, card_key?: string | null, standalone?: boolean, person?: { slug: string, cardKey: string, name: string, role?: string | null, email?: string | null, phone?: string | null, links?: string[] | null } | null }} s
 * @param {{ place?: string, note?: string }} [input]
 * @param {Date} [now]
 */
export function showcaseVcard(s, { place = '', note = '' } = {}, now = new Date()) {
  const o = cleanText(place, 120);
  const n = cleanText(note, 500);
  const services = serviceItems(s.services);
  const noteText = [
    o ? `Kennengelernt am ${contactDate(now)} bei ${o}.` : `Gespeichert am ${contactDate(now)}.`,
    n,
    services.length ? `Kompetenzen & Services: ${services.join(', ')}` : '',
    s.openingHours?.trim() ? `Öffnungszeiten: ${s.openingHours.trim()}` : '',
  ]
    .filter(Boolean)
    .join('\n');
  const p = s.person ?? null;
  const contact = cardContact(s, p);
  const website = contact.links.find((l) => /^https:\/\//i.test(l)) ?? (s.website && /^https:\/\//i.test(s.website) ? s.website : '');
  const name = p ? splitName(p.name) : null;
  const cardUrl = p ? personCardLinks(p)?.link : cardLink(s.slug, s.cardKey ?? s.card_key);
  const lines = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    p && name ? `N:${icsText(name.family)};${icsText(name.given)};;;` : `N:${icsText(s.name)};;;;`,
    `FN:${icsText(p ? p.name : s.name)}`,
    s.standalone ? '' : `ORG:${icsText(s.name)}`,
    p?.role?.trim() ? `TITLE:${icsText(p.role.trim())}` : '',
    // Apple Kontakte zeigt den Eintrag als Firma statt als Person; die Personenkarte ist ein Mensch
    p ? '' : 'X-ABShowAs:COMPANY',
    s.address?.trim() ? `ADR;TYPE=WORK:;;${icsText(s.address.trim().replace(/\s*\n\s*/g, ', '))};;;;` : '',
    contact.email ? `EMAIL;TYPE=WORK:${icsText(contact.email)}` : '',
    contact.phone ? `TEL;TYPE=WORK,VOICE:${icsText(contact.phone)}` : '',
    website ? `URL;TYPE=WORK:${icsText(website)}` : '',
    // Personenkarte nur mit dem Link zur Digitalen Visitenkarte (24 Stunden, Maria, 09.12.2026); ohne ihn kein Link
    ...(cardUrl ? [`item1.URL:${icsText(cardUrl)}`, 'item1.X-ABLabel:KiezCoins'] : []),
    `NOTE:${icsText(noteText)}`,
    'END:VCARD',
  ];
  return lines.filter(Boolean).map(icsFold).join('\r\n') + '\r\n';
}
