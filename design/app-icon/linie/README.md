# Einfarbige App-Icons als Linie (Kater, Kalender)

Stand: 2026-12-29, 10:50 (nach Marias Urteil „nicht die Brille unterbrechen“ und ihren roten Linien vom 2026-12-29, 10:00 bis 10:01). Gezeichnet nach Marias Entscheidung vom 2026-12-28, 22:04 („Die gelungenen und gelobten Icons waren outline und es gab ein spezielles Verfahren, wie die KI die Grafiken mit einem Strich nachzeichnete oder sogar eigene erfand“). Verfahren: Klartext-Linie aus `kiez-coins/design/Icons_zeichnen.md` (Doku-Repo), auf ihre Figma-Zeichnungen angewendet (Datei „Kiez Coins“, Seite „App Icons“, Kater-Rahmen 582:338, Kalender-Rahmen 584:1836). **Marias Urteil (2026-12-28, 23:10):** „Ich mag beides. Allerdings finde ich die Linien im Kalender in der Variante B besser.“ Dazu zwei Regeln: **überall dieselbe Strichstärke** („die Linie nicht überall die gleiche Stärke, das ist bei uns ausgeschlossen … Nur bitte überall gleichmäßige Schriftstärke, Stroke“), und App-Icons dürfen vom Maß der Bedien-Icons etwas abweichen („ein bisschen detaillierter, ein bisschen größer, es kann länglich sein … nur ein bisschen“; entscheidend ist die Dichte der Details im Verhältnis zur Größe des App-Icons). **Gewählt: Weg B für Kater und Kalender.** Weg A bleibt als Vergleich liegen.

Werkzeug: `scripts/app-icon-linie/linie.py <figma-vektoren.json> <ordner>` schreibt die SVGs beider Wege, die Varianten und `schritte.json`. `blatt-b.mjs <repo> <ordner> <png>` legt das Blatt für Maria: nur Weg B, Kater und Kalender neben Klartext-Glocke und Lupe, 24 pt, Statusleiste, Startbildschirm wie auf dem Handy (sichtbarer Kreis 72 dp aus dem 108er-Bild, Motiv in dp aus der SVG, Beschnitt am Kreis). `blatt2.mjs` ist das lange Blatt mit beiden Wegen und vier Nachbarn. `statusleiste.mjs <ordner> <png>` zeigt die vier Mitteilungsfassungen bei drei Telefon-Dichten. **Pflichtprüfung vor dem Zeigen:** `node render.mjs <ordner> <png-ordner>` und dann `python3 strichbreite.py <ordner> <png-ordner>` (dazu beim Erzeugen `kreis_pruefen` und `ebenen_pruefen` mit Selbsttest, siehe „Marias Urteil und ihre roten Linien“, und `python3 vorschau-pruefen.py <blatt.png>` nach dem Blatt, siehe „Gerade Seite am Kreis“; vor dem Zeigen außerdem den Abgleich `pruefung/*-rot.svg` mit ihren Linien ansehen) misst die Strichbreite entlang der Linie im gerenderten Bild und meldet zu dicke Strecken (doppelt gezogen, übereinanderlaufend), zu dünne Strecken, Tinte am Bildrand (angeschnitten) und mehrere Strichstärken in einer Datei. Erst wenn dort „alle Linien gleichmäßig“ steht, kommt das Blatt. `figma-vektoren.json` sind ihre Pfade aus Figma (`vectorPaths` und `absoluteTransform`, per `use_figma` gelesen).

## Dateien

- `kater-A-*.svg`, `kalender-A-*.svg`: **Weg A**, ihr Pfad mit feiner Feder.
- `kater-B-*.svg`, `kalender-B-*.svg`: **Weg B**, frei vereinfacht, Punkte von Hand gesetzt.
- `*-themen.svg`: Startbildschirm mit Designfarben (Android-Monochrom-Ebene). Seit 2026-12-29, 02:30 bei Weg B ein gezeichneter Kreis als Rahmen, 60 dp samt Strich im 108er-Bild (sicherer Bereich 66 dp). `*-mitteilung.svg`: Mitteilungssymbol (24 dp, Statusleiste), **von Maria abgenommen am 2026-12-28, 23:40 („für die Statusleiste passt es so ganz wunderbar“), bleibt unverändert, auch ohne Kreis.**
- `varianten/`: Verglichenes und Verworfenes; `varianten/runde-1/`: die erste Runde mit dicker Feder.
- `pruefung/kater-B-themen-rot.svg`: die aktuelle Fassung mit Marias roten Linien vom 2026-12-29, 10:01, halb durchsichtig darüber; `pruefung/maria-rot-2026-12-29.png`: ihre Zeichnung (Ausschnitt des Blatts). Beides kommt groß mit aufs Blatt.
- Alle SVGs in den Koordinaten des 1024er-Figma-Rahmens, viewBox = gezeichnete Kurve plus halber Strich plus 6 Einheiten Luft, Farbe `#000` (zum Einfärben `stroke` ersetzen). Jede SVG trägt `data-hoehe-dp` und `data-breite-dp`: so groß ist die viewBox in dp beim Einbau (Startbildschirm im 108er-Bild, Mitteilung im 24er-Bild). Mitteilung: Motiv 20 dp hoch, aber höchstens 22 dp breit samt Strich, weil Android im 24er-Feld 1 dp Rand je Seite lässt; der Kalender ist breiter als hoch und wird dadurch etwa 18 dp hoch, der Kater knapp 21.

## Regeln, die galten

- Jedes Objekt eine Linie; Körper die Außenkante, Ringe die Mittellinie; verdeckte Teile enden am vorderen; Glanz fällt weg; kleine Fassungen ohne Herzen.
- Eine Feder überall, 1,5 dp (seit 2026-12-28, 23:10). Im Startbildschirm ist das Motiv 37 dp hoch, der Strich also fast genau das Klartext-Verhältnis der App (1,5 pt auf 36 pt). In der Mitteilung ist das Motiv 20 dp hoch, der Strich bleibt 1,5 dp und ist damit im Verhältnis kräftiger. Keine Füllung in keiner Fassung: auch die kleinen Kalenderpunkte sind Ringe in derselben Feder, die sich durch den Strich selbst zum Punkt schließen.
- Was die ungleiche Stärke davor war: Mitteilung mit 1,25 dp neben Startbildschirm mit 1,5 dp, dazu volle Punkte im Mitteilungskalender mit halber Feder als Rand. Beides ist weg.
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
7. Feder der Mitteilung: 1,0, 1,25 und 1,5 dp in der Statusleiste bei 1,5-, 2,6- und 3-facher Dichte verglichen (`2026-12-29_statusleiste-feder.png`). Alle drei lesbar; zuerst 1,25 dp gewählt, seit 23:10 1,5 dp, weil es dieselbe Feder wie im Startbildschirm ist.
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

**Von Hand:** Laschen aus dem Umriss genommen (Basis geschlossen) und als je eine Linie durch die Laschenmitte gesetzt, oben an ihrer Spitze, unten 45 in den Körper (so macht es der Klartext-Kalender der App); rechte Lasche behält ihre Neigung. Punkte im Startbildschirm als Ringe in ihrer Form; in der Mitteilung Tupfer an ihren Mittelpunkten in derselben Feder, obere Reihe 20 nach unten, damit nichts sich berührt (ihr engster Abstand Punkt 1 zu 2: 29 = 0,8 dp). Vorher waren es volle Formen auf 0,8 verkleinert; verworfen, weil Füllung und halbe Feder eine zweite Strichstärke waren.

## Kalender, Weg B

Von Hand: Kasten aus 8 Punkten (Seiten leicht gebogen, Ecken nicht rechtwinklig), zwei Laschenstriche (nach dem zweiten Blick kürzer, knapp über den Rand), sieben Ringe aus je 6 Punkten mit verschiedener Breite und Drehung; Mitteilung: Tupfer in derselben Feder, damit Kalender und Kater gleich schwer wirken (vorher voll auf 0,75, dann kleine Ringe; beides verworfen, weil es eine zweite Stärke war oder wie eine wirkte).

## Großes Icon neu (Marias Urteil 2026-12-28, 23:40, gesprochen)

Ihre Worte: „mehr Details. Also, hier fehlt zum Beispiel dadurch, dass die Augen fehlen, sieht es so aus, als würde er nach unten gucken. Das ist sehr sweet. In einem anderen Kontext sollte man vielleicht auch speichern, aber jetzt konkret für den angefragten Zweck ist es nicht so hilfreich. Und der Kalender hat leider etwas zu gleichmäßige Dellen an jeder Kante … und ihm fehlen vielleicht ein paar gerade Ecken. Und dann sollte das Icon selbst statt einem schwarzen oder weißen Hintergrund in erster Linie einen gezeichneten Kreis haben. Der Konsistenz halber. Und in diesem Kreis sozusagen kann etwas schwarz oder weiß sein.“ Dazu: „für die Statusleiste passt es so ganz wunderbar. … die Dichte der Details ist natürlich abhängig vom Kontext.“

**Regel daraus:** Die Dichte der Details hängt vom Kontext ab, klein weniger (Statusleiste: Kopf und Brille), groß mehr (Startbildschirm: Augen, Nase, Kreis). Eine Figur ohne Augen liest sich als „schaut nach unten“.

**Kater, von Hand gesetzt**

1. Kreis: 16 Punkte auf einem Radius, der langsam um den Kreis herum schwankt (leicht oval, leicht dreieckig, höchstens 2,6 %), leicht gedrückt, geschlossen mit umlaufenden Tangenten. Erster Radius 520 schnitt die Ohren, jetzt 620; der Kopf ist etwa 0,6 des Durchmessers. Bis 2026-12-29, 00:55 waren es 9 Punkte mit je eigenem Radius bis 2 %, siehe „Gerade Seite am Kreis“ unten.
2. Hals weitet sich zu Schultern und endet am Kreis (Anschluss). Variante mit frei endendem Hals: `varianten/kater-B-themen-hals-offen.svg` (frischer Blick: „schwebt“).
3. Augen aus ihrer Form: Lid 584:413/418 ist ein Oval, so breit wie das Glas, das gut 100 über den Glasrand ragt; sichtbar ist der Bogen über dem Glas, Enden am Glasrand. Pupille ihr senkrechter Schlitz 584:415/420, als gefüllte Mandel im weißen Auge (Fläche ohne Rand).
4. Gläser dunkel als Fläche mit der Feder als Rand (ihre Zeichnung hat dunkle Gläser; Maria: im Kreis darf etwas schwarz sein). Dafür im großen Icon 12 weiter auseinander als in der Statusleiste, damit der Steg Luft hat.
5. Nase: Linie von der Nase zum Mund aus ihrer Nasen-Mund-Form 584:1823; ein Tupfer als Nase (`varianten/kater-B-themen-mit-nase.svg`) wirkte wie ein Fleck.
6. Bügel wie gehabt, an Glas und Kopflinie angeschlossen.

**Drei frische Blicke (Chat ohne Vorwissen, nur das Bild), je mit Korrektur:**
- Flacher Lidbogen mit Pupillenstrich, leere Gläser: „halb geschlossene Lider, blinzelt, schaut nach unten“; Augen und Glasrand klein ein Doppelrand. → Gläser dunkel, Lider höher.
- Dunkle Gläser, Pupille als Strich: „Bögen wie Kappen auf den Gläsern, keine Pupille, Blick nicht eindeutig“. → Pupille als gefüllter Schlitz, Augen so groß wie bei ihr.
- Endfassung: „Geradeaus. … runde Bögen mit je einem senkrechten Pupillenstrich, symmetrisch.“ Augen erkennbar in Startbildschirmgröße (158 px), in 96 px nur noch als dunkle Flecken; die Brille sitzt „heruntergerutscht“, so ist ihre Zeichnung. Bleibt: rechter Bügel kürzer als linker (ihr Kopf sitzt gegen die Brille versetzt).

**Kalender, von Hand gesetzt:** Kasten mit vier verschieden geführten Kanten (nur die obere leicht gewölbt, die rechte mit einem Knick, untere und linke gerade), Ecken oben links und unten rechts knapp gerundet, oben rechts und unten links gerade, wie bei ihrem Kasten 584:2055. Laschen und Ringe wie zuvor. Kreis wie beim Kater (Radius 680, ein erster mit 612 ließ der Kastenecke keine Luft). Die Fassung mit gleichmäßigen Dellen: `varianten/kalender-B-themen-gleiche-dellen.svg`.

**Abgelegt (Maria: „sehr sweet“, anderer Zweck):** `varianten/kater-B-themen-schaut-nach-unten.svg`, der Kater ohne Augen und ohne Kreis.

**Prüfung:** `strichbreite.py` ignoriert gefüllte Flächen bei der Dickenmessung und meldet eine Lücke vor einer Linie nur noch als Hinweis (eine Pupille steht gewollt frei). Eine Feder 1,5 dp überall; im Kreis-Icon 1 dp = 21,2 (Kater) bzw. 23,2 (Kalender) Einheiten.

## Zweiter Blick ohne Vorwissen (2026-12-29, frischer Chat, nur das Blatt)

- Weg A: Glocke bis Lupe eine Hand; der Kater fällt heraus (Umriss nervöser, kürzere Richtungswechsel), der Kalender hat eckige Punkte und lange Laschen.
- Weg B: Kater sitzt besser (ruhiger Zug wie Glocke und Lupe), Kalender am besten der vier neuen; der W-Mund war die einzige spitze Form.
- Statusleiste: Katze erkennbar, Brille ohne Bügel wie zwei Augen; Linie passend bis einen Hauch zu dünn; Kalender wirkte durch die vollen Punkte schwerer als die Katze.
- Umgesetzt: Weg B mit dem Mund aus A, Bügel, kürzere Laschen, kleinere Punkte in der Mitteilung. Weg A unverändert, damit Maria ihren eigenen Pfad daneben sieht.

## Eigenes Urteil vor dem Zeigen (2026-12-29, 01:15)

Beide Wege sind dieselbe Familie wie die vier Nachbarn: dieselbe Feder, kein gerechnetes Rund, in 24 pt gleich schwer. Weg A ist ihre Linie, Weg B ist ruhiger und liest in der Statusleiste klarer als Sonnenbrille. Empfehlung: Weg B. Maria hat B gewählt (siehe oben).

## Zwei Fehler im Pfad selbst (2026-12-29, 00:15, Befund des Koordinators am Blatt)

- **Doppelt gezogenes Stück:** Kasten und Ringe von Weg B waren als Catmull-Rom-Kurve durch `Punkte + Punkte[:2]` geschlossen. Das zieht das erste Stück zweimal, mit zwei leicht verschiedenen Kurven, und die Linie war dort fast doppelt so dick (oben links am Kasten, am Anfang jedes Rings). Behoben: `smooth_closed()` läuft einmal herum, die Tangenten gehen über den Anfang hinweg, Schluss mit `Z`. Dieselbe Falle gab es am 2026-12-23 bei der Glocke (doppelt laufender Rand).
- **Angeschnittene Kurve:** Die viewBox kam aus einer von Hand gesetzten Box um die Stützpunkte; die Kurve bauchte links und rechts darüber hinaus, der Bildrand schnitt sie an, die Linie wirkte dort dünner. Behoben: Ausdehnung aus den Kurven selbst (`extent()`) plus halber Strich plus Luft.
- **Prüfung dazu:** `strichbreite.py` (siehe oben). Am alten Stand meldet sie beides (Kalender B: „ZU DICK über eine Strecke bei x 68–420“ und „ANGESCHNITTEN“), am neuen Stand ist alles gleichmäßig. Einzige Meldung noch: `kater-A-mitteilung.svg`, rechts, wo in ihrem Pfad das rechte Glas über eine Strecke auf der Kopflinie liegt. Weg A ist nicht gewählt und bleibt nur als Vergleich liegen, darum nicht geändert.
- Danach jedes Icon stark vergrößert angesehen (Blatt, Statusleiste bei dreifacher Dichte, Startbildschirm).

## Anschlüsse und Vorschau (2026-12-29, 01:00, zweiter Befund des Koordinators)

- **Bügel:** Das linke Bügelende lag im Glas (Knubbel), beide Bügel endeten genau auf der Kopflinie, die runde Kappe stand damit bis an deren Außenkante. Regel jetzt in `anschluss()`: ein Ende, das an einer anderen Linie liegt, wird auf deren Mittellinie gesetzt und um einen halben Strich zurückgezogen, so reicht die Kappe genau bis zur Mittellinie und nichts steht über. Je Fassung neu gerechnet, weil der halbe Strich je Fassung anders ist.
- **Laschen in der Mitteilung:** 45 Einheiten im Kasten sind bei 1,5 dp Feder nur ein halber Strich und wirkten als Knubbel unter der Kastenlinie; dort enden die Laschen jetzt an der Linie (Anschluss, nur das untere Ende). Im Startbildschirm laufen sie weiter in den Kasten wie beim Klartext-Kalender der App.
- **Glasschleifen:** Am Schluss jeder Schleife waren die Tangenten geklemmt, bei starker Vergrößerung eine Ecke; jetzt laufen sie um, der Steg geht aus der linken Schleife heraus und in die rechte hinein.
- **Prüfschritt erweitert:** `strichbreite.py` prüft aus den Pfaden auch Anschlüsse: Knubbel (Ende ragt 0,15 bis 1 Strich über eine Linie hinaus; mehr ist eine gewollte Kreuzung), Überstand (Ende auf der Mittellinie), Lücke (Kappe erreicht die Linie nicht). Am Stand davor meldete es vier Dateien, jetzt keine.
- **Vorschau Startbildschirm:** Das Blatt skalierte das Motiv auf 56/72 des Kreises, darum ragte es hinaus. Das Motiv ist 39 dp hoch im 72-dp-Kreis (66 dp sicher), es passt mit Luft. Die Vorschau zeichnet jetzt den sichtbaren Kreis mit Beschnitt und nimmt die Höhe aus `data-hoehe-dp`.

## Marias Pins am Morgen (2026-12-29, 09:33 bis 09:34, auf `2026-12-29_app-icons-linie-weg-b-kreis.png`)

Ihre Worte, je Pin: am linken Glas des dunklen Startbildschirm-Katers „hier bitte die linie unterbrechen“ und „Ohne diese Fläche“; an der linken Lasche des dunklen Kalenders „hier unterbrechen“; dazu „Du erinnerst Dich an die Regeln zum zeichnen, oder?“; an der Linienfassung (Vergleichsreihe) „Das ist besser“; an deren linker Körperlinie „braucht mehr ecken“; an deren Nasenlinie „nase“.

**Was ich falsch gemacht hatte:** Die gefüllten Gläser brachen die Regel „keine Flächen, alles Linie“, und an drei Stellen kreuzten Linien einander, statt dass die hintere an der vorderen endet (Lid und Glasring, Lasche und Kastenlinie, Kopflinie und rechtes Glas). Die Erlaubnis „im Kreis kann etwas schwarz oder weiß sein“ (23:40) hatte ich als Freibrief für Flächen gelesen; sie meinte den Grund im Kreis, nicht die Zeichnung.

**Umgesetzt:**
- **Augen vor den Gläsern (falsch, von Maria um 10:00 verworfen, siehe nächsten Abschnitt).** Ich hatte gelesen: Die Pupillen stehen in ihrer Zeichnung auf dem dunklen Glas und die Lidovale kreuzen den Glasrand, also liegen die Augen vorn. Jedes Auge ist jetzt ein geschlossenes Oval aus ihrer Lidform (etwa ein Drittel kleiner, Mitte auf der Oberkante des Glases, so reicht es ein Drittel ins Glas), der Glasring setzt im Auge aus, die Pupille ist ihr senkrechter Schlitz als kleine Fläche im Auge. Erster Versuch mit ihrem vollen Oval verschluckte fast das ganze Glas, die Brille war weg; zweiter Versuch mit dem Oval über dem Glas schwebte darüber.
- **Keine Füllung.** Die dunklen Gläser liegen in `varianten/kater-B-themen-glas-dunkel.svg`.
- **Nase.** Ihre Nasen-Mund-Form ist oben ein kleines breites Polster und darunter ein Steg bis zum Mund. Jetzt: Polster als kleines rundes Dreieck zwischen den Gläsern, Steg als Linie, Mund 44 tiefer, damit der Steg zu sehen ist.
- **Ecken in der Körperlinie.** `smooth_d_ecken()`: an gewählten Punkten knickt die Linie (Tangente null). Ecken an beiden Schultern, dem linken Wangenknochen, dem rechten Wangenknochen, beiden Ohrspitzen und dem linken Ohrgrund; links und rechts verschieden. Die Statusleistenfassung (abgenommen) bleibt unverändert.
- **Verdecktes endet an der vorderen Linie.** `verdeckt()`: eine Linie wird dicht abgetastet; was in einer vorderen Fläche liegt oder dessen Tinte eine vordere Linie überlappt (Mittellinien näher als ein Strich), fällt weg, und entlang des eigenen Laufs wird um einen Dreiviertelstrich weiter gekürzt, so bleibt eine sichtbare Lücke von einem Viertel- bis halben Strich. Reste kürzer als anderthalb Striche fallen weg. Angewendet auf: Glasring in den Augen, Kastenlinie an den Laschen, Kopflinie unter dem rechten Glas.
- **Rechts liegt das Glas auf der Kopflinie** (ihre Komposition). Seit die Wange dort durch die Ecke gerade läuft, lag der rechte Bügel ein Stück auf der Kopflinie (Messskript: „ZU DICK“). Jetzt setzt die Kopflinie unter dem rechten Glas aus, und der rechte Bügel entfällt, weil er kein Ziel mehr hätte; der linke bleibt.
- **Steg** 10 höher (495, 484), damit zwischen den Augen keine W-Form aus Steg und Glasresten entsteht.
- **Kalender:** die Kastenlinie setzt an beiden Laschen aus, die Lasche läuft durch. Stand davor: `varianten/kalender-B-themen-laschen-gekreuzt.svg`.
- Messskript grün (eine Lücke als Hinweis: das untere Laschenende steht jetzt frei im Kasten, gewollt). Vorschau-Prüfung grün. Blatt `2026-12-29_app-icons-linie-weg-b-linie.png`.

## Marias Urteil und ihre roten Linien (2026-12-29, 10:00 bis 10:01, auf `2026-12-29_app-icons-linie-weg-b-linie.png`)

Maria, 10:00: „Nein, nicht die Brille unterbrechen. Das widerspricht der Herangehensweise. Prüfe inwiefern.“ Auf „wie konnte das passieren?“ (10:01) und die Antwort, dass die Prüfung nur sauber endende Linien misst und nicht, was vorn liegt: „korrigieren / doku ergänzen“. Um 10:01 hat sie in Rot auf die Zelle „Kater, dunkel“ gezeichnet, wie es sein soll.

**Inwiefern es der Herangehensweise widersprach:** Die Regel heißt „Verdecktes endet an der vorderen Linie“. Vorn und hinten sind eine Eigenschaft der Dinge, nicht der Farben in der Vorlage: Eine Brille sitzt vor dem Gesicht, also läuft ihre Linie durch, und Augen und Kopflinie enden an ihr. Auf dem Blatt vom Morgen war es umgekehrt: Die Augen lagen als Ovale vor den Gläsern, der Glasring setzte im Auge aus. Ich hatte die Pupillen, die in ihrer farbigen Zeichnung auf dem dunklen Glas gemalt sind, als „Auge vor dem Glas“ gelesen; sie sind aber durch das Glas gesehen. Dieselbe Brille läuft in der abgenommenen Statusleistenfassung durch.

**Wie es passieren konnte:** Die Prüfung vor dem Zeigen (`strichbreite.py`) misst Strichbreite und Anschlüsse, also ob Linien sauber enden. Welche Linie durchlaufen muss und welche endet, stand nirgends als Angabe, nur als Regel im Kopf, und die Regel hatte ich an dieser Stelle verkehrt herum angewendet. Dazu Regel 12 aus `Lernen_und_Pruefen.md`: Die Lücke in der Vorlage (wo liegt das Auge?) wurde mit einer Deutung gefüllt und wie Wissen behandelt, statt zu stutzen.

**Korrigiert:**
- **Reihenfolge vorn/hinten steht im Werkzeug.** Je Icon eine Liste `ebenen` von vorn nach hinten, aus ihrer Zeichnung gelesen: Kater: Kreis (Rahmen) · Brille (Gläser mit Steg, Bügel; deckt) · Augen · Nase und Mund · Kopf. Kalender: Kreis · Laschen · Punkte · Kasten. Wer die Reihenfolge ändert, ändert die Liste, nicht die Prüfung.
- **Neue Prüfung `ebenen_pruefen()`** läuft beim Erzeugen und schreibt bei Rot keine SVG (Sperre statt Vorsatz). Sie meldet UNTERBROCHEN, wenn ein Ding mit fester Strichzahl aus mehr Stücken besteht als vorgesehen; LÄUFT DURCH, wenn ein hinteres Ding durch den Strich eines vorderen läuft (Mittellinien näher als 0,35 Strich, abseits der eigenen Enden, denn Enden dürfen anschließen); LIEGT IN, wenn ein hinteres Ding in einer deckenden vorderen Form liegt; BERÜHRT, wenn eine Füllform hinter einem Ding dessen Linie berührt. **Selbsttest am Blatt vom Morgen:** die Fassung 3395a7d2 wird bei jedem Lauf nachgebaut und muss durchfallen („Brille UNTERBROCHEN: 3 Stücke statt 1; Augen LIEGT IN Brille“), sonst bricht das Skript ab.
- **Ihre roten Linien als Vorlage.** `scripts/app-icon-linie/rot-lesen.py` liest die roten Pixel aus dem Blatt, fittet den gezeichneten Kreis der Zelle und rechnet damit in den Rahmen des Katers um; Ergebnis `maria-rot-2026-12-29.json`. Gelesen: Gläser zwei geschlossene Formen ohne Unterbrechung, oben flacher, unten rund, im Mittel 4 Einheiten neben der gezeichneten Glaslinie (die Gläser bleiben also, wie sie waren); Augen nur ein Bogen über jedem Glas, beide Enden auf dem Glasrand, unten offen; Pupillen kurze senkrechte Schlitze über dem Glasrand; Nase ein flacher Strich mit kurzen Enden nach unten und ein gerader Steg zum Mund; Mund wie bisher.
- **Erster Versuch (10:20, nicht gezeigt) und Befund des Koordinators (10:15, groß neben ihrem Original, `2026-12-29_vergleich-gesicht-gross.png` im Projektordner):** Mund war noch die alte Wellenform, Nase mit eingerollten Enden, die Bögen breite Dächer mit Ecken (wirkten wie Augenbrauen), die Pupille klebte rechts am Bogen und schwebte links als Raute, und der rote Abgleich zeigte bei Nase und Mund einen Zickzack, weil ich das Zeilenprofil als Linie gezeichnet hatte: **Der Abgleich bewies dort nichts, weil die ausgelesene Vorlage selbst falsch war.** Lehre: Ein Abgleich gilt erst, wenn die ausgelesene Vorlage stimmt, also zuerst die gelesenen Linien groß neben das Original legen und ansehen, dann erst zeichnen.
- **Neu gelesen:** `rot-lesen.py` macht aus dem Zeilenprofil ihre drei Striche: Nasenstrich (breite Zeilen oben) mit kurzen Enden nach unten (schmale Randstücke darunter), Steg (schmale Stücke in der Mitte), Mund (äußere Ränder der unteren Zeilen, Tiefpunkt in der letzten Zeile). Gläser, Bögen und Pupillen wie zuvor.
- **Gezeichnet (10:35):** Gläser und Steg ein durchlaufender Strich (ihre roten Gläser liegen im Mittel 4 Einheiten daneben). Auge: eine hohe, runde Kuppel über jedem Glas, Seiten fast senkrecht auf den Glasrand, beide gleich hoch, Breite und Lage aus ihren Punkten (`kuppel()`), Enden angeschlossen (Kappe bis zur Mittellinie des Glases). Scheitel etwas höher als ihre 358/373, so tief wie die freie Pupille zulässt: Der Koordinator riet, lieber den Bogen höher zu setzen als die Pupille kleiner. Pupille: ein kurzer senkrechter Strich in der Feder (18 lang), mittig zwischen Innenkante des Bogens und Oberkante des Glases, mit mindestens 0,3 Strich Luft nach beiden Seiten (das Skript bricht sonst ab); keine Fläche mehr, nirgends. Nase: ihr flacher Strich mit kurzen, geraden Enden nach unten (Ecken), Steg bis zum Mund (Anschluss oben und unten). Mund: ein einziger flacher Bogen aus ihren Punkten, tiefster Punkt unter dem Steg, Enden leicht nach oben. Kopflinie setzt unter dem rechten Glas aus wie zuvor, Ecken wie zuvor.
- **Zweiter Befund des Koordinators (10:20, am Gesicht groß):** Beide Kuppeln hatten rechts oben eine Beule mit Knick und wirkten hoch aufgesetzt; der rote Abgleich der Bögen hatte keine Seiten (Lesen nach Spalten verschluckt die fast senkrechten Seiten); die Mundenden standen als senkrechte Haken hoch (mit dem Steg ein Anker), weil die Randpunkte der Zeilen am Ende der dicken Stiftlinie senkrecht übereinanderlagen; die Nasenecken waren maschinell rechtwinklig; die rote Mundlinie hatte rechts einen Sprung. **Korrigiert (10:50):** Bogen als halbe Ellipse aus neun Punkten nach dem Winkel, ohne Knick, Seiten unten fast senkrecht; Scheitel so tief, wie die freie Pupille (18 lang, 0,3 Strich Luft) zulässt, beide gleich; `rot-lesen.py` liest den Bogen nach dem Winkel um die Basis (Seiten kommen mit) und den Mund aus den Mitten der äußeren Stücke, ohne die Kappenzeile oben, nach dem Winkel geordnet; Mund mit flach auslaufenden Enden; Nasenstrich leicht gewölbt und weich in die Enden übergehend (sieben Punkte statt Ecken).
- **Abgleich, groß, selbst angesehen:** auf dem Blatt die neue Fassung mit ihren roten Linien darüber (520 px) neben ihrer Zeichnung in derselben Größe, daneben 60 dp und Startbildschirm (`pruefung/kater-B-themen-rot.svg`, `pruefung/maria-rot-2026-12-29.png`). Gläser decken sich; die Kuppeln sitzen auf ihren Bögen und reichen höher (gewollt, siehe oben); Pupillen frei im Auge; Nase, Steg und Mund liegen auf ihren drei Strichen. Bei 48, 60 und 72 dp: Kater mit runder Brille, schaut geradeaus, die Augen lesen als Kuppeln mit Punkt; bei 48 dp verschmelzen Kuppel und Punkt fast.
- Messskript grün (Hinweise: die freien Enden des Nasenstrichs und des unteren Laschenendes, gewollt), Kreisprüfung grün, Ebenenprüfung grün, Vorschau-Prüfung grün. Blatt `2026-12-29_app-icons-linie-weg-b-brille.png`.
- **Regel für die Doku (an „Zeichenverfahren je Projekt aufarbeiten“ gegeben):** Vor dem ersten Strich die Reihenfolge vorn/hinten je Ding aus der Vorlage aufschreiben (als Angabe im Werkzeug, nicht im Kopf); vorn läuft durch, hinten endet mit Lücke; die Prüfung vor dem Zeigen schlägt an, wenn ein vorderes Ding unterbrochen ist oder ein hinteres durch ein vorderes läuft; dazu ein Abgleich übereinander mit der Vorlage, selbst angesehen.

## Gerade Seite am Kreis (2026-12-29, 00:55, dritter Befund des Koordinators)

- **Befund:** In der Startbildschirm-Vorschau wirkte der gezeichnete Kreis des Kalenders rechts senkrecht abgeschnitten, hell wie dunkel. Vermutung: viewBox zu eng oder Beschnitt in der Vorschau.
- **Ursache:** nicht die Vorschau und nicht die viewBox (keine Tinte am Bildrand, die Tinte endet gut 5 dp vor dem sichtbaren Kreis), sondern der Kreis selbst. Er bestand aus 9 Punkten mit je eigenem Radius bis 2 %. Wo ein tiefer Punkt zwischen zwei hohen lag, war die Wölbung dort fast null, daneben besonders eng; das Auge liest eine flache Strecke neben einer engen als gerade Seite. In der 1000-px-Datei genauso, also ein Fehler im Pfad, in der Vorschau nur zuerst gesehen.
- **Neu gezogen:** 16 Punkte auf einem Radius, der langsam um den Kreis herum schwankt (zweite, dritte und vierte Welle: leicht oval, leicht dreieckig, kaum merklich viereckig; Lage je Icon anders). Nachbarpunkte weichen kaum voneinander ab, so gibt es nirgends eine gerade Seite und trotzdem keinen gerechneten Kreis. Kater und Kalender je neu.
- **Prüfung dazu, in `linie.py` (`kreis_pruefen`):** Krümmungsradius entlang der Kurve, dicht abgetastet. Maßstab: flachste zu engster Stelle höchstens 1,7. Der alte Kreis lag bei 1,85 (0,68 bis 1,26 des mittleren Radius), der neue bei 1,5 (0,77 bis 1,18). Die Zahl ist ein Hilfsmittel; was zählt, ist der Blick auf den Kreis in Zielgröße.
- **Prüfung der Vorschau, in `blatt-b.mjs` und `vorschau-pruefen.py`:** Jede 72-dp-Kreiszelle muss ihre volle Größe haben (Flex darf sie nicht schrumpfen) und das Motiv ganz darin liegen; `python3 vorschau-pruefen.py <blatt.png>` liest die Zellen aus `<blatt.png>.zellen.json` und prüft im Bild, dass innerhalb von 2,5 dp vor dem Kreisrand keine Tinte liegt. Ergebnis: Tinte endet 5 dp vor dem Rand.
- **Blatt:** Der Vergleich „Hals endet frei“ ist vom Blatt genommen (Koordinator), die Datei bleibt in `varianten/`.
- **Hinweis des Einbau-Threads (29.12., 00:55):** Auf runden Launchern liegt der gezeichnete Kreis (60 dp) 6 dp innerhalb der runden Maske (72 dp): ein Ring im Ring. Das ist Marias Wunsch („in erster Linie einen gezeichneten Kreis“), sie soll es auf der Einbau-Vorschau sehen.

## Eine Feder überall (2026-12-28, 23:10, nach Marias Urteil)

Geändert: Mitteilung von 1,25 auf 1,5 dp; Füllungen raus, Kalenderpunkte der Mitteilung als Tupfer (kürzester Strich mit runden Enden, Durchmesser = Feder). Geprüft: Statusleiste bei drei Dichten (`2026-12-29_statusleiste-eine-feder-*.png`): Punkte bleiben getrennt, Kater und Kalender gleich schwer; Startbildschirm 48 und 58 dp auf dem Blatt (`2026-12-29_app-icons-linie-eine-feder.png`). Die erlaubte Abweichung (etwas größer, detaillierter, länglich) ist nicht genutzt: Weg B hält bei 37 dp Motiv jede Linie mit Luft, mehr Details würden bei 20 dp zulaufen.
