# Einfarbige App-Icons als Linie (Kater, Kalender)

Stand: 2026-12-29. Gezeichnet nach Marias Entscheidung vom 2026-12-28, 22:04 („Die gelungenen und gelobten Icons waren outline und es gab ein spezielles Verfahren, wie die KI die Grafiken mit einem Strich nachzeichnete oder sogar eigene erfand“). Verfahren: Klartext-Linie aus `kiez-coins/design/Icons_zeichnen.md` (Doku-Repo), auf ihre Figma-Zeichnungen angewendet (Datei „Kiez Coins“, Seite „App Icons“, Kater-Rahmen 582:338, Kalender-Rahmen 584:1836). **Urteil von Maria: offen.**

Werkzeug: `scripts/app-icon-linie/linie.py <figma-vektoren.json> <ordner>` schreibt die SVGs beider Wege, die Varianten und `schritte.json`. `blatt2.mjs <repo> <ordner> <png>` legt das Blatt neben Klartext-Glocke, Abschicken, Anhang und Lupe (alle gleich hoch, dieselbe Feder). `statusleiste.mjs <ordner> <png>` zeigt die Mitteilungsfassung in drei Federstärken bei drei Telefon-Dichten. `figma-vektoren.json` sind ihre Pfade aus Figma (`vectorPaths` und `absoluteTransform`, per `use_figma` gelesen).

## Dateien

- `kater-A-*.svg`, `kalender-A-*.svg`: **Weg A**, ihr Pfad mit feiner Feder.
- `kater-B-*.svg`, `kalender-B-*.svg`: **Weg B**, frei vereinfacht, Punkte von Hand gesetzt.
- `*-themen.svg`: Startbildschirm mit Designfarben (Android-Monochrom-Ebene, Motiv etwa 56 dp im 108er-Canvas). `*-mitteilung.svg`: Mitteilungssymbol (24 dp, Statusleiste).
- `varianten/`: Verglichenes und Verworfenes; `varianten/runde-1/`: die erste Runde mit dicker Feder.
- Alle SVGs in den Koordinaten des 1024er-Figma-Rahmens, viewBox = Umriss plus Strich, Farbe `#000` (zum Einfärben `stroke` und `fill` ersetzen).

## Regeln, die galten

- Jedes Objekt eine Linie; Körper die Außenkante, Ringe die Mittellinie; verdeckte Teile enden am vorderen; Glanz fällt weg; kleine Fassungen ohne Herzen.
- Dieselbe Feder wie Klartext in der App: 1,5 pt Strich auf 36 pt Icon-Höhe, also ein Vierundzwanzigstel der Höhe.
- Prüfen vor dem Zeigen: Blatt neben den vier Klartext-Nachbarn, alle gleich hoch und mit derselben Feder, hell und dunkel, in 24 pt; Statusleiste bei Telefon-Dichte; Startbildschirm 48 und 58 dp; danach ein zweiter Blick ohne Vorwissen mit der Frage, ob alle sechs von derselben Hand sind.

## Runde 1 (2026-12-28, 23:30), verworfen

Feder 2 Einheiten (6,5 % der Kopfhöhe, in der Mitteilung 12 %), Gläser und Kalenderpunkte voll, Pupillenstrich, Steg und Mund als Anker. Urteil des Koordinators vor dem Zeigen: neben Glocke, Abschicken, Anhang und Lupe eine andere Familie; volle Gläser sind wieder Fläche; Pupillen Klötze; Kalenderpunkte berühren sich; Blatt rechts abgeschnitten. Dateien in `varianten/runde-1/`. Was blieb: ihr Pfad als Umriss, Schnitt am Hals, Laschen als Linie.

## Kater, Weg A: jeder Schritt

**Gerechnet**

1. Umriss = ihr Pfad 584:410 in Rahmenkoordinaten (Ursprung −2054/−121). Ihr Strich (18, innen) liegt innerhalb des Pfads, also ist der Pfad die Außenkante.
2. Gläser = die zwei Teilpfade von 584:2056, je eine Linie an der Außenkante. Als **ein Strich**: linkes Glas rundherum, Steg, rechtes Glas rundherum. Startpunkt je Glas = innerer Rand auf Höhe des Nasenrückens (nächster Punkt zur Lücke); Steg als Bogen, der 18 Einheiten durchhängt.
3. Kopf (Schnitt 760) 696 hoch, 794 breit. Feder Startbildschirm = 696/24 = 29. Mitteilung: Kopf 20 dp → 1 dp = 34,8.
4. Lider (Schnitt mit dem Glasrand) und Pupillen (Mittellinie des Schlitzes) wurden berechnet, stehen in `varianten/`, nicht in der Endfassung (siehe verworfen).

**Von Hand gesetzt**

5. Schnitt bei y = 760 (Halsansatz), Linien laufen unten offen aus, kein erfundener Kinn- oder Bodenstrich.
6. Mund: aus ihrer Füllform 584:1823 die Mittellinie der beiden Mundlappen gelesen (y 157–176 ihrer Form, Lage im Rahmen 418/510), als kleiner Bogen. Ohne Steg.
7. Feder der Mitteilung: 1,0, 1,25 und 1,5 dp in der Statusleiste bei 1,5-, 2,6- und 3-facher Dichte verglichen (`2026-12-29_statusleiste-feder.png`). Alle drei lesbar; gewählt 1,25 dp.
8. Mitteilung: nur Kopf und Brille.

**Verworfen**

- Lidbögen auf dem Glasring (`varianten/kater-A-themen-lider.svg`): mit feiner Feder zwei Ringe übereinander, bei 48 px vier Kreise.
- Pupillenstrich: Klotz. Steg plus Mund: Anker. Bügel in Weg A: Stummel neben der Wange.
- `hand()` auf ihrem Pfad: nicht versucht, ihre Linie hat die Hand schon.

## Kater, Weg B: jeder Schritt

Alles von Hand gesetzt, aus ihrer Form abgelesen, Catmull-Rom-Kurve durch die Punkte, dieselbe Feder:

1. Kopf aus 17 Punkten, unten offen; Ohren etwas größer als ihre, rechte Wange voller, linke Seite leicht nach außen gebaucht.
2. Brille als ein Strich: linkes Glas 8 Punkte (runder), Steg ein Zwischenpunkt, rechtes Glas 8 Punkte (breiter).
3. Bügel vom äußeren Glasrand bis an die Kopflinie, links lang, rechts kurz, weil ihr Kopf gegen die Brille versetzt ist. Nach dem zweiten Blick ergänzt: ohne Bügel las die Brille sich in der Statusleiste als zwei Augen.
4. Mund: derselbe kleine Bogen wie in Weg A. Der erste Mund (W-Zickzack, `varianten/kater-B-themen-w-mund-ohne-buegel.svg`) war die einzige spitze Form auf dem Blatt.
5. Mitteilung: Kopf, Brille, Bügel.

## Kalender, Weg A

**Gerechnet:** Körper = ihr Pfad 584:2055 (Strich 14 mittig, Pfad = Mittellinie), Ursprung −2054/1360. Sieben Punkte aus ihren Vektoren (584:2043, 2044, 2045, 2051, 2047, 2048, 586:538 gedreht), jeder eine andere Form; der achte (584:2046) liegt außerhalb des Rahmens. Körper 859 breit, mit Laschen 751 hoch, Feder 751/24 = 31; Mitteilung 1 dp = 37,6.

**Von Hand:** Laschen aus dem Umriss genommen (Basis geschlossen) und als je eine Linie durch die Laschenmitte gesetzt, oben an ihrer Spitze, unten 45 in den Körper (so macht es der Klartext-Kalender der App); rechte Lasche behält ihre Neigung. Punkte im Startbildschirm als Ringe in ihrer Form; in der Mitteilung voll, um den eigenen Mittelpunkt auf 0,8 verkleinert, obere Reihe 20 nach unten, damit nichts sich berührt (ihr engster Abstand Punkt 1 zu 2: 29 = 0,8 dp).

## Kalender, Weg B

Von Hand: Kasten aus 8 Punkten (Seiten leicht gebogen, Ecken nicht rechtwinklig), zwei Laschenstriche (nach dem zweiten Blick kürzer, knapp über den Rand), sieben Ringe aus je 6 Punkten mit verschiedener Breite und Drehung; Mitteilung: dieselben Ringe voll, auf 0,75 verkleinert, damit Kalender und Kater gleich schwer wirken.

## Zweiter Blick ohne Vorwissen (2026-12-29, frischer Chat, nur das Blatt)

- Weg A: Glocke bis Lupe eine Hand; der Kater fällt heraus (Umriss nervöser, kürzere Richtungswechsel), der Kalender hat eckige Punkte und lange Laschen.
- Weg B: Kater sitzt besser (ruhiger Zug wie Glocke und Lupe), Kalender am besten der vier neuen; der W-Mund war die einzige spitze Form.
- Statusleiste: Katze erkennbar, Brille ohne Bügel wie zwei Augen; Linie passend bis einen Hauch zu dünn; Kalender wirkte durch die vollen Punkte schwerer als die Katze.
- Umgesetzt: Weg B mit dem Mund aus A, Bügel, kürzere Laschen, kleinere Punkte in der Mitteilung. Weg A unverändert, damit Maria ihren eigenen Pfad daneben sieht.

## Eigenes Urteil vor dem Zeigen

Beide Wege sind jetzt dieselbe Familie wie die vier Nachbarn: dieselbe Feder, kein gerechnetes Rund, in 24 pt gleich schwer. Weg A ist ihre Linie, Weg B ist ruhiger und liest in der Statusleiste klarer als Sonnenbrille. Empfehlung: Weg B.
