import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

// Echte App-Bildschirme mit dem Beispielcafé (scripts/betriebe-bilder.mjs, Maria Arkadieff 26.12.2026): je Bild die
// Stelle zum Antippen in Prozent. Ein Schritt mit `foto` zeigt das Bild statt eines nachgebauten Bildschirms.
const bilderOrdner = join(dirname(fileURLToPath(import.meta.url)), 'betriebe-bilder');
const echteBilder = JSON.parse(readFileSync(join(bilderOrdner, 'bilder.json'), 'utf8'));
export const betriebeBilder = () => Object.keys(echteBilder).map((name) => `${name}.jpg`);
export const betriebeBilderOrdner = bilderOrdner;

// Seite /betriebe: Funktionen für kleine Betriebe mit Einrichtungszeit und je einem klickbaren Ablauf (Daria, 18.11.2026).
// scripts/build-download-site.mjs baut daraus /betriebe und /<sprache>/betriebe. Texte: t('Deutsch', 'English'),
// die übrigen Sprachen in scripts/site/sprachen/<code>.json mit dem deutschen Text als Schlüssel.
//
// Eine neue Funktion ist ein neuer Eintrag in `funktionen` unten. Ohne `schritte` zeigt das Telefon „Ablauf in Vorbereitung“.
// `stand: 'app'` heißt: in der App nutzbar. `stand: 'vorbereitung'`: Die App baut die Funktion gerade.
//
// Ein Schritt ist ein Bildschirm im Telefon: `bild` (HTML), `hinweis` (Satz über dem Telefon) und `ziel`, der Wert von
// data-tap des Elements, auf das man drückt. Der letzte Schritt hat kein Ziel, dort steht „Noch einmal ansehen“.
// Regeln für die Hinweise: Documentation, kiez-coins/design/Texte.md und UX_UI_Regeln.md (pulsierender lila Ring).

/**
 * @param {(de: string, en: string) => string} t Übersetzer der Seite
 * @param {(s: string) => string} esc HTML-Escape
 * @param {Record<string, string>} ic SVG-Icons: zurueck, zahnrad (Textfarbe des Telefons), kalender, pin, haken
 */
/** Themen des Umschalters über der Liste (Daria, 2026-11-29), in dieser Reihenfolge */
export const betriebeThemen = (t) => [
  { id: 'inhalte', titel: t('Inhalte', 'Content') },
  { id: 'termine', titel: t('Termine & Events', 'Events') },
  { id: 'sichtbar', titel: t('Gefunden werden', 'Get found') },
  { id: 'kontakt', titel: t('Kontakt & Kundschaft', 'Contacts & customers') },
  { id: 'buchen', titel: t('Buchen & Bezahlen', 'Booking & payments') },
];

export function betriebeFunktionen(t, esc, ic) {
  const laden = t('Café Kiezliebe', 'Café Kiezliebe');
  // Daten des Beispielcafés, wie es in der App angelegt ist (Maria Arkadieff, 26.12.2026: fiktives Café in 04298 Leipzig)
  const ort = t('Schönefeld, 04298 Leipzig', 'Schönefeld, 04298 Leipzig');
  const termin = t('Mittagstisch: Kürbissuppe', 'Lunch special: pumpkin soup');
  const wann = t('Mi, 06.01. · 11:30–14 Uhr', 'Wed, Jan 6 · 11:30 am–2 pm');
  const zeiten = t('Di–Fr 8–18 Uhr, Sa–So 9–18 Uhr', 'Tue–Fri 8 am–6 pm, Sat–Sun 9 am–6 pm');

  // Kopf eines App-Screens: Zurück-Pfeil, Titel, rechts optional ein Knopf
  const kopf = (titel, rechts = '') =>
    `<div class="b-kopf"><span class="b-icon">${ic.zurueck}</span><b>${esc(titel)}</b>${rechts || '<span class="b-icon"></span>'}</div>`;
  const statusleiste = `<div class="p-status" aria-hidden="true"><span>9:41</span><span class="p-island"></span><span class="p-battery"></span></div>`;
  const screen = (inhalt) => `${statusleiste}<div class="b-screen">${inhalt}</div>`;
  // Echter Bildschirm unter der Statusleiste, darauf die Stelle zum Antippen (`ziel` des Schritts)
  const echt = (name, ziel = '') => {
    const b = echteBilder[name];
    if (!b) throw new Error(`betriebe-bilder: ${name} fehlt in bilder.json, scripts/betriebe-bilder.mjs laufen lassen`);
    const v = createHash('md5').update(readFileSync(join(bilderOrdner, `${name}.jpg`))).digest('hex').slice(0, 8);
    const tap = b.tap && ziel
      ? `<span class="b-tap" data-tap="${ziel}" style="left:${b.tap[0]}%;top:${b.tap[1]}%;width:${b.tap[2]}%;height:${b.tap[3]}%"></span>`
      : '';
    return `${statusleiste}<div class="b-screen b-echt"><img src="/betriebe-bilder/${name}.jpg?v=${v}" alt="" width="390" height="780" loading="lazy">${tap}</div>`;
  };

  // Schaufenster-Kopf wie in der App: Titelbild, Logo, Name, Kiez und Öffnungszeiten
  const fensterKopf = `<div class="b-cover"><span class="b-markise"></span></div>
<div class="b-wer"><span class="b-logo">K</span><div><b>${esc(laden)}</b><small>${esc(ort)}</small></div></div>`;

  // Öffentliche Seite kiezcoins.de/s/<kurzname> im Browser, mit Kalender-Abo (api/s.mjs, PR #431 vom 18.11.2026)
  const browser = (inhalt) => `<div class="b-adresse">kiezcoins.de/s/cafe-kiezliebe</div>${inhalt}`;
  const terminKarte = `<div class="b-karte">
  <span class="b-art">${esc(t('Termin', 'Event'))}</span>
  <b>${esc(termin)}</b>
  <span class="b-datum">${esc(wann)}</span>
</div>`;
  const adresse = 'Kiezliebe-Gasse 7, 04298 Leipzig';

  // Bausteine der Bildschirme
  const feld = (label, wert, tippt = false, ton = '') =>
    `<div class="b-feld${ton ? ` b-feld-${ton}` : ''}"><small>${esc(label)}</small><span${tippt ? ' class="b-tippt"' : ''}>${esc(wert)}</span></div>`;
  // ton: '' Haupt-Knopf, 'zweit' mit Rand, 'hell' Signalfarbe des Schaufensters, 'karte' auf heller Karte, 'google'/'stripe' fremde Seiten
  const knopf = (label, tap = '', ton = '') =>
    `<span class="b-knopf${ton ? ` b-knopf-${ton}` : ''}"${tap ? ` data-tap="${tap}"` : ''}>${esc(label)}</span>`;
  // Angabe auf der öffentlichen Seite: Titel klein, darunter der Inhalt (wie api/s.mjs)
  const fakt = (label, inhalt) => `<div class="b-fakt"><small>${esc(label)}</small><div>${inhalt}</div></div>`;
  // Fremde Seite (Google, Stripe, Bluesky …): hell, oben die Adresse
  const fremd = (domain, inhalt) => `<div class="b-fremd"><div class="b-adresse">${esc(domain)}</div>${inhalt}</div>`;
  // Erster Schritt fast jeder Funktion: die echte Seite „Schaufenster“ (app.kiezcoins.de/schaufenster), gescrollt bis
  // zur Stelle, die man antippt. Bilder aus scripts/betriebe-bilder.mjs (verwalten-<name>).
  const verwalten = (name, hinweis) => ({ hinweis, ziel: name, bild: echt(`verwalten-${name}`, name) });

  // Digitale Visitenkarte im Browser (api/s.mjs, CardActions.tsx)
  const karteKopf = `<div class="b-vkarte"><span class="b-logo">K</span><b>${esc(laden)}</b><small>${esc(ort)}</small>
<span class="b-chips"><i>${esc(t('Frühstück', 'Breakfast'))}</i><i>${esc(t('Kuchen', 'Cake'))}</i><i>${esc(t('Private Feiern', 'Private parties'))}</i></span>
<small>${esc(adresse)}</small></div>`;

  return [
    {
      id: 'seite',
      thema: 'inhalte',
      titel: t('Deine Seite gestalten', 'Design your page'),
      text: t(
        'Logo, Titelbild, Kurztext, Services, Öffnungszeiten, Kontakt und Links pflegst Du an einer Stelle. Die Farbe Deiner Seite im Web wählst Du selbst.',
        'You keep your logo, cover image, short text, services, opening hours, contact details and links in one place. You choose the color of your web page yourself.',
      ),
      // Gemessen an der echten Einrichtung (26.12.2026): Name und Logo 2, Adresse, Öffnungszeiten, E-Mail 2, Rest 1
      zeit: t('5 Minuten', '5 minutes'),
      kosten: t('Kostenlos', 'Free'),
      stand: 'app',
      schritte: [
        verwalten('inhalte', t('Tippe auf dem Mockup-Telefon auf „Inhalte bearbeiten“.', 'On the mockup phone, tap “Edit content”.')),
        {
          hinweis: t(
            'Lade Logo und Titelbild hoch und schreib einen Kurztext. Jede Änderung speichert sich von selbst. Tippe auf den Kurztext.',
            'Upload your logo and cover image and write a short text. Every change saves itself. Tap the short text.',
          ),
          ziel: 'kurztext',
          bild: echt('seite-2', 'kurztext'),
        },
        {
          hinweis: t('Fertig. Deine Seite zeigt alles, in der App und im Web.', 'Done. Your page shows everything, in the app and on the web.'),
          bild: echt('seite-3'),
        },
      ],
    },
    {
      id: 'posten',
      thema: 'inhalte',
      titel: t('Posts', 'Posts'),
      text: t(
        'Fotos und Neuigkeiten aus Deinem Laden erscheinen im Kiez-Feed und auf Deiner Seite.',
        'Photos and news from your shop appear in the neighborhood feed and on your page.',
      ),
      zeit: t('1 Minute je Post', '1 minute per post'),
      kosten: t('Kostenlos', 'Free'),
      stand: 'app',
      // Echte Bildschirme mit dem Beispielcafé (26.12.2026); die Bildschirme sind deutsch, die Hinweise übersetzt
      schritte: [
        {
          hinweis: t('Tippe auf dem Mockup-Telefon auf „Post erstellen“.', 'On the mockup phone, tap “Create post”.'),
          ziel: 'post',
          bild: echt('posten-1', 'post'),
        },
        {
          hinweis: t('Wähle ein Foto, gib ihm einen Titel, schreib ein paar Worte dazu und tippe auf „Posten“.', 'Choose a photo, give it a title, write a few words and tap “Post”.'),
          ziel: 'posten',
          bild: echt('posten-2', 'posten'),
        },
        {
          hinweis: t('Fertig. Dein Post steht in Deinem Schaufenster und im Kiez-Feed.', 'Done. Your post is in your shop window and in the neighborhood feed.'),
          bild: echt('posten-3'),
        },
      ],
    },
    {
      id: 'team',
      thema: 'inhalte',
      titel: t('Team', 'Team'),
      text: t(
        'Dein Schaufenster gehört zu Deiner Gruppe. Du legst fest, wer aus dem Team Posts und Termine erstellt.',
        'Your shop window belongs to your group. You decide who on the team creates posts and events.',
      ),
      zeit: t('2 Minuten', '2 minutes'),
      kosten: t('Kostenlos', 'Free'),
      stand: 'app',
      schritte: [
        verwalten('posten-wer', t('Tippe auf dem Mockup-Telefon auf „Wer darf posten?“.', 'On the mockup phone, tap “Who can post?”.')),
        {
          hinweis: t(
            'Fertig. Hier wählst Du, wer Posts und Termine erstellt: nur Du, Dein Team oder alle in der Gruppe.',
            'Done. Here you choose who creates posts and events: only you, your team or everyone in the group.',
          ),
          bild: echt('team-2'),
        },
      ],
    },
    {
      id: 'termin',
      thema: 'termine',
      titel: t('Termine', 'Events'),
      text: t(
        'Flohmarkt, Lesung oder Mittagstisch: Deine Termine stehen in Deinem Schaufenster, in der App und im Web. Dein Team erstellt mit.',
        'Flea market, reading or lunch special: your events appear in your shop window, in the app and on the web. Your team can create them too.',
      ),
      zeit: t('2 Minuten je Termin', '2 minutes per event'),
      kosten: t('Kostenlos', 'Free'),
      stand: 'app',
      schritte: [
        verwalten('termin', t('Tippe auf dem Mockup-Telefon auf „Termin erstellen“.', 'On the mockup phone, tap “Create event”.')),
        {
          hinweis: t('Wähle ein Foto, trage Titel, Tag und Uhrzeit ein und tippe auf „Termin erstellen“.', 'Choose a photo, enter the title, day and time and tap “Create event”.'),
          ziel: 'anlegen',
          bild: echt('termin-2', 'anlegen'),
        },
        {
          hinweis: t('Fertig. Deine Termine stehen in Deinem Schaufenster und im Kiez.', 'Done. Your events are in your shop window and in the neighborhood.'),
          bild: echt('termin-3'),
        },
      ],
    },
    {
      id: 'kalender',
      thema: 'termine',
      titel: t('Kalender-Abo für Deine Termine', 'Calendar subscription for your events'),
      text: t(
        'Deine Kundschaft abonniert Deine Termine mit einem Tipp. Jeder neue Termin aus Deinem Schaufenster erscheint danach von selbst in ihrem Kalender.',
        'Your customers subscribe to your events with one tap. Every new event from your shop window then appears in their calendar by itself.',
      ),
      zeit: t('Keine, das Abo ist von Anfang an an', 'None, the subscription is on from the start'),
      kosten: t('Kostenlos', 'Free'),
      stand: 'app',
      schritte: [
        verwalten(
          'kalender',
          t(
            'Das „Kalender-Abo“ ist schon an. Tippe auf dem Mockup-Telefon auf „Wie funktioniert das Kalender-Abo?“.',
            'The “Calendar subscription” is already on. On the mockup phone, tap “How does the calendar subscription work?”.',
          ),
        ),
        {
          hinweis: t(
            'Deine Kundschaft öffnet Dein Schaufenster im Browser und tippt auf „Kalender abonnieren“.',
            'Your customers open your shop window in the browser and tap “Subscribe to calendar”.',
          ),
          ziel: 'abo',
          bild: screen(browser(`${fensterKopf}
<h4>${esc(t('Termine', 'Events'))}</h4>
<p class="b-leer">${esc(t('Neue Termine erscheinen automatisch in Deinem Kalender.', 'New events appear in your calendar automatically.'))}</p>
<span class="b-reihe"><span class="b-knopf b-knopf-hell" data-tap="abo">${esc(t('Kalender abonnieren', 'Subscribe to calendar'))}</span><span class="b-link">${esc(t('Link kopieren', 'Copy link'))}</span></span>
${terminKarte}`)),
        },
        {
          hinweis: t(
            'Fertig. Dein Termin steht im Kalender Deiner Kundin. Neue Termine kommen von selbst dazu.',
            'Done. Your event is in your customer’s calendar. New events are added by themselves.',
          ),
          // 11:30–14:00: zweieinhalb Stunden ab der dritten Zeile (Zeilen je 52 px, betriebe.css)
          bild: screen(`<div class="b-kal">
  <div class="b-kal-kopf"><span class="b-icon">${ic.kalender}</span><b>${esc(t('Mittwoch, 6. Januar', 'Wednesday, January 6'))}</b></div>
  ${['09', '10', '11', '12', '13', '14', '15', '16'].map((h) => `<div class="b-kal-stunde"><small>${h}:00</small></div>`).join('')}
  <div class="b-kal-termin" style="top:calc(10px + 41px + 2.5 * 52px + 4px);height:calc(2.5 * 52px - 8px)"><b>${esc(termin)}</b><small>${esc(laden)} · 11:30–14:00</small></div>
</div>`),
        },
      ],
    },
    {
      id: 'karte',
      thema: 'sichtbar',
      titel: t('Karte und Anfahrt', 'Map and directions'),
      text: t(
        'Findet die Kartensuche Deine Adresse, zeigt Dein Schaufenster eine Karte von OpenStreetMap. Ein Tipp auf „Anfahrt“ öffnet den Routenplaner.',
        'If the map search finds your address, your shop window shows a map from OpenStreetMap. A tap on “Directions” opens the route planner.',
      ),
      zeit: t('1 Minute', '1 minute'),
      kosten: t('Kostenlos', 'Free'),
      stand: 'app',
      schritte: [
        verwalten('inhalte', t('Tippe auf dem Mockup-Telefon auf „Inhalte bearbeiten“.', 'On the mockup phone, tap “Edit content”.')),
        {
          hinweis: t('Trage Deine Adresse ein und tippe auf „Speichern“.', 'Enter your address and tap “Save”.'),
          ziel: 'speichern',
          bild: screen(`${kopf(t('Inhalte bearbeiten', 'Edit content'))}
${feld(t('Name', 'Name'), laden)}
${feld(t('Adresse', 'Address'), adresse, true)}
${feld(t('Öffnungszeiten', 'Opening hours'), zeiten)}
${knopf(t('Speichern', 'Save'), 'speichern')}`),
        },
        {
          hinweis: t(
            'Deine Kundschaft sieht die Adresse auf Deiner Seite. Ein Tipp auf „Karte anzeigen“ lädt die Karte.',
            'Your customers see the address on your page. A tap on “Show map” loads the map.',
          ),
          ziel: 'karte',
          bild: screen(browser(`${fensterKopf}
${fakt(t('Adresse', 'Address'), `${esc(adresse)}<span class="b-reihe"><span class="b-link">${esc(t('In Karten öffnen', 'Open in maps'))}</span><span class="b-link">${esc(t('Anfahrt', 'Directions'))}</span></span>
<span class="b-kasten" data-tap="karte">${esc(t('Karte anzeigen', 'Show map'))}</span>`)}`)),
        },
        {
          hinweis: t(
            'Fertig. Die Karte zeigt Deinen Laden. „Anfahrt“ öffnet den Routenplaner von OpenStreetMap.',
            'Done. The map shows your shop. “Directions” opens the OpenStreetMap route planner.',
          ),
          bild: screen(browser(`${fakt(t('Adresse', 'Address'), esc(adresse))}
<div class="b-osm" aria-hidden="true"><i class="b-strasse b-s1"></i><i class="b-strasse b-s2"></i><i class="b-strasse b-s3"></i><i class="b-park"></i><span class="b-pin">${ic.pin}</span></div>
<small class="b-quelle">${esc(t('Karte © OpenStreetMap-Mitwirkende', 'Map © OpenStreetMap contributors'))}</small>
<span class="b-reihe"><span class="b-knopf b-knopf-hell">${esc(t('Anfahrt', 'Directions'))}</span><span class="b-link">${esc(t('Ort teilen', 'Share place'))}</span></span>`)),
        },
      ],
    },
    {
      id: 'google',
      thema: 'sichtbar',
      titel: t('Google-Unternehmensprofil', 'Google Business Profile'),
      text: t(
        'Google liest Deine Seite im Web: Name, Adresse, Karte, Öffnungszeiten und Termine. Mit einem kostenlosen Unternehmensprofil erscheinst Du auch in Google Maps.',
        'Google reads your page on the web: name, address, map, opening hours and events. With a free business profile you also appear in Google Maps.',
      ),
      zeit: t('15 Minuten, dazu einige Tage Prüfung durch Google', '15 minutes, plus a few days of review by Google'),
      kosten: t('Kostenlos', 'Free'),
      stand: 'app',
      schritte: [
        verwalten(
          'google',
          t(
            '„Bei Google und anderen Suchmaschinen finden lassen“ ist schon an. Tippe auf dem Mockup-Telefon auf „Bei Google Maps eintragen“.',
            '“Be found on Google and other search engines” is already on. On the mockup phone, tap “Add to Google Maps”.',
          ),
        ),
        {
          hinweis: t('Google fragt nach Namen und Art Deines Betriebs. Trage beides ein und tippe auf „Weiter“.', 'Google asks for the name and type of your business. Enter both and tap “Next”.'),
          ziel: 'weiter',
          bild: screen(fremd('business.google.com', `<b class="b-fremd-titel">${esc(t('Unternehmen hinzufügen', 'Add your business'))}</b>
${feld(t('Name des Unternehmens', 'Business name'), laden, true, 'hell')}
${feld(t('Kategorie', 'Category'), t('Café', 'Café'), false, 'hell')}
${knopf(t('Weiter', 'Next'), 'weiter', 'google')}`)),
        },
        {
          hinweis: t('Trage den Link zu Deiner Seite als Website ein und tippe auf „Weiter“.', 'Enter the link to your page as the website and tap “Next”.'),
          ziel: 'website',
          bild: screen(fremd('business.google.com', `<b class="b-fremd-titel">${esc(t('Kontaktdaten', 'Contact details'))}</b>
${feld(t('Adresse', 'Address'), adresse, false, 'hell')}
${feld(t('Website', 'Website'), 'kiezcoins.de/s/cafe-kiezliebe', true, 'hell')}
${knopf(t('Weiter', 'Next'), 'website', 'google')}`)),
        },
        {
          hinweis: t(
            'Fertig. Google prüft den Eintrag, das dauert einige Tage. Danach findet Dich Deine Kundschaft in Google Maps.',
            'Done. Google reviews the listing, which takes a few days. After that your customers find you in Google Maps.',
          ),
          bild: screen(fremd('google.com/maps', `<div class="b-osm b-osm-klein" aria-hidden="true"><i class="b-strasse b-s1"></i><i class="b-strasse b-s2"></i><i class="b-park"></i><span class="b-pin">${ic.pin}</span></div>
<b class="b-fremd-titel">${esc(laden)}</b>
<small>${esc(t('Café · Kiezliebe-Gasse 7', 'Café · Kiezliebe-Gasse 7'))}</small>
<small class="b-gruen">${esc(t('Geöffnet · Schließt um 18 Uhr', 'Open · Closes 6 pm'))}</small>
<span class="b-reihe"><span class="b-pille">${esc(t('Route', 'Directions'))}</span><span class="b-pille">${esc(t('Website', 'Website'))}</span></span>`)),
        },
      ],
    },
    {
      id: 'suche',
      thema: 'sichtbar',
      titel: t('Suchmaschinen', 'Search engines'),
      text: t(
        'Seitentitel und Beschreibung legst Du selbst fest. So steht Dein Laden in den Suchergebnissen, wie Du es willst.',
        'You set the page title and description yourself. That way your shop appears in search results the way you want.',
      ),
      zeit: t('5 Minuten', '5 minutes'),
      kosten: t('Kostenlos', 'Free'),
      stand: 'app',
      schritte: [
        verwalten('suche', t('Tippe auf dem Mockup-Telefon auf „Adresse und Suchmaschinen“.', 'On the mockup phone, tap “Address and search engines”.')),
        {
          hinweis: t('Trage Seitentitel und Beschreibung ein und tippe auf „Speichern“.', 'Enter the page title and description and tap “Save”.'),
          ziel: 'speichern',
          bild: echt('suche-2', 'speichern'),
        },
        {
          hinweis: t('Fertig. Suchmaschinen zeigen Deinen Titel und Deine Beschreibung.', 'Done. Search engines show your title and description.'),
          bild: screen(fremd('google.com', `<div class="b-treffer"><small>kiezcoins.de › s › cafe-kiezliebe</small>
<b>${esc(t('Café Kiezliebe – Frühstück in Schönefeld, Leipzig', 'Café Kiezliebe – breakfast in Schönefeld, Leipzig'))}</b>
<span>${esc(t('Kaffee aus der Rösterei um die Ecke, Kuchen aus dem eigenen Ofen und ein langer Tisch für alle.', 'Coffee from the roastery around the corner, cake from our own oven and a long table for everyone.'))}</span></div>`)),
        },
      ],
    },
    {
      id: 'weiterposten',
      thema: 'sichtbar',
      titel: t('Weiterposten', 'Cross-posting'),
      text: t(
        'Posts und Termine aus Deinem Schaufenster erscheinen auch auf Bluesky, Mastodon, Instagram, Facebook, LinkedIn und Telegram. Instagram und Facebook prüfen die Verbindung vorher.',
        'Posts and events from your shop window also appear on Bluesky, Mastodon, Instagram, Facebook, LinkedIn and Telegram. Instagram and Facebook review the connection first.',
      ),
      zeit: t('5 Minuten je Plattform', '5 minutes per platform'),
      kosten: t('Kostenlos', 'Free'),
      stand: 'app',
      schritte: [
        {
          hinweis: t('Öffne „Dein Konto › Funktionen“ und schalte Bluesky ein.', 'Open “Your account › Features” and switch on Bluesky.'),
          ziel: 'bluesky',
          bild: screen(`${kopf(t('Funktionen', 'Features'))}
<h4>${esc(t('Weiterposten', 'Cross-posting'))}</h4>
${['Bluesky', 'Mastodon', 'Instagram', 'Facebook', 'LinkedIn', 'Telegram'].map((p) => `<span class="b-schalter-zeile">${p}<i class="b-schalter"${p === 'Bluesky' ? ' data-tap="bluesky"' : ''}></i></span>`).join('')}`),
        },
        {
          hinweis: t('Trage Deinen Handle und ein App-Passwort von Bluesky ein. Danach tippe auf „Verbinden“.', 'Enter your Bluesky handle and an app password. Then tap “Connect”.'),
          ziel: 'verbinden',
          bild: screen(`${kopf(t('Funktionen', 'Features'))}
<h4>Bluesky</h4>
${feld(t('Handle', 'Handle'), '@cafe-kiezliebe.bsky.social', true)}
${feld(t('App-Passwort', 'App password'), '•••• •••• •••• ••••')}
${knopf(t('Verbinden', 'Connect'), 'verbinden')}`),
        },
        {
          hinweis: t('Erstelle einen Termin wie gewohnt. „Weiterposten“ ist schon an. Tippe auf „Termin erstellen“.', 'Create an event as usual. “Cross-posting” is already on. Tap “Create event”.'),
          ziel: 'anlegen',
          bild: screen(`${kopf(t('Termin erstellen', 'Create event'))}
${feld(t('Titel', 'Title'), termin)}
<div class="b-zeile">${feld(t('Beginn', 'Start'), '11:30')}${feld(t('Ende', 'End'), '14:00')}</div>
<span class="b-schalter-zeile">${esc(t('Weiterposten', 'Cross-posting'))}<small>Bluesky</small><i class="b-schalter an"></i></span>
${knopf(t('Termin erstellen', 'Create event'), 'anlegen')}`),
        },
        {
          hinweis: t('Fertig. Dein Termin steht auch auf Bluesky, mit Link zu Deinem Schaufenster.', 'Done. Your event is also on Bluesky, with a link to your shop window.'),
          bild: screen(fremd('bsky.app', `<div class="b-post"><span class="b-logo b-logo-klein">K</span><div><b>${esc(laden)}</b><small>@cafe-kiezliebe.bsky.social</small></div></div>
<p class="b-post-text">${esc(termin)} · ${esc(wann)}</p>
<div class="b-karte b-karte-rand"><span class="b-art">kiezcoins.de</span><b>${esc(termin)}</b><span class="b-datum">${esc(wann)}</span></div>`)),
        },
      ],
    },
    {
      id: 'visitenkarte',
      thema: 'kontakt',
      titel: t('Digitale Visitenkarte', 'Digital business card'),
      text: t(
        'Logo, Services, Adresse und Kontakt auf einer Karte, als Link oder QR-Code. Wer sie öffnet, speichert Deinen Kontakt mit einem Tipp oder sendet Dir eine Nachricht.',
        'Logo, services, address and contact on one card, as a link or QR code. Whoever opens it saves your contact with one tap or sends you a message.',
      ),
      zeit: t('Keine, die Karte entsteht aus Deiner Seite', 'None, the card is made from your page'),
      kosten: t('Kostenlos', 'Free'),
      stand: 'app',
      schritte: [
        verwalten('visitenkarte', t('Schalte auf dem Mockup-Telefon die „Digitale Visitenkarte“ ein.', 'On the mockup phone, switch on the “Digital business card”.')),
        {
          hinweis: t('Tippe auf „QR-Code zeigen“ und lass ihn scannen. Oder teile den Link.', 'Tap “Show QR code” and let it be scanned. Or share the link.'),
          ziel: 'qr',
          bild: screen(`${kopf(t('Digitale Visitenkarte', 'Digital business card'))}
${karteKopf}
${knopf(t('Digitale Visitenkarte teilen', 'Share digital business card'), '', '')}
${knopf(t('QR-Code zeigen', 'Show QR code'), 'qr', 'zweit')}`),
        },
        {
          hinweis: t('Lena öffnet die Karte im Browser und tippt auf „Nachricht oder Frage senden“.', 'Lena opens the card in the browser and taps “Send a message or question”.'),
          ziel: 'nachricht',
          bild: screen(browser(`${karteKopf}
${knopf(t('Nachricht oder Frage senden', 'Send a message or question'), 'nachricht', 'zweit')}
${knopf(t('In Kontakte speichern', 'Save to contacts'), '', 'zweit')}`)),
        },
        {
          hinweis: t('Lena trägt Name, Mail-Adresse und ihre Frage ein und tippt auf „Nachricht senden“.', 'Lena enters her name, email address and question and taps “Send message”.'),
          ziel: 'senden',
          bild: screen(browser(`${feld(t('Name', 'Name'), 'Lena', false)}
${feld(t('Mail-Adresse', 'Email address'), 'lena@example.org')}
${feld(t('Nachricht oder Frage', 'Message or question'), t('Macht Ihr auch Catering für 20 Leute?', 'Do you also cater for 20 people?'), true)}
${knopf(t('Nachricht senden', 'Send message'), 'senden')}`)),
        },
        {
          hinweis: t('Fertig. Die Nachricht kommt per Mail bei Dir an. „Antworten“ geht direkt an Lena.', 'Done. The message reaches you by email. “Reply” goes straight to Lena.'),
          bild: screen(fremd(t('Posteingang', 'Inbox'), `<div class="b-mail"><small>Lena · ${esc(t('über Deine Digitale Visitenkarte', 'via your digital business card'))}</small><b>${esc(t('Macht Ihr auch Catering für 20 Leute?', 'Do you also cater for 20 people?'))}</b></div>
<div class="b-mail b-mail-alt"><small>${esc(t('Bäckerei Krume', 'Krume Bakery'))}</small><b>${esc(t('Frische Brötchen ab 7 Uhr', 'Fresh rolls from 7 am'))}</b></div>`)),
        },
      ],
    },
    {
      id: 'druck',
      thema: 'kontakt',
      titel: t('Druckbare Visitenkarte', 'Printable business card'),
      text: t(
        'Eine Karte aus Papier im Format 85 × 55 mm. Der QR-Code auf der Rückseite öffnet Deine Digitale Visitenkarte.',
        'A paper card in 85 × 55 mm format. The QR code on the back opens your digital business card.',
      ),
      zeit: t('5 Minuten, dazu der Druck', '5 minutes, plus printing'),
      kosten: t('Kostenlos, Druck bei Dir', 'Free, you print it'),
      stand: 'app',
      schritte: [
        verwalten('druck', t('Tippe auf dem Mockup-Telefon auf „Druckbare Visitenkarte (PDF)“.', 'On the mockup phone, tap “Printable business card (PDF)”.')),
        {
          hinweis: t('Wähle die Services für vorn und die Links für hinten. Dann tippe auf „Drucken oder als PDF“.', 'Choose the services for the front and the links for the back. Then tap “Print or save as PDF”.'),
          ziel: 'drucken',
          bild: echt('druck-2', 'drucken'),
        },
        {
          hinweis: t('Fertig. Vorn stehen Name und Services, hinten der QR-Code zur Digitalen Visitenkarte.', 'Done. The front shows the name and services, the back the QR code to the digital business card.'),
          bild: echt('druck-1'),
        },
      ],
    },
    {
      id: 'freunde',
      thema: 'kontakt',
      titel: t('Freundschaftsanfragen', 'Friend requests'),
      text: t(
        'Wer Deine Seite oder Digitale Visitenkarte öffnet, sendet Dir mit einem Tipp eine Freundschaftsanfrage. Du entscheidest, ob Du sie annimmst.',
        'Whoever opens your page or digital business card sends you a friend request with one tap. You decide whether to accept it.',
      ),
      zeit: t('1 Minute', '1 minute'),
      kosten: t('Kostenlos', 'Free'),
      stand: 'app',
      schritte: [
        verwalten(
          'freunde',
          t(
            'Die „Freundschaftsanfragen über das Schaufenster“ sind schon an. Tippe auf dem Mockup-Telefon auf „Was passiert bei einer Freundschaftsanfrage?“.',
            '“Friend requests via the shop window” are already on. On the mockup phone, tap “What happens with a friend request?”.',
          ),
        ),
        {
          hinweis: t('Deine Kundin öffnet Deine Digitale Visitenkarte und tippt auf „Mit Café Kiezliebe anfreunden“.', 'Your customer opens your digital business card and taps “Befriend Café Kiezliebe”.'),
          ziel: 'anfreunden',
          bild: screen(`${kopf(t('Digitale Visitenkarte', 'Digital business card'))}
${karteKopf}
${knopf(t('Mit {name} anfreunden', 'Befriend {name}').replace('{name}', laden), 'anfreunden', 'zweit')}`),
        },
        {
          hinweis: t('Fertig. Die Anfrage kommt in der App bei Dir an. Nimmst Du sie an, seid Ihr in KiezCoins befreundet.', 'Done. The request reaches you in the app. If you accept it, you are friends in KiezCoins.'),
          bild: screen(`${kopf(t('Anfragen', 'Requests'))}
<div class="b-post"><span class="b-logo b-logo-klein b-logo-person">L</span><div><b>Lena</b><small>${esc(t('möchte sich mit Dir anfreunden', 'wants to be friends with you'))}</small></div></div>
${knopf(t('Annehmen', 'Accept'), '', 'zweit')}`),
        },
      ],
    },
    {
      id: 'statistik',
      thema: 'kontakt',
      titel: t('Statistik', 'Statistics'),
      text: t(
        'Aufrufe Deiner Seite, neue Follower:innen und Anfragen über die Digitale Visitenkarte, für die letzten 30 Tage und gleich für das ganze Team.',
        'Views of your page, new followers and requests via the digital business card, for the last 30 days and the same for the whole team.',
      ),
      zeit: t('Keine', 'None'),
      kosten: t('Kostenlos', 'Free'),
      stand: 'app',
      schritte: [
        verwalten('statistik', t('Tippe auf dem Mockup-Telefon auf „Statistik“, um sie aufzuklappen.', 'On the mockup phone, tap “Statistics” to expand it.')),
        {
          hinweis: t('Fertig. Posts zählen gesamt, alle anderen Zahlen die letzten 30 Tage.', 'Done. Posts count in total, all other numbers for the last 30 days.'),
          bild: echt('statistik-2'),
        },
      ],
    },
    {
      id: 'newsletter',
      thema: 'termine',
      titel: t('Newsletter', 'Newsletter'),
      text: t(
        'Deine Kundschaft trägt sich auf Deiner Seite ein. Das System versendet Deine neuen Termine per E-Mail, über Brevo.',
        'Your customers sign up on your page. The system sends your new events by email, via Brevo.',
      ),
      zeit: t('20 Minuten', '20 minutes'),
      kosten: t('Kostenlos bis 300 E-Mails am Tag', 'Free up to 300 emails a day'),
      stand: 'vorbereitung',
      schritte: [
        {
          hinweis: t('Öffne „Dein Schaufenster“. Im Abschnitt „Newsletter“ tippe auf „Brevo verbinden“.', 'Open “Your shop window”. In the “Newsletter” section, tap “Connect Brevo”.'),
          ziel: 'brevo',
          bild: screen(`${kopf(t('Schaufenster', 'Shop window'))}
<h4>${esc(t('Newsletter', 'Newsletter'))}</h4>
<p class="b-leer">${esc(t('Neue Termine gehen per E-Mail an alle, die sich eingetragen haben.', 'New events go by email to everyone who signed up.'))}</p>
${knopf(t('Brevo verbinden', 'Connect Brevo'), 'brevo', 'zweit')}`),
        },
        {
          hinweis: t('Kopiere den API-Schlüssel aus Deinem Brevo-Konto, füge ihn ein und tippe auf „Verbinden“.', 'Copy the API key from your Brevo account, paste it and tap “Connect”.'),
          ziel: 'verbinden',
          bild: screen(`${kopf(t('Newsletter', 'Newsletter'))}
${feld(t('API-Schlüssel von Brevo', 'Brevo API key'), 'xkeysib-••••••••••••', true)}
${feld(t('Absender', 'Sender'), laden)}
${knopf(t('Verbinden', 'Connect'), 'verbinden')}`),
        },
        {
          hinweis: t('Deine Kundschaft trägt auf Deiner Seite ihre E-Mail ein und tippt auf „Eintragen“.', 'Your customers enter their email on your page and tap “Sign up”.'),
          ziel: 'eintragen',
          bild: screen(browser(`${fensterKopf}
${fakt(t('Newsletter', 'Newsletter'), `${esc(t('Neue Termine per E-Mail', 'New events by email'))}
${feld(t('E-Mail', 'Email'), 'lena@example.org', true, 'hell')}
${knopf(t('Eintragen', 'Sign up'), 'eintragen', 'hell')}`)}`)),
        },
        {
          hinweis: t('Fertig. Bei jedem neuen Termin bekommt Deine Kundschaft eine E-Mail.', 'Done. With every new event your customers get an email.'),
          bild: screen(fremd(t('Posteingang', 'Inbox'), `<div class="b-mail"><small>${esc(laden)}</small><b>${esc(t('Neuer Termin: {t}', 'New event: {t}').replace('{t}', termin))}</b><small>${esc(wann)}</small></div>
<div class="b-mail b-mail-alt"><small>${esc(t('Bäckerei Krume', 'Krume Bakery'))}</small><b>${esc(t('Frische Brötchen ab 7 Uhr', 'Fresh rolls from 7 am'))}</b></div>`)),
        },
      ],
    },
    {
      id: 'buchung',
      thema: 'buchen',
      titel: t('Online-Buchung', 'Online booking'),
      text: t(
        'Deine Kundschaft bucht Termine direkt von Deiner Seite, über Cal.com.',
        'Your customers book appointments right from your page, via Cal.com.',
      ),
      zeit: t('30 Minuten', '30 minutes'),
      kosten: t('Kostenlos im Gratis-Tarif von Cal.com', 'Free on Cal.com’s free plan'),
      stand: 'app',
      schritte: [
        verwalten('buchung', t('Schalte auf dem Mockup-Telefon die „Online-Buchung“ ein.', 'On the mockup phone, switch on “Online booking”.')),
        {
          hinweis: t(
            'Der Kater erklärt Dir die zwei Schritte. Trage den Link zu Deiner Buchungsseite ein und tippe auf „Buchungslink speichern“.',
            'The cat explains the two steps. Enter the link to your booking page and tap “Save booking link”.',
          ),
          ziel: 'speichern',
          bild: echt('buchung-2', 'speichern'),
        },
        {
          hinweis: t('Deine Kundschaft tippt auf Deiner Seite auf „Termin buchen“.', 'Your customers tap “Book an appointment” on your page.'),
          ziel: 'buchen',
          bild: screen(browser(`${fensterKopf}
${knopf(t('Termin buchen', 'Book an appointment'), 'buchen', 'hell')}
${fakt(t('Adresse', 'Address'), esc(adresse))}`)),
        },
        {
          hinweis: t('Sie wählt eine freie Uhrzeit.', 'They choose a free time.'),
          ziel: 'zeit',
          bild: screen(fremd('cal.com', `<b class="b-fremd-titel">${esc(t('Tisch für den Brunch', 'Brunch table'))}</b>
<small>${esc(t('Samstag, 9. Januar', 'Saturday, January 9'))}</small>
<div class="b-slots">${['10:00', '10:30', '11:00', '11:30', '12:00', '12:30'].map((z) => `<span${z === '11:00' ? ' data-tap="zeit"' : ''}>${z}</span>`).join('')}</div>`)),
        },
        {
          hinweis: t('Fertig. Die Buchung steht in Deinem Kalender bei Cal.com, Deine Kundin bekommt eine Bestätigung.', 'Done. The booking is in your Cal.com calendar, and your customer gets a confirmation.'),
          bild: screen(fremd('cal.com', `<div class="b-fertig"><span class="b-haken">${ic.haken}</span><b>${esc(t('Gebucht', 'Booked'))}</b>
<small>${esc(t('Tisch für den Brunch', 'Brunch table'))} · ${esc(t('Sa, 09.01. · 11:00', 'Sat, Jan 9 · 11:00 am'))}</small><small>${esc(laden)}</small></div>`)),
        },
      ],
    },
    {
      id: 'bezahlen',
      thema: 'buchen',
      titel: t('Bezahlen', 'Payments'),
      text: t(
        'Deine Kundschaft bezahlt über einen Zahlungslink auf Deiner Seite, zum Beispiel von Stripe, SumUp oder PayPal. Das Geld geht direkt an Dich.',
        'Your customers pay via a payment link on your page, for example from Stripe, SumUp or PayPal. The money goes straight to you.',
      ),
      zeit: t('15 Minuten, dazu die Kontoprüfung des Anbieters', '15 minutes, plus the provider’s account review'),
      kosten: t('Gebühren je Zahlung beim Anbieter', 'Fees per payment with the provider'),
      stand: 'app',
      schritte: [
        verwalten('bezahlen', t('Schalte auf dem Mockup-Telefon „Bezahlen“ ein.', 'On the mockup phone, switch on “Payments”.')),
        {
          hinweis: t(
            'Lege bei Stripe, SumUp oder PayPal einen Zahlungslink an. Trage ihn mit Titel und Betrag ein und tippe auf „Zahlungslinks speichern“.',
            'Create a payment link with Stripe, SumUp or PayPal. Enter it with a title and amount, then tap “Save payment links”.',
          ),
          ziel: 'speichern',
          bild: echt('bezahlen-2', 'speichern'),
        },
        {
          hinweis: t('Deine Kundschaft tippt auf Deiner Seite auf „Bezahlen“.', 'Your customers tap “Pay” on your page.'),
          ziel: 'bezahlen',
          bild: screen(browser(`${fensterKopf}
<div class="b-karte"><span class="b-art">${esc(t('Bezahlen', 'Payments'))}</span><b>${esc(t('Gutschein: Frühstück für zwei', 'Voucher: breakfast for two'))}</b><span class="b-datum">24 €</span>
${knopf(t('Bezahlen', 'Pay'), 'bezahlen', 'karte')}</div>`)),
        },
        {
          hinweis: t('Fertig. Das Geld geht direkt an Dich. Wer bezahlt hat, siehst Du in Deinem Konto beim Anbieter.', 'Done. The money goes straight to you. You can see who paid in your account with the provider.'),
          bild: screen(fremd('checkout.stripe.com', `<div class="b-fertig"><span class="b-haken">${ic.haken}</span><b>${esc(t('Bezahlt', 'Paid'))}</b>
<small>${esc(t('Gutschein: Frühstück für zwei', 'Voucher: breakfast for two'))} · 24 €</small><small>${esc(laden)}</small></div>`)),
        },
      ],
    },
  ];
}
