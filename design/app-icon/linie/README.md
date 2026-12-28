# Einfarbige App-Icons als Linie (Kater, Kalender)

Stand: 2026-12-28. Gezeichnet nach Marias Entscheidung vom 2026-12-28, 22:04 („Die gelungenen und gelobten Icons waren outline und es gab ein spezielles Verfahren, wie die KI die Grafiken mit einem Strich nachzeichnete“). Verfahren: Klartext-Linie aus `kiez-coins/design/Icons_zeichnen.md` (Doku-Repo), angewendet auf ihre Figma-Zeichnungen (Datei „Kiez Coins“, Seite „App Icons“, Kater-Rahmen 582:338, Kalender-Rahmen 584:1836). Urteil von Maria: offen.

Werkzeug: `scripts/app-icon-linie/linie.py <figma-vektoren.json> <ordner>` schreibt die vier SVGs, die Varianten und `schritte.json`. `scripts/app-icon-linie/blatt.mjs <repo> <ordner> <png>` legt das Blatt neben Klartext-Glocke, Abschicken, Anhang und Lupe. Die Vektoren in `figma-vektoren.json` sind ihre Pfade aus Figma (`vectorPaths` und `absoluteTransform`, per `use_figma` gelesen).

## Dateien

- `kater-themen.svg`, `kalender-themen.svg`: Startbildschirm mit Designfarben (Android-Monochrom-Ebene, Motiv etwa 37 dp im 72-dp-Kreis).
- `kater-mitteilung.svg`, `kalender-mitteilung.svg`: Mitteilungssymbol (24 dp, Statusleiste 18 px): kräftiger, weniger Teile.
- `varianten/`: was verglichen und nicht gewählt wurde (siehe unten).
- Alle SVGs stehen in den Koordinaten des 1024er-Figma-Rahmens; die viewBox ist der Umriss plus Strichbreite. Linienfarbe `#000`, zum Einfärben `stroke` und `fill` ersetzen.

## Regeln, die galten

- Jedes Objekt eine Linie. Körper die Außenkante ihrer Form, Ringe und Bänder die Mittellinie, verdeckte Teile enden am vorderen, Glanz fällt weg, kleine Fassungen ohne Herzen.
- Ihre Linie bleibt ihre Linie: Der Umriss ist ihr Pfad, nicht nachgezogen und nicht mit `hand()` überzogen. Ihre Hand steckt schon drin (linkes Ohr schmaler und höher, rechter Hals ohne Schulterknick).
- Prüfen vor dem Zeigen: Blatt neben den Klartext-Icons, hell und dunkel, groß und in 24 pt; Statusleiste 18 px; Startbildschirm 48 und 58 dp bei Telefon-Dichte. Zuerst der Eindruck, dann die Zahlen.

## Kater: jeder Schritt

**Gerechnet**

1. Körperumriss = ihr Pfad 584:410, in Rahmenkoordinaten gebracht (Rahmen 1024, Ursprung −2054/−121). Ihr Strich (18, innen) liegt innerhalb des Pfads, also ist der Pfad die Außenkante.
2. Gläser = die zwei Teilpfade von 584:2056 (Füllung mit Strich 8 innen), je eine geschlossene Linie an der Außenkante.
3. Lider: Schnittpunkte ihrer Lidform (584:413, 584:418) mit dem Glasrand berechnet; nur der obere Bogen bleibt, der über das Glas schaut. Der Rest ist vom Glas verdeckt.
4. Pupillen: Mittellinie ihres Schlitzes (584:415, 584:420) von der Spitze bis kurz über den Glasrand.
5. Maße: Büste (Schnitt 905) 841 hoch, 858 breit. Eine Einheit = 1/37 der Büste (22,7) fürs Themensymbol, 1/20 (42,0) für die Mitteilung. Strich 2 Einheiten: 45 bzw. 84. Auf den Kopf (Schnitt 760, 696 hoch) bezogen sind das 6,5 % und 12 % der Kopfhöhe; im Startbildschirm (Kopf 37 dp) und in der Statusleiste (Kopf 20 dp) je 2,4 dp.

**Von Hand gesetzt**

6. Schnitt: zuerst bei y = 905 (Schulteransatz), dann bei y = 760 (Halsansatz) gewählt. Die Linien laufen unten offen aus, kein erfundener Kinn- oder Bodenstrich. Bei 905 wirkte das Stück darunter wie ein Rumpf mit Beinen, und der Kopf wurde kleiner.
7. Nase und Mund: aus ihrer Füllform 584:1823 die Mittellinie gelesen. Steg x 68–92 ihrer Form → Mittellinie x 80 von y 44 bis 165; Mund als Bogen durch die Mitte der beiden Lappen (y 157–176). Lage ihrer Form im Rahmen: 418/510. Der Nasenrücken oben (zwischen den Gläsern) wurde gesetzt und wieder gestrichen: als Linie zwischen den Gläsern las er sich als Brillensteg und verband die Gläser zu einem Gewirr.
8. Themensymbol: Kopf, Lidbogen, Pupillenstrich, Gläser voll (dunkle Sonnenbrille), Steg und Mund.
9. Mitteilung: nur Kopf und Gläser. Lider, Pupillen, Steg und Mund fallen weg.
10. Strichstärke: 1,5, 2, 2,5 und 3 Einheiten verglichen (Blatt `2026-12-28_startbildschirm-strichstaerken.png`). 1,5 liegt am nächsten an der Klartext-Feder, 2,5 wirkt schon wie Filzstift. Gewählt 2, weil Android in der Statusleiste mindestens 2 dp braucht und beide Fassungen dieselbe Feder haben sollen.

**Verworfen**

- Gläser als Ring (`varianten/kater-themen-ring.svg`, `kater-mitteilung-ring.svg`): Bei 2 Einheiten Strich blieb vom Glas (168 hoch = 4 dp in der Mitteilung) nur ein Schlitz, wirkte wie eine Schutzbrille, und die Lider darüber ergaben ein Gewirr. Volle Gläser sind der Gegenstand (dunkle Sonnenbrille), nicht die Fläche des Katers.
- Mitteilung mit Steg und Mund (`varianten/kater-mitteilung-mund.svg`): bei 18 px ein Fleck unter der Brille.
- Schnitt an der Schulter (`varianten/kater-*-schulter.svg`): siehe Schritt 6.
- Bügel (584:1826, 584:1827): bei 2 Einheiten ein Stummel von 6 dp neben der Wange, Abstand zur Wangenlinie unter 2 dp.
- Glanz, Iris, Herzen: Klartext-Regel.
- `hand()` auf ihrem Umriss: nicht versucht, weil ihre Linie schon die Hand hat (der Thread „Neue App-Icons“ hatte es am 2026-12-28 probiert: wirkte eckig und gerechnet).

## Kalender: jeder Schritt

**Gerechnet**

1. Körper = ihr Pfad 584:2055 (Strich 14 mittig, also ist der Pfad ihre Mittellinie), Rahmenursprung −2054/1360.
2. Sieben Punkte: Mittelpunkt und Radius aus ihren Vektoren 584:2043, 584:2044, 584:2045, 584:2051, 584:2047, 584:2048, 586:538 (der letzte gedreht, Matrix angewendet). Radius plus 7 (ihr halber Strich). Der achte Vektor 584:2046 liegt rechts außerhalb des Rahmens und bleibt weg.
3. Maße: Körper 859 breit, mit Laschen 751 hoch. Eine Einheit = 1/40 der Breite (21,5) fürs Themensymbol, 1/20 (42,9) für die Mitteilung. Strich 2 Einheiten: 43 bzw. 86.

**Von Hand gesetzt**

4. Laschen: aus dem Umriss herausgenommen (Basis geschlossen) und als je eine Linie durch die Laschenmitte gesetzt, oben an ihrer Laschenspitze, unten 45 in den Körper hinein. So macht es auch der Klartext-Kalender der App. Die rechte Lasche behält ihre Neigung (oben x 614,8, Basis x 628,9).
5. Punkte als volle Punkte: Ihre Punkte sind gefüllt (grün mit dunklem Rand); ein Ring hielte in keiner Größe (Radius 60 = 2,8 dp im Themensymbol).
6. Mitteilung: Punkte auf Radius 1,4 Einheiten (60) und um 0,9 Einheiten nach unten gerückt, damit zwischen den Punkten und zur Kopfkante mindestens 1 dp Luft bleibt (ihr Abstand zur Kopfkante: 77 = 1,8 dp vor dem dickeren Strich).

**Verworfen**

- Mitteilung mit ihrer Punktgröße (`varianten/kalender-mitteilung-ihre-punkte.svg`): die Punkte liefen bei 18 px zu einem Balken zusammen.
- Strichstärken 1,5, 2,5, 3 (`varianten/kalender-themen-strich-*.svg`), wie beim Kater.

## Eigenes Urteil vor dem Zeigen (2026-12-28)

- Neben Glocke, Abschicken, Anhang und Lupe: dieselbe Art Linie, ihre Hand, kein gerechnetes Rund. Der Strich ist in der großen Ansicht dicker als die Klartext-Feder, weil er mit dem Icon mitwächst; in 24 pt und in der Statusleiste passt er zu den Nachbarn.
- Statusleiste 18 px: Kater liest sich als Katze mit Sonnenbrille (Ohren, zwei dunkle Gläser), Kalender als Kalender mit zwei Laschen; die Punkte werden dort zu zwei kurzen Reihen.
- Startbildschirm 48 dp: Augen über der Brille mit Pupille, Steg und Mund sind da.
