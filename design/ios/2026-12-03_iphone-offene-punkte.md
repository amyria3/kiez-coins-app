# iPhone (TestFlight Build 11): offene Punkte, Stand 03.12.2026, 15:30

Übergabe für die nächste Sitzung, egal welche KI. Erledigt ist, was gemergt ist; alles darunter ist offen.

## Erledigt
- #858: Startbildschirm endet sicher (Sicherheitsuhr, `pointerEvents none`), Krabben-Hinweise ohne `flex: 1` auf Text.
- #859: Flackern im Feed behoben. Kopf, Suchfeld und Stories messen ihre Höhe mit `flexShrink: 0`, `keepHeight` ignoriert 0. Im Simulator bestätigt.
- #860: Icon im Knopf (z. B. „Einladen •••“) hing auf iOS unter der Zeile. `IconSlot` in `src/components/Button.tsx` nimmt jetzt mit negativen Rändern die Höhe weg statt mit einem 0-hohen Rahmen. Auf dem Gerät noch nicht geprüft.
- Scrollen „geht nicht“: nur der Simulator. Mit gedrückter Maustaste scrollt die App.

## Offen
1. **Uhrzeit und Batterie weiß auf hellem Grund.** Ursache sehr wahrscheinlich `"userInterfaceStyle": "dark"` in `app.json` (Zeile 16): iOS stellt die App auf dunkel. Lösung: `"automatic"`. Nativ, ändert den Fingerprint, danach erreichen Updates Build 11 und die Android-Testversion nicht mehr. **Entscheidung Daria (03.12.): erst mit dem nächsten Build mergen.**
2. **Untere Leiste (Nav) in Klartext verrutscht.** Mono sieht laut Daria richtig aus. Bilder: Kalender und Menü sitzen am Rand der Leiste, Abstände ungleich, Marker (`groupMarker`, `markGroup` in `src/components/TabBar.tsx`) sitzt neben dem Icon. Vermutung, ungeprüft: Die Raumregel (`useNavRoom`, `onRowLayout`, Messchips) misst auf iOS anders als im Browser, `spread` wird zu groß, die Reihe ist breiter als die Leiste. Zum Prüfen im Simulator `plain`, `roomCache`, `spread` loggen.
3. **Zurück-Weg (Darias Regel, 03.12.):** Auf Haupt-Tabs (z. B. „Dein Konto“ über das Menü) kein Zurück-Pfeil. Auf Unterseiten neben dem Pfeil „Zurück zu …“ mit Namen, wo Platz ist (z. B. „Deine Visitenkarte“). Auf „Was Du so machst“ fehlte der Pfeil ganz. `SubScreen` hat dafür schon `backLabel`.
4. **Hauptknopf auf dem Willkommensbildschirm ohne dunkle Fläche** („Anheuern oder Einloggen“). Die Fläche zeichnet `HandShape` (Svg, `absoluteFill`) in `Button.tsx`, nach `onLayout`. Andere Knöpfe haben sie.
5. **Willkommen:** Unter „Ahoi“ war nur die erste Textzeile zu sehen; vielleicht liegt die ActionBar darüber. Ungeprüft.

## Simulator auf Darias Mac
```
cd ~/CODE/kiez-coins-app-sim
git stash && git pull
npx expo run:ios --configuration Release
```
Schon installiert öffnen: `open -a Simulator` und `xcrun simctl launch booted de.kiezcoins.app`. Scrollen mit gedrückter Maustaste. Nicht „Ohne Anmeldung testen“ nutzen (legt Konten in der Produktion an).

## Regeln für Änderungen
Nur JS-Änderungen gehen als Update (Workflow `android.yml`, Kanal production). Vor jedem Merge die Web-App prüfen: Layout darf sich dort nicht ändern.

## Nachtrag 03.12.2026, 16 Uhr
- #862 (gemergt): `userInterfaceStyle` automatic, iOS `Appearance.setColorScheme` nach Look, Nav-Abstände nach tatsächlichen Plätzen gezählt. Build 12 (Store-Build-Lauf 47128949825) enthält das.
- Uhrzeit blieb im Simulator (iOS 26.5) trotzdem weiß. #865 (gemergt): `UIViewControllerBasedStatusBarAppearance: true`, `statusBarStyle` in den `screenOptions` des Stacks, `expo-status-bar` nur noch Android/Web. Ungeprüft, braucht Build 13. Vorher im Simulator prüfen.
- Nav Klartext auf „Dein Konto“ (Simulator, mit #862): Vor dem Menü fehlt der Abstand (≈ 0 statt ≈ 29 pt), die übrigen stimmen, keine Namen. Ursache offen. Ansatz: in `TabBar.tsx` `barGap`, `spread`, `gaps`, `plain` und die Breiten von Chat und Menü loggen.

## Stand 22.12.2026: alle Punkte erledigt
Geprüft im Release-Build von main (30f1d59) im Simulator, iPhone 17 Pro, iOS 26.5. Ausschnitte ohne persönliche Angaben in `design/ios/2026-12-22_simulator/`.
1. Uhrzeit und Batterie: behoben (#862, #865). Hell dunkel, dunkel hell, je nach Look.
2. Untere Leiste in Klartext: behoben (#868, #870). Gleiche Abstände auf „Dein Konto“, auch vor dem Menü; Marker richtig, Mono ebenso.
3. Zurück-Weg: behoben (#1052, Regel „Überall mit Namen“ vom 21.12.2026). „Was Du so machst“ ist Haupt-Reiter in der Leiste und hat darum keinen Pfeil.
4. Hauptknopf auf dem Willkommensbildschirm: behoben (Svg mit `key` nach Größe). `welcome.png`.
5. Text unter „Ahoi.“: behoben (kleine Fassung, wenn der Inhalt nicht passt). `welcome.png`.

Neu gefunden und behoben: Nach einem Wechsel des Looks blieb die Schrift von Stilen aus `text` bis zum Neustart auf dem alten Look (Auswahlzeilen auf „Look“). `text` und `photoTag` bekommen beim Wechsel neue Objekte je Eintrag (`refillEntries`, src/theme/refill.ts). `look_vorher_nach_wechsel.png`, `look_nachher_nach_wechsel.png`.
Nicht nachstellbar: Suchfeld im Feed in Mono angeschnitten (`feed_mono_oben_vorher.png`). Das Bild entstand mitten im Ausblenden des Kopfs; in mehreren Versuchen zog das Feld vollständig auf.
