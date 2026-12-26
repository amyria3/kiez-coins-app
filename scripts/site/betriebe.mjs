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
  const ort = t('Neukölln · Mo–Sa 8–18 Uhr', 'Neukölln · Mon–Sat 8 am–6 pm');
  const termin = t('Flohmarkt im Hof', 'Flea market in the courtyard');
  const wann = t('Sa, 22.11. · 14–18 Uhr', 'Sat, Nov 22 · 2–6 pm');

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
  const adresse = 'Weserstraße 12, 12047 Berlin';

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
  // Zahnrad im Schaufenster, danach ein Eintrag im Menü. `ziel` ist der Eintrag zum Antippen: 'post', 'erstellen',
  // 'bearbeiten' („Inhalte bearbeiten“), 'einstellungen', 'visitenkarte' oder 'druck'. Menü wie in der App
  // (schaufenster/[id]/index.tsx, seit 2026-11-23 Inhalte und Einstellungen getrennt).
  const menue = [
    ['post', t('Post erstellen', 'Create post'), t('Wähle „Post erstellen“.', 'Choose “Create post”.')],
    ['erstellen', t('Termin erstellen', 'Create event'), t('Wähle „Termin erstellen“.', 'Choose “Create event”.')],
    ['bearbeiten', t('Inhalte bearbeiten', 'Edit content'), t('Wähle „Inhalte bearbeiten“.', 'Choose “Edit content”.')],
    ['einstellungen', t('Einstellungen', 'Settings'), t('Wähle „Einstellungen“.', 'Choose “Settings”.')],
    ['visitenkarte', t('Digitale Visitenkarte teilen', 'Share digital business card'), t('Wähle „Digitale Visitenkarte teilen“.', 'Choose “Share digital business card”.')],
    ['druck', t('Druckbare Visitenkarte (PDF)', 'Printable business card (PDF)'), t('Wähle „Druckbare Visitenkarte (PDF)“.', 'Choose “Printable business card (PDF)”.')],
  ];
  const zahnradMenue = (ziel) => [
    {
      hinweis: t('Öffne Dein Schaufenster und tippe oben rechts auf das Zahnrad.', 'Open your shop window and tap the gear at the top right.'),
      ziel: 'zahnrad',
      bild: screen(`${kopf(t('Schaufenster', 'Shop window'), `<span class="b-icon" data-tap="zahnrad">${ic.zahnrad}</span>`)}
${fensterKopf}
<h4>${esc(t('Termine', 'Events'))}</h4>
<p class="b-leer">${esc(t('Noch keine Termine', 'No events yet'))}</p>`),
    },
    {
      hinweis: menue.find((m) => m[0] === ziel)[2],
      ziel,
      bild: screen(`${kopf(t('Schaufenster', 'Shop window'), `<span class="b-icon">${ic.zahnrad}</span>`)}
${fensterKopf}
<h4>${esc(t('Termine', 'Events'))}</h4>
<p class="b-leer">${esc(t('Noch keine Termine', 'No events yet'))}</p>
<div class="b-menue">
${menue.map(([id, label]) => `  <span${id === ziel ? ` data-tap="${id}"` : ''}>${esc(label)}</span>`).join('\n')}
</div>`),
    },
  ];

  // Schalterzeile; `tap` macht die Zeile zum Ziel
  const schalter = (label, an, tap = '') =>
    `<span class="b-schalter-zeile"${tap ? ` data-tap="${tap}"` : ''}>${esc(label)}<i class="b-schalter${an ? ' an' : ''}"></i></span>`;
  // „Funktionen“ auf der Seite „Schaufenster“ (ShowcaseFunctions.tsx): alle Schalter in der Reihenfolge der App.
  // `tap` ist der Schalter zum Antippen.
  const funktionen = (tap) =>
    screen(`${kopf(t('Schaufenster', 'Shop window'))}
<h4>${esc(t('Funktionen', 'Features'))}</h4>
${schalter(t('Für alle sichtbar, auch im Web', 'Visible to everyone, also on the web'), true)}
${schalter(t('Bei Google finden lassen', 'Be found on Google'), true)}
${schalter(t('Kalender-Abo', 'Calendar subscription'), true, tap === 'kalender-an' ? 'kalender-an' : '')}
${schalter(t('Online-Buchung', 'Online booking'), false, tap === 'buchung' ? 'buchung' : '')}
${schalter(t('Bezahlen', 'Payments'), false, tap === 'bezahlen-an' ? 'bezahlen-an' : '')}
${schalter(t('Freundschaftsanfragen über das Schaufenster', 'Friend requests via the shop window'), false, tap === 'freunde-an' ? 'freunde-an' : '')}`);

  // Zeile mit Pfeil nach rechts, wie die Einträge unter „Einstellungen“ (ShowcaseSettingsRows.tsx)
  const zeile = (label, tap = '') => `<span class="b-zeile-link"${tap ? ` data-tap="${tap}"` : ''}>${esc(label)}<span class="b-icon-klein">${ic.weiter}</span></span>`;
  // Seite „Schaufenster“ nach „Einstellungen“: Statistik eingeklappt, unten die Einstellungen
  const verwaltung = (tap) =>
    screen(`${kopf(t('Schaufenster', 'Shop window'))}
<h4>${esc(t('Statistik', 'Statistics'))}</h4>
${zeile(t('12 Aufrufe · 3 neue Follower:innen · 2 Anfragen der Digitalen Visitenkarte', '12 views · 3 new followers · 2 digital business card requests'), tap === 'statistik' ? 'statistik' : '')}
<h4>${esc(t('Einstellungen', 'Settings'))}</h4>
<div class="b-zeilen">
${zeile(t('Wer darf posten?', 'Who can post?'), tap === 'posten-wer' ? 'posten-wer' : '')}
${zeile(t('Aussehen', 'Appearance'))}
${zeile(t('Adresse und Suchmaschinen', 'Address and search engines'), tap === 'suche' ? 'suche' : '')}
</div>`);
  // Digitale Visitenkarte im Browser (api/s.mjs, CardActions.tsx)
  const karteKopf = `<div class="b-vkarte"><span class="b-logo">K</span><b>${esc(laden)}</b><small>${esc(ort)}</small>
<span class="b-chips"><i>${esc(t('Frühstück', 'Breakfast'))}</i><i>${esc(t('Kuchen', 'Cake'))}</i><i>${esc(t('Catering', 'Catering'))}</i></span>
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
        ...zahnradMenue('bearbeiten'),
        {
          hinweis: t('Lade Logo und Titelbild hoch, schreib einen Kurztext und wähle Deine Services. Danach tippe auf „Speichern“.', 'Upload your logo and cover image, write a short text and choose your services. Then tap “Save”.'),
          ziel: 'speichern',
          bild: screen(`${kopf(t('Inhalte bearbeiten', 'Edit content'))}
<div class="b-zeile"><div class="b-feld b-bildfeld"><small>${esc(t('Logo', 'Logo'))}</small><span class="b-logo b-logo-klein">K</span></div><div class="b-feld b-bildfeld"><small>${esc(t('Titelbild', 'Cover image'))}</small><span class="b-cover b-cover-klein"></span></div></div>
${feld(t('Kurztext', 'Short text'), t('Frühstück, Kuchen und Kaffee aus dem Kiez', 'Breakfast, cake and coffee from the neighborhood'), true)}
<div class="b-feld"><small>${esc(t('Services', 'Services'))}</small><span class="b-chips"><i class="an">${esc(t('Frühstück', 'Breakfast'))}</i><i class="an">${esc(t('Kuchen', 'Cake'))}</i><i>${esc(t('Catering', 'Catering'))}</i></span></div>
${feld(t('Öffnungszeiten', 'Opening hours'), t('Mo–Sa 8–18 Uhr', 'Mon–Sat 8 am–6 pm'))}
${knopf(t('Speichern', 'Save'), 'speichern')}`),
        },
        {
          hinweis: t('Fertig. Deine Seite zeigt alles, in der App und im Web.', 'Done. Your page shows everything, in the app and on the web.'),
          bild: screen(browser(`${fensterKopf}
<p class="b-text">${esc(t('Frühstück, Kuchen und Kaffee aus dem Kiez', 'Breakfast, cake and coffee from the neighborhood'))}</p>
<span class="b-chips"><i>${esc(t('Frühstück', 'Breakfast'))}</i><i>${esc(t('Kuchen', 'Cake'))}</i></span>
${fakt(t('Öffnungszeiten', 'Opening hours'), esc(t('Mo–Sa 8–18 Uhr', 'Mon–Sat 8 am–6 pm')))}`)),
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
          hinweis: t('Öffne „Dein Schaufenster“ und wähle „Post erstellen“.', 'Open “Your shop window” and choose “Create post”.'),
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
        ...zahnradMenue('einstellungen'),
        {
          hinweis: t('Tippe unter „Einstellungen“ auf „Wer darf posten?“.', 'Under “Settings”, tap “Who can post?”.'),
          ziel: 'posten-wer',
          bild: verwaltung('posten-wer'),
        },
        {
          hinweis: t('Schalte ein, wer aus Deiner Gruppe posten darf.', 'Switch on who in your group can post.'),
          ziel: 'person',
          bild: screen(`${kopf(t('Wer darf posten?', 'Who can post?'))}
${schalter('Lena', true)}
${schalter('Murat', false, 'person')}
${schalter('Jonas', false)}`),
        },
        {
          hinweis: t('Fertig. Murat erstellt jetzt auch Posts und Termine für Dein Schaufenster.', 'Done. Murat can now also create posts and events for your shop window.'),
          bild: screen(`${kopf(t('Wer darf posten?', 'Who can post?'))}
${schalter('Lena', true)}
${schalter('Murat', true)}
${schalter('Jonas', false)}`),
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
        ...zahnradMenue('erstellen'),
        {
          hinweis: t('Trage Titel, Tag und Uhrzeit ein. Danach tippe auf „Termin erstellen“.', 'Enter the title, day and time. Then tap “Create event”.'),
          ziel: 'anlegen',
          bild: screen(`${kopf(t('Termin erstellen', 'Create event'))}
<div class="b-feld"><small>${esc(t('Titel', 'Title'))}</small><span class="b-tippt">${esc(termin)}</span></div>
<div class="b-feld"><small>${esc(t('Wann?', 'When?'))}</small><span class="b-chips"><i>${esc(t('Heute', 'Today'))}</i><i>${esc(t('Morgen', 'Tomorrow'))}</i><i class="an">${esc(t('Datum', 'Date'))}</i></span></div>
<div class="b-zeile"><div class="b-feld"><small>${esc(t('Beginn', 'Start'))}</small><span>14:00</span></div><div class="b-feld"><small>${esc(t('Ende', 'End'))}</small><span>18:00</span></div></div>
<div class="b-feld"><small>${esc(t('Ort', 'Place'))}</small><span>${esc(t('Hof, Weserstraße 12', 'Courtyard, Weserstraße 12'))}</span></div>
<span class="b-knopf" data-tap="anlegen">${esc(t('Termin erstellen', 'Create event'))}</span>`),
        },
        {
          hinweis: t('Fertig. Der Termin steht in Deinem Schaufenster und im Kiez.', 'Done. The event is in your shop window and in the neighborhood.'),
          bild: screen(`${kopf(t('Schaufenster', 'Shop window'), `<span class="b-icon">${ic.zahnrad}</span>`)}
${fensterKopf}
<h4>${esc(t('Termine', 'Events'))}</h4>
${terminKarte}`),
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
        ...zahnradMenue('einstellungen'),
        {
          hinweis: t(
            'Unter „Funktionen“ ist das „Kalender-Abo“ schon an. Es wirkt, solange Dein Schaufenster für alle sichtbar ist.',
            'Under “Features”, “Calendar subscription” is already on. It works as long as your shop window is visible to everyone.',
          ),
          ziel: 'kalender-an',
          bild: funktionen('kalender-an'),
        },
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
          bild: screen(`<div class="b-kal">
  <div class="b-kal-kopf"><span class="b-icon">${ic.kalender}</span><b>${esc(t('Samstag, 22. November', 'Saturday, November 22'))}</b></div>
  ${['12', '13', '14', '15', '16', '17', '18', '19'].map((h) => `<div class="b-kal-stunde"><small>${h}:00</small></div>`).join('')}
  <div class="b-kal-termin"><b>${esc(termin)}</b><small>${esc(laden)} · 14:00–18:00</small></div>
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
        ...zahnradMenue('bearbeiten'),
        {
          hinweis: t('Trage Deine Adresse ein und tippe auf „Speichern“.', 'Enter your address and tap “Save”.'),
          ziel: 'speichern',
          bild: screen(`${kopf(t('Inhalte bearbeiten', 'Edit content'))}
${feld(t('Name', 'Name'), laden)}
${feld(t('Adresse', 'Address'), adresse, true)}
${feld(t('Öffnungszeiten', 'Opening hours'), t('Mo–Sa 8–18 Uhr', 'Mon–Sat 8 am–6 pm'))}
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
        ...zahnradMenue('einstellungen'),
        {
          hinweis: t(
            'Unter „Funktionen“ ist „Bei Google finden lassen“ schon an. Tippe darunter auf „Google-Unternehmensprofil anlegen“.',
            'Under “Features”, “Be found on Google” is already on. Below it, tap “Create Google Business Profile”.',
          ),
          ziel: 'google',
          bild: screen(`${kopf(t('Schaufenster', 'Shop window'))}
<h4>${esc(t('Funktionen', 'Features'))}</h4>
<span class="b-schalter-zeile">${esc(t('Für alle sichtbar, auch im Web', 'Visible to everyone, also on the web'))}<i class="b-schalter an"></i></span>
<span class="b-schalter-zeile">${esc(t('Bei Google finden lassen', 'Be found on Google'))}<i class="b-schalter an"></i></span>
<div class="b-chat"><span class="b-frage">${esc(t('Wie finden mich Leute bei Google Maps?', 'How do people find me on Google Maps?'))}</span>
<span class="b-antwort">${esc(t('Google liest Deine Seite im Web. Für Google Maps legst Du kostenlos ein Unternehmensprofil an und trägst dort den Link zu Deiner Seite als Website ein.', 'Google reads your page on the web. For Google Maps you create a free business profile and enter the link to your page as the website.'))}</span></div>
${knopf(t('Google-Unternehmensprofil anlegen', 'Create Google Business Profile'), 'google', 'zweit')}`),
        },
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
<small>${esc(t('Café · Weserstraße 12', 'Café · Weserstraße 12'))}</small>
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
        ...zahnradMenue('einstellungen'),
        {
          hinweis: t('Tippe unter „Einstellungen“ auf „Adresse und Suchmaschinen“.', 'Under “Settings”, tap “Address and search engines”.'),
          ziel: 'suche',
          bild: verwaltung('suche'),
        },
        {
          hinweis: t('Trage Seitentitel und Beschreibung ein und tippe auf „Speichern“.', 'Enter the page title and description and tap “Save”.'),
          ziel: 'speichern',
          bild: screen(`${kopf(t('Adresse und Suchmaschinen', 'Address and search engines'))}
${feld(t('Adresse der öffentlichen Seite', 'Address of the public page'), 'kiezcoins.de/s/cafe-kiezliebe')}
<h4>${esc(t('In Suchmaschinen', 'In search engines'))}</h4>
${feld(t('Seitentitel', 'Page title'), t('Café Kiezliebe – Frühstück in Neukölln', 'Café Kiezliebe – breakfast in Neukölln'), true)}
${feld(t('Beschreibung', 'Description'), t('Frühstück, Kuchen und Kaffee in der Weserstraße.', 'Breakfast, cake and coffee on Weserstraße.'))}
${knopf(t('Speichern', 'Save'), 'speichern')}`),
        },
        {
          hinweis: t('Fertig. Suchmaschinen zeigen Deinen Titel und Deine Beschreibung.', 'Done. Search engines show your title and description.'),
          bild: screen(fremd('google.com', `<div class="b-treffer"><small>kiezcoins.de › s › cafe-kiezliebe</small>
<b>${esc(t('Café Kiezliebe – Frühstück in Neukölln', 'Café Kiezliebe – breakfast in Neukölln'))}</b>
<span>${esc(t('Frühstück, Kuchen und Kaffee in der Weserstraße.', 'Breakfast, cake and coffee on Weserstraße.'))}</span></div>`)),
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
<div class="b-zeile">${feld(t('Beginn', 'Start'), '14:00')}${feld(t('Ende', 'End'), '18:00')}</div>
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
        ...zahnradMenue('visitenkarte'),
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
        ...zahnradMenue('druck'),
        {
          hinweis: t('Wähle die Services für vorn und die Links für hinten. Dann tippe auf „Drucken oder als PDF“.', 'Choose the services for the front and the links for the back. Then tap “Print or save as PDF”.'),
          ziel: 'drucken',
          bild: screen(`${kopf(t('Druckbare Visitenkarte', 'Printable business card'))}
<div class="b-druck"><span class="b-logo b-logo-klein">K</span><div><b>${esc(laden)}</b><small>${esc(t('Frühstück · Kuchen', 'Breakfast · Cake'))}</small></div></div>
<h4>${esc(t('Auf der Druckbaren Visitenkarte zeigen', 'Show on the printable business card'))}</h4>
<span class="b-haken-zeile"><i class="an"></i>${esc(t('Frühstück', 'Breakfast'))}</span>
<span class="b-haken-zeile"><i class="an"></i>${esc(t('Kuchen', 'Cake'))}</span>
<span class="b-haken-zeile"><i></i>${esc(t('Catering', 'Catering'))}</span>
${knopf(t('Drucken oder als PDF', 'Print or save as PDF'), 'drucken')}`),
        },
        {
          hinweis: t('Fertig. Vorn stehen Name und Services, hinten der QR-Code zur Digitalen Visitenkarte.', 'Done. The front shows the name and services, the back the QR code to the digital business card.'),
          bild: screen(`${kopf(t('Druckbare Visitenkarte', 'Printable business card'))}
<div class="b-druck"><span class="b-logo b-logo-klein">K</span><div><b>${esc(laden)}</b><small>${esc(t('Frühstück · Kuchen', 'Breakfast · Cake'))}</small></div></div>
<div class="b-druck b-druck-hinten"><span class="b-qr" aria-hidden="true"></span><small>kiezcoins.de/s/cafe-kiezliebe</small></div>`),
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
        ...zahnradMenue('einstellungen'),
        {
          hinweis: t('Schalte unter „Funktionen“ die „Freundschaftsanfragen über das Schaufenster“ ein.', 'Under “Features”, switch on “Friend requests via the shop window”.'),
          ziel: 'freunde-an',
          bild: funktionen('freunde-an'),
        },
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
        ...zahnradMenue('einstellungen'),
        {
          hinweis: t('Tippe auf „Statistik“, um sie aufzuklappen.', 'Tap “Statistics” to expand it.'),
          ziel: 'statistik',
          bild: verwaltung('statistik'),
        },
        {
          hinweis: t('Fertig. Posts zählen gesamt, alle anderen Zahlen die letzten 30 Tage.', 'Done. Posts count in total, all other numbers for the last 30 days.'),
          bild: screen(`${kopf(t('Schaufenster', 'Shop window'))}
<h4>${esc(t('Statistik', 'Statistics'))}</h4>
<div class="b-kacheln">
  <div><b>24</b><small>${esc(t('Posts', 'Posts'))}</small></div>
  <div><b>3</b><small>${esc(t('neue Follower:innen', 'new followers'))}</small></div>
  <div><b>12</b><small>${esc(t('Aufrufe', 'Views'))}</small></div>
  <div><b>2</b><small>${esc(t('Anfragen der Digitalen Visitenkarte', 'Digital business card requests'))}</small></div>
</div>`),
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
        ...zahnradMenue('einstellungen'),
        {
          hinweis: t('Schalte unter „Funktionen“ die „Online-Buchung“ ein.', 'Under “Features”, switch on “Online booking”.'),
          ziel: 'buchung',
          bild: funktionen('buchung'),
        },
        {
          hinweis: t('Trage den Link zu Deiner Buchungsseite bei Cal.com ein und tippe auf „Buchungslink speichern“.', 'Enter the link to your Cal.com booking page and tap “Save booking link”.'),
          ziel: 'speichern',
          bild: screen(`${kopf(t('Schaufenster', 'Shop window'))}
<span class="b-schalter-zeile">${esc(t('Online-Buchung', 'Online booking'))}<i class="b-schalter an"></i></span>
${feld(t('Buchungslink', 'Booking link'), 'cal.com/cafe-kiezliebe', true)}
${knopf(t('Buchungslink speichern', 'Save booking link'), 'speichern')}`),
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
<small>${esc(t('Samstag, 22. November', 'Saturday, November 22'))}</small>
<div class="b-slots">${['10:00', '10:30', '11:00', '11:30', '12:00', '12:30'].map((z) => `<span${z === '11:00' ? ' data-tap="zeit"' : ''}>${z}</span>`).join('')}</div>`)),
        },
        {
          hinweis: t('Fertig. Die Buchung steht in Deinem Kalender bei Cal.com, Deine Kundin bekommt eine Bestätigung.', 'Done. The booking is in your Cal.com calendar, and your customer gets a confirmation.'),
          bild: screen(fremd('cal.com', `<div class="b-fertig"><span class="b-haken">${ic.haken}</span><b>${esc(t('Gebucht', 'Booked'))}</b>
<small>${esc(t('Tisch für den Brunch', 'Brunch table'))} · ${esc(t('Sa, 22.11. · 11:00', 'Sat, Nov 22 · 11:00 am'))}</small><small>${esc(laden)}</small></div>`)),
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
        ...zahnradMenue('einstellungen'),
        {
          hinweis: t('Schalte unter „Funktionen“ „Bezahlen“ ein.', 'Under “Features”, switch on “Payments”.'),
          ziel: 'bezahlen-an',
          bild: funktionen('bezahlen-an'),
        },
        {
          hinweis: t(
            'Lege bei Stripe, SumUp oder PayPal einen Zahlungslink an. Trage ihn mit Titel und Betrag ein und tippe auf „Zahlungslinks speichern“.',
            'Create a payment link with Stripe, SumUp or PayPal. Enter it with a title and amount, then tap “Save payment links”.',
          ),
          ziel: 'speichern',
          bild: screen(`${kopf(t('Schaufenster', 'Shop window'))}
<span class="b-schalter-zeile">${esc(t('Bezahlen', 'Payments'))}<i class="b-schalter an"></i></span>
${feld(t('Titel', 'Title'), t('Gutschein: Frühstück für zwei', 'Voucher: breakfast for two'))}
${feld(t('Betrag', 'Amount'), '24,00 €')}
${feld(t('Link zum Bezahlen', 'Payment link'), 'buy.stripe.com/…', true)}
${knopf(t('Zahlungslinks speichern', 'Save payment links'), 'speichern')}`),
        },
        {
          hinweis: t('Deine Kundschaft tippt auf Deiner Seite auf „Bezahlen“.', 'Your customers tap “Pay” on your page.'),
          ziel: 'bezahlen',
          bild: screen(browser(`${fensterKopf}
<div class="b-karte"><span class="b-art">${esc(t('Bezahlen', 'Payments'))}</span><b>${esc(t('Gutschein: Frühstück für zwei', 'Voucher: breakfast for two'))}</b><span class="b-datum">24,00 €</span>
${knopf(t('Bezahlen', 'Pay'), 'bezahlen', 'karte')}</div>`)),
        },
        {
          hinweis: t('Fertig. Das Geld geht direkt an Dich. Wer bezahlt hat, siehst Du in Deinem Konto beim Anbieter.', 'Done. The money goes straight to you. You can see who paid in your account with the provider.'),
          bild: screen(fremd('checkout.stripe.com', `<div class="b-fertig"><span class="b-haken">${ic.haken}</span><b>${esc(t('Bezahlt', 'Paid'))}</b>
<small>${esc(t('Gutschein: Frühstück für zwei', 'Voucher: breakfast for two'))} · 24,00 €</small><small>${esc(laden)}</small></div>`)),
        },
      ],
    },
  ];
}
