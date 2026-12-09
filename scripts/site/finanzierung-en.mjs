// Englische Fassung von /finanzierung → /en/finanzierung (Daria, 09.12.2026).
// Vorlage ist scripts/site/finanzierung.html (deutsch). Der Build ersetzt jeden deutschen Ausschnitt links durch den
// englischen rechts, längere Ausschnitte zuerst, und warnt, wenn ein Ausschnitt in der Vorlage fehlt: Wer dort einen
// Text ändert, ändert ihn hier mit. Kurze Wörter stehen mit ihren Anführungszeichen, damit nichts anderes mitgetroffen wird.
// Texte für das Inline-JS ohne gerades Apostroph (typografisch ’).
export default [
  // Kopf
  ['<html lang="de">', '<html lang="en">'],
  ['<title>Finanzierung – KiezCoins</title>', '<title>Funding – KiezCoins</title>'],
  ['class="brand" href="/" aria-label="KiezCoins, Startseite"', 'class="brand" href="/en/" aria-label="KiezCoins, home"'],
  ['href="/#download">Testversion laden<', 'href="/en/#download">Get the beta<'],
  ['<h1>So finanziert sich KiezCoins</h1>', '<h1>How KiezCoins is funded</h1>'],
  [
    'Im Moment erzielt KiezCoins keine Gewinne. Bis sich die App selbst trägt, finanziere ich die Entwicklung aus eigenen Mitteln und gegebenenfalls aus Fördermitteln. Was der App später nach Abzug aller Kosten bleibt, geht zu 30&nbsp;% an das Team und zu 70&nbsp;% in den Stock der Community. Jeder Kiez hat seinen eigenen Stock. Er wird im Verhältnis der Likes auf Me- und We-Challenges im Kiez verteilt. Das Modell unten rechnet am Beispiel Deutschland und lässt sich auf Österreich übertragen.',
    'KiezCoins doesn’t make a profit at the moment. Until the app pays for itself, I fund its development from my own money and, where possible, from grants. Whatever is left later, after all costs, goes 30&nbsp;% to the team and 70&nbsp;% into the community pot. Every neighborhood has its own pot. It is shared out in proportion to the likes on Me- and We-Challenges in that neighborhood. The model below uses Germany as its example and can be applied to Austria as well.',
  ],

  // Rechner und Umschalter
  ['Stell die Zahl der Abos ein', 'Set the number of subscriptions'],
  ['aria-label="Ansicht"', 'aria-label="View"'],
  ['>Modell</button>', '>Model</button>'],
  ['>Ist-Zustand</button>', '>Current state</button>'],
  ["'Modell zeigen'", "'Show model'"],
  ["'Ist-Zustand zeigen'", "'Show current state'"],
  ['So steht KiezCoins heute', 'Where KiezCoins stands today'],
  ['So könnte KiezCoins wachsen', 'How KiezCoins could grow'],

  // Annahmen
  ['Mit diesen Annahmen rechnet das Modell', 'The assumptions behind the model'],
  [
    '<li><b>Land:</b> Beispiel Deutschland, mit Leipzig, deutscher Umsatzsteuer, deutschen Gebühren und dem Deutschen Patent- und Markenamt. Für Österreich gilt dieselbe Rechnung mit den österreichischen Steuersätzen und Gebühren.</li>',
    '<li><b>Country:</b> Germany as the example, with Leipzig, German VAT, German fees and the German Patent and Trade Mark Office. The same calculation works for Austria with Austrian tax rates and fees.</li>',
  ],
  [
    '<li><b>Schwalbe</b> (Crossposting-Feature): 10,99&nbsp;€ im Jahr über die Webseite, per SEPA-Lastschrift (0,35&nbsp;€). Jedes Abo postet im Schnitt einmal im Monat mit Link auf X (0,17&nbsp;€).</li>',
    '<li><b>Swallow</b> (crossposting feature): €10.99 a year through the website, by SEPA direct debit (€0.35). On average, each subscription posts once a month with a link to X (€0.17).</li>',
  ],
  [
    '<li><b>Dachs</b> (Partnerladen): 19&nbsp;€ netto im Monat, jährlich per SEPA-Lastschrift.</li>',
    '<li><b>Badger</b> (partner shop): €19 a month plus VAT, paid yearly by SEPA direct debit.</li>',
  ],
  [
    '<li><b>Storch</b> (Community-Sponsorin): 5&nbsp;€ im Monat per Karte (1,5&nbsp;% + 0,25&nbsp;€).</li>',
    '<li><b>Stork</b> (community sponsor): €5 a month by card (1.5&nbsp;% + €0.25).</li>',
  ],
  [
    '<li><b>Kleinunternehmerin:</b> ohne Umsatzsteuer. Danach gelten 19&nbsp;%.</li>',
    '<li><b>Small business:</b> no VAT under the German small business rule. After that, 19&nbsp;% VAT applies.</li>',
  ],
  [
    '<li><b>Ist-Zustand:</b> echte Zahlen aus der Datenbank, ohne Testkonten und Gruppenprofile. Abos gibt es noch keine, die Fixkosten sind die der Testphase.</li>',
    '<li><b>Current state:</b> real figures from the database, without test accounts and group profiles. There are no subscriptions yet, and the fixed costs are those of the test phase.</li>',
  ],
  [
    '<li><b>Aktive:</b> Personen, die KiezCoins im Monat mindestens einmal öffnen. <b>Inaktive</b> haben ein Konto, öffnen die App im Monat aber nicht. Die Zeitleiste rechnet mit anderthalb Inaktiven pro aktiver Person.</li>',
    '<li><b>Active:</b> people who open KiezCoins at least once a month. <b>Inactive</b> people have an account but don’t open the app in a given month. The timeline assumes one and a half inactive people per active person.</li>',
  ],
  [
    '<li><b>Speicher und E-Mails:</b> etwa 0,5&nbsp;Cent pro aktiver Person im Monat.</li>',
    '<li><b>Storage and emails:</b> about half a cent per active person a month.</li>',
  ],
  [
    '<li><b>Wortmarke:</b> einmalig 290&nbsp;€ für die Anmeldung beim Deutschen Patent- und Markenamt (bis drei Klassen). Sie gilt zehn Jahre, deshalb rechnen wir sie mit 2,42&nbsp;€ im Monat in die Fixkosten ein.</li>',
    '<li><b>Trademark:</b> a one-off €290 to register the word mark with the German Patent and Trade Mark Office (up to three classes). It is valid for ten years, so the model counts it as €2.42 a month in the fixed costs.</li>',
  ],
  [
    '<li><b>Steuern auf den Gewinn:</b> Prämien für Challenges und Geld für Kiez-Projekte aus dem Community-Anteil gelten im besten Fall als Betriebsausgaben. Deshalb bleibt kaum steuerpflichtiger Gewinn, und das Modell zieht keine Gewinnsteuern ab.</li>',
    '<li><b>Tax on profit:</b> at best, prizes for challenges and money for neighborhood projects from the community share count as business expenses. That leaves hardly any taxable profit, so the model deducts no tax on profit.</li>',
  ],
  [
    '<li><b>Entwicklerin:</b> Eine Stelle mit 2.500&nbsp;€ brutto kostet mit Arbeitgeberbeiträgen etwa 3.000&nbsp;€ im Monat und ergibt rund 1.700&nbsp;€ netto.</li>',
    '<li><b>Developer:</b> a position at €2,500 gross costs about €3,000 a month including employer contributions and comes to roughly €1,700 net.</li>',
  ],

  // Fußzeile: Rechtstexte gibt es nur auf Deutsch, wie auf der englischen Startseite
  ['<a href="/">Start</a>', '<a href="/en/">Home</a>'],
  ['<a href="/impressum">Impressum</a>', '<a href="/impressum">Legal notice</a>'],
  ['<a href="/datenschutz">Datenschutz</a>', '<a href="/datenschutz">Privacy</a>'],
  ['<a href="/nutzungsbedingungen">Nutzungsbedingungen</a>', '<a href="/nutzungsbedingungen">Terms of use</a>'],
  ['<a href="/community-regeln">Community-Regeln</a>', '<a href="/community-regeln">Community rules</a>'],
  ['<a href="/co-founder">Co-Founder:in gesucht</a>', '<a href="/co-founder">Co-founder wanted</a>'],

  // Zahlen: Euro vorn, Tausender mit Komma
  ["n.toLocaleString('de-DE', { maximumFractionDigits: 0 }) + ' €'", "'€' + n.toLocaleString('en-US', { maximumFractionDigits: 0 })"],
  ["'de-DE'", "'en-US'"],

  // Fixkosten
  ["'Wortmarke (290&nbsp;€ einmalig)'", "'Trademark (€290 one-off)'"],
  ["'Versicherung'", "'Insurance'"],
  ["'Speicher und E-Mails'", "'Storage and emails'"],
  ["'X-Schnittstelle'", "'X API'"],

  // Abos und Gruppen
  ["'Schwalbe'", "'Swallow'"],
  ["'Crossposting-Feature'", "'crossposting feature'"],
  ["'Dachs'", "'Badger'"],
  ["'Partnerläden'", "'partner shops'"],
  ["'Storch'", "'Stork'"],
  ["'Community-Sponsorin'", "'community sponsor'"],
  ["'Aktive ohne Abo'", "'Active without subscription'"],
  ["'Aktive'", "'Active'"],
  ["'im Monat aktiv'", "'active each month'"],
  ["'Inaktive'", "'Inactive'"],
  ["'nur angemeldet'", "'signed up only'"],
  ["': Zahl eingeben, 0 bis '", "': enter a number from 0 to '"],
  ["'Kleinunternehmerin, ohne Umsatzsteuer'", "'Small business, no VAT'"],
  ["'ohne Umsatzsteuer'", "'no VAT'"],
  ["'mit 19 % Umsatzsteuer'", "'with 19 % VAT'"],

  // Posten
  ["'Einnahmen brutto'", "'Gross income'"],
  ["'Umsatzsteuer'", "'VAT'"],
  ["'Zahlungsgebühren'", "'Payment fees'"],
  ["'Fixkosten'", "'Fixed costs'"],
  ["'<p class=\"defizit\">Es fehlen '", "'<p class=\"defizit\">'"],
  ["' im Monat für die Fixkosten.</p>'", "' a month short of the fixed costs.</p>'"],
  ["'Stock der Community: <b>'", "'Community pot: <b>'"],
  ["'</b> im Monat'", "'</b> a month'"],

  // Punktewolke
  ["' aktiv'", "' active'"],
  ["' nur angemeldet'", "' signed up only'"],
  ["'Die Community heute: <b>'", "'The community today: <b>'"],
  ["'Person' : 'Personen'", "'person' : 'people'"],
  ["'Hineinzoomen'", "'Zoom in'"],
  ["'Herauszoomen'", "'Zoom out'"],
  ["'Du</li>'", "'You</li>'"],
  ["'<li>1 Punkt = 1 Person</li>'", "'<li>1 dot = 1 person</li>'"],
  ["'<li>Noch niemand</li>'", "'<li>Nobody yet</li>'"],
  ["'Ziehen verschiebt die Ansicht. '", "'Drag to move the view. '"],
  ["'Zoomen geht mit zwei Fingern, Strg/⌘ + Mausrad, Doppelklick oder + und −.</li>'", "'Zoom with two fingers, Ctrl/⌘ + mouse wheel, double-click or + and −.</li>'"],

  // Ist-Zustand
  ["'Lade die Zahlen aus der Datenbank …'", "'Loading the figures from the database …'"],
  ["'Stand '", "'As of '"],
  ["'. Aktiv heißt: in den letzten 30 Tagen etwas angesehen, gepostet, kommentiert oder geliked.'", "'. Active means: viewed, posted, commented on or liked something in the last 30 days.'"],
  ["' Der markierte Punkt bist du.'", "' The highlighted dot is you.'"],
  ["' Testkonten zählen nicht mit, deshalb hast du hier keinen Punkt.'", "' Test accounts don’t count, so you have no dot here.'"],
  ["' Dein Link ist abgelaufen. Öffne die Seite noch einmal über „Dein Konto“ in der App.'", "' Your link has expired. Open the page again from “Your account” in the app.'"],
  ["'Die Zahlen aus der Datenbank sind gerade nicht erreichbar.'", "'The figures from the database can’t be reached right now.'"],

  // Zeitleiste
  ["'Die Testphase zeigt, dass Nachbar:innen mitmachen'", "'The test phase shows that neighbors take part'"],
  ["'bis Frühjahr 2027'", "'until spring 2027'"],
  [
    "'Ein bis zwei Nachbarschaften in Leipzig testen die App. Noch gibt es kein Gewerbe und keine Abos, die Technik kostet etwa 50 € im Monat. Diese Kosten trage ich fürs Erste selbst.'",
    "'One or two neighborhoods in Leipzig are testing the app. There are no businesses and no subscriptions yet, and the technology costs about €50 a month. For now, I cover these costs myself.'",
  ],
  ["'So könnten 5 Nachbarschaften die technischen Fixkosten der App tragen'", "'How 5 neighborhoods could cover the app’s fixed technical costs'"],
  ["'Jahr 1 nach der Gründung'", "'Year 1 after founding'"],
  [
    "'Die ersten Partnerläden, Sponsor:innen und Schwalben kommen dazu. Die Einnahmen decken die Fixkosten, der Stock der Community beginnt zu wachsen.'",
    "'The first partner shops, sponsors and swallows join. The income covers the fixed costs, and the community pot starts to grow.'",
  ],
  ["'So stabil wären wir mit 15 Nachbarschaften in Leipzig'", "'How stable we would be with 15 neighborhoods in Leipzig'"],
  ["'Jahr 2'", "'Year 2'"],
  [
    "'KiezCoins wächst vor allem dort, wo viele Familien leben, und dort, wo sich die Nachbar:innen schon über Initiativen, Schulen und Vereine kennen. Menschen aus diesen Nachbarschaften gewinnen neue Partnerläden.'",
    "'KiezCoins grows mainly where many families live and where neighbors already know each other through initiatives, schools and clubs. People from these neighborhoods win new partner shops.'",
  ],
  ["'Eine zweite Stadt in Sachsen kommt dazu'", "'A second city in Saxony joins'"],
  ["'Jahr 3'", "'Year 3'"],
  ["'30 solcher Nachbarschaften in Leipzig und einer zweiten Stadt. Ab jetzt gilt die Umsatzsteuer.'", "'30 such neighborhoods in Leipzig and a second city. From now on, VAT applies.'"],
  ["'KiezCoins kann eine erste Stelle bezahlen'", "'KiezCoins can pay for a first position'"],
  ["'Jahr 4'", "'Year 4'"],
  [
    "'50 Nachbarschaften in mehreren Städten. Der Teamanteil reicht für eine Teilzeitstelle mit etwa 2.500 € brutto, rund 1.700 € netto. Die Community bekommt den größeren Teil, rund 7.000 € im Monat.'",
    "'50 neighborhoods in several cities. The team share is enough for a part-time position at about €2,500 gross, roughly €1,700 net. The community gets the larger part, around €7,000 a month.'",
  ],
];
