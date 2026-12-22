// Seite /de/digitale-visitenkarte und /en/digital-business-card (Maria Arkadieff, 22.12.2026). Suchbegriffe laut
// Ahrefs: „digitale visitenkarte“ und „… erstellen“ Deutschland je über 1.000, „… nfc“, „… kostenlos“, „… qr code“
// je über 100; „digital business card“ USA über 10.000 im Monat.

export const stand = '2026-12-22';
export const pfad = ['/de/digitale-visitenkarte', '/en/digital-business-card'];
export const kurz = ['Digitale Visitenkarte', 'Digital business card'];
// Bildschirm aus der App (Web-App mit Beispieldaten, 22.12.2026), Datei scripts/site/bildschirme/visitenkarte.webp
export const bild = { datei: 'visitenkarte.webp', alt: ['Digitale Visitenkarte von Lina Hoffmann mit Mail, Telefon, Webseite und Instagram, darunter der Knopf „Digitale Visitenkarte teilen“', 'Lina Hoffmann’s digital business card with email, phone, website and Instagram, below it the button to share it'] };
export const kategorie = 'BusinessApplication';

export const titel = ['Digitale Visitenkarte, kostenlos', 'Free digital business card'];

export const beschreibung = [
  'Digitale Visitenkarte kostenlos erstellen: teilen per Link, QR-Code, Mail oder NFC-Sticker, mit einem Tippen in den Kontakten. Für Dich und Dein ganzes Team.',
  'Create a free digital business card: share it by link, QR code, email or NFC sticker, saved to contacts with one tap. For you and your whole team.',
];

export const vorspann = [
  'Mit KiezCoins erstellst Du eine <strong>Digitale Visitenkarte</strong> kostenlos: Name, Rolle, Links und Kontaktangaben auf einer Seite, die Du per <strong>Link, QR-Code, Mail oder NFC-Sticker</strong> weitergibst. Wer sie öffnet, speichert Dich mit einem Tippen in den eigenen Kontakten.',
  'With KiezCoins you create a <strong>digital business card</strong> for free: name, role, links and contact details on one page that you share by <strong>link, QR code, email or NFC sticker</strong>. Whoever opens it saves you to their contacts with one tap.',
];

export const abschnitte = [
  {
    // src/data/cardActions.mjs (CARD_ACTION_LABELS), src/lib/saveVcard.ts, src/components/showcase/NfcSticker.tsx
    h: ['Was sie kann', 'What it does'],
    punkte: [
      ['<strong>Teilen</strong> per Link, QR-Code, Mail oder über andere Apps.', '<strong>Share</strong> by link, QR code, email or other apps.'],
      ['<strong>In Kontakte speichern</strong> mit einem Tippen, auf dem iPhone wie auf Android.', '<strong>Save to contacts</strong> with one tap, on iPhone and Android.'],
      ['<strong>NFC-Sticker</strong>: Die App führt Dich in 3 Schritten zum beschriebenen Sticker. Handy dranhalten, Karte ist offen.', '<strong>NFC sticker</strong>: the app walks you through writing one in 3 steps. Hold a phone to it and the card opens.'],
      ['<strong>Druckbare Visitenkarte</strong> mit QR-Code, für alle, die lieber Papier mögen.', '<strong>Printable business card</strong> with a QR code, for anyone who prefers paper.'],
      ['<strong>Eine eigene Karte für jede Person im Team</strong> Deines Ladens, Cafés oder Vereins.', '<strong>A card of its own for each person in the team</strong> of your shop, café or club.'],
    ],
  },
  {
    // src/data/privacy.ts (PRIVACY_FAQ: Nur per Link, 2 Stunden, noindex)
    h: ['Deine Angaben', 'Your details'],
    punkte: [
      ['Die Karte sieht nur, wer den Link von Dir bekommt. Suchmaschinen nennt KiezCoins sie nicht.', 'Only people who get the link from you see the card. KiezCoins doesn’t list it with search engines.'],
      ['Angaben wie Telefon oder Adresse kannst Du <strong>ausblenden</strong>. Dann zeigt der Link sie nur in den ersten 2 Stunden nach dem Teilen und nur auf dem Gerät, das ihn zuerst öffnet.', 'You can <strong>hide</strong> details like your phone number or address. The link then shows them only in the first 2 hours after sharing, and only on the device that opens it first.'],
    ],
  },
  {
    h: ['So geht es', 'How it works'],
    nummeriert: true,
    punkte: [
      ['Lade die App oder öffne <a href="https://app.kiezcoins.de">app.kiezcoins.de</a> und lege ein Konto an.', 'Get the app or open <a href="https://app.kiezcoins.de">app.kiezcoins.de</a> and create an account.'],
      ['Öffne <strong>Dein Konto › Deine Visitenkarten</strong> und füll Deine Karte aus.', 'Open <strong>Your account › Your business cards</strong> and fill in your card.'],
      ['Teil sie, zeig den QR-Code oder schreib sie auf einen NFC-Sticker.', 'Share it, show the QR code or write it to an NFC sticker.'],
    ],
  },
];

export const fragen = [
  {
    q: ['Ist die Digitale Visitenkarte kostenlos?', 'Is the digital business card free?'],
    a: ['Ja, auch für Betriebe und ihr Team. Ohne Werbung und ohne Tracking.', 'Yes, for businesses and their teams too. No ads and no tracking.'],
  },
  {
    // Notiz nfc-haendler
    q: ['Welche NFC-Sticker brauche ich?', 'Which NFC stickers do I need?'],
    a: ['Jeden NFC-Sticker vom Typ NTAG213 oder größer. Zum Beschreiben nutzt Du die kostenlose App NFC Tools, für Android und iPhone.', 'Any NFC sticker of type NTAG213 or larger. To write it, use the free app NFC Tools, for Android and iPhone.'],
  },
  {
    q: ['Habe ich auch eine Seite für meinen Laden?', 'Do I get a page for my shop too?'],
    a: ['Ja, das <a href="/betriebe">Schaufenster</a> mit Posts, Terminen und Öffnungszeiten. Die Karte des Schaufensters gehört dazu.', 'Yes, the <a href="/en/betriebe">showcase</a>, with posts, events and opening hours. The showcase’s own card comes with it.'],
  },
];
