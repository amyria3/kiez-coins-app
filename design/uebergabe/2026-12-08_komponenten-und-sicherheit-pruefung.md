# Bestandsaufnahme: Konsistenz der Komponenten und Sicherheit

Stand 08.12.2026, `kiez-coins-app` main bei `891a1ea` (nach #908, #909, #910). **Nur Bestandsaufnahme, nichts geändert.** Daria entscheidet, was angefasst wird.

Maßstab: **Für eine Funktion gibt es genau ein Bauteil**, nichts wird nachgebaut, bestehende Bauteile bekommen bei Bedarf eine Variante (auch auf kiezcoins.de). Dazu Knopf 52 hoch, 320 übereinander, Abstände 16 / 20 / 32 / 40, Sichtbarkeitstexte nur aus `src/data/privacy.ts`.

Geprüft: 436 Dateien in `src/`, `scripts/site/` (Quelle der Webseite), `api/`, `supabase/migrations/` (181 Dateien), `npm audit`, Supabase-Sicherheitsberater (live, 07.12.2026, 23:59).

## Was gut steht

- **Privatheits-Optionen:** alle Schalter zur Sichtbarkeit laufen über `PrivacyOption`, Stufen und Hinweise kommen aus `privacy.ts` (`VISIBILITY_LABELS` leitet sich von `LEVEL_WORD` ab).
- **Einstellungsseiten:** 11 Seiten in `SettingsSections`, 35-mal `FieldGroup`, Schalterzeilen mit `SWITCH_ROW_PADDING`.
- **Abstände:** nur 30 feste Zahlen statt `space[…]` in der ganzen App, fast alle begründet.
- **Menüs:** Einträge kommen aus `data/actions.ts`, Stepper ist eins (`EdensteinStepper` nutzt `Stepper`), Zuschneiden ist eins (`AvatarCropper` ist nur noch ein Verweis auf `PhotoCropper`).
- **Datenbank:** 210 Funktionen mit `security definer`, alle mit festem `search_path`; jede Tabelle hat RLS.

## 1. Doppelte oder nachgebaute Bauteile

### Hoch

- **Drei Suchfelder:** `ShowcaseSearchField` im Feed, ein eigenes Feld mit `TextInput` in `src/components/ShareDialog.tsx:389` („Freunde suchen“) und `TextField label="Suchen"` in `src/components/showcase/InviteToGroup.tsx:68` und `src/app/texts.tsx:202`. **Vorschlag:** ein allgemeines `SearchField` aus `ShowcaseSearchField` machen und an allen vier Stellen nutzen (auch die Webseite liest dann dessen Werte).
- **Schalterzeile viermal nachgebaut:** `SettingRow` in `src/components/CalendarSettings.tsx:559`, eigene Zeilen mit `Toggle` in `src/components/CrosspostSwitches.tsx:358`, `src/components/compose/CrosspostRow.tsx:118`, `src/components/CrosspostDialog.tsx:97` und `src/components/FeatureSwitches.tsx:171–238`. Unterschied zu `SwitchRow` ist nur die antippbare Beschriftung. **Vorschlag:** `SwitchRow` um `onLabelPress` erweitern und die Nachbauten ersetzen.
- **System-Rückfragen sehen je Gerät anders aus:** 129 Aufrufe von `Alert.alert` in 63 Dateien. Im Web zeigt `WebAlert` den App-`Dialog`, auf iPhone und Android erscheint der System-Dialog. **Vorschlag:** `Alert.alert` überall auf den App-`Dialog` umleiten, damit Web, iPhone und Android gleich aussehen (Frage an Daria, ob die System-Optik auf dem Handy gewollt ist).
- **Zwei Eingabezeilen mit Senden:** Chat `src/components/ChatThreadView.tsx:184` (runder gefüllter Knopf 40, matt 0,35) und Kommentare `src/components/Comments.tsx:289` (`IconButton` „submit“). **Vorschlag:** ein `Composer` mit Variante Chat/Kommentar, gleicher Senden-Knopf, gleiche Regel für den inaktiven Zustand.

### Mittel

- **Drei Ortsfelder:** `src/components/PlaceField.tsx` (Vorschläge beim Tippen), `src/components/showcase/PlaceField.tsx:32` und `src/components/compose/GroupPlaceField.tsx:64` (je `TextField` mit eigenem „Aktuellen Ort einsetzen“). Gleicher Dateiname zweimal. **Vorschlag:** ein `PlaceField` mit Varianten (Vorschläge, aktueller Ort).
- **Häkchen-Auswahl nachgebaut:** `src/components/ShareDialog.tsx:404` baut Kästchen (22) und Zeile selbst statt `CheckOption` (Kästchen 20, `Form.tsx:584`). **Vorschlag:** `CheckOption` mit Avatar-Variante nutzen.
- **Status „Verbunden“ zweimal kopiert:** grüner Punkt plus Chip in `src/components/CalendarSettings.tsx:594` und `src/components/CrosspostSwitches.tsx:499`, Stil per Kommentar „wie in CrosspostSwitches“ übernommen. **Vorschlag:** ein `StatusRow` in `Content.tsx`.
- **Eigener Dialog für die Umfrage:** `src/components/SurveyOverlay.tsx:119` baut Unschärfe, Karte und Knöpfe selbst. **Vorschlag:** `Dialog` mit Inhalt nutzen.
- **Eigene Reiter Tag/Monat:** `src/components/routine/monthWide.tsx:169` baut eine Tab-Leiste mit Unterstrich. **Vorschlag:** Switch (`Segments`) in klein, oder `Dropdown`, damit es nur eine Umschaltleiste gibt.
- **Teilen hat zwei Muster:** Posts teilen über `ShareDialog` (Dialog), Visitenkarte und Einladen über den Fan (`CardActions`, `InviteFan`). **Vorschlag:** Frage an Daria, ob Posts auch als Fan teilen sollen.
- **Eigene Auswahl-Chips im Text-Editor:** Schriftwahl `src/components/TextSheets.tsx:507` (Höhe 36) und Ausrichtung `:676` statt `Chip selected`. **Vorschlag:** `Chip` um eine Variante für Blätter erweitern (Schriftfarbe `sheet.ink`).
- **Zwei Pillen-Bauteile:** `Pill` (gezeichnete Form im Kiez-Look) und `Chip` in `Form.tsx:218` (glatt). Bekannt offen seit 01.12. **Vorschlag:** `Chip` als Variante von `Pill`.

### Niedrig

- **Eigene Knöpfe und Felder auf der Fehlerseite:** `src/components/ErrorScreen.tsx:185, 199–225`, begründet im Code („muss stehen, wenn Store, Texte oder Bereiche abgestürzt sind“). **Vorschlag:** so lassen, aber Höhe 52 und die Werte von `Button` übernehmen (heute Polster 12, Ecke `radius.md`).
- **Eigenes Feld bei Vorher/Nachher:** `src/components/compose/BeforeAfterForm.tsx:83–89` baut Rahmen und Fokus selbst. **Vorschlag:** `TextField` mit Zeichenzähler-Variante.
- **Zwei Bildbetrachter:** Vollbild im Kommentar `src/components/Comments.tsx:152` und „Foto groß ansehen“ in `src/components/Screen.tsx:494`. **Vorschlag:** einer für beide.
- **Menü direkt statt über `ActionMenu`:** `src/app/challenge/[id]/index.tsx:376` öffnet `FloatingMenu` selbst. **Vorschlag:** über `ActionSet` laufen lassen, wie in `ActionMenu.tsx` vorgesehen.
- **Name „Switch“ doppelt belegt:** `ShowcaseSwitch` ist die Pillenreihe Folgen/Teilen, `VeryPrivateSwitch` eine Schalterzeile; bei Daria heißt „Switch“ nur die Leiste oben. **Vorschlag:** umbenennen in `ShowcaseActions` und `VeryPrivateToggle`.

## 2. Texte zur Sichtbarkeit außerhalb von `privacy.ts`

- **Hinweis beim Posten:** `src/components/AudienceHint.tsx:19–24` hat eigenen Wortlaut („sehen alle Gruppenmitglieder“, „Too much Publicity?“), ohne Gruppennamen und im Muster „Nur …“. **Vorschlag:** als `AUDIENCE` nach `privacy.ts`, im Muster „Sichtbar …“ und mit Namen der Gruppe.
- **„Nur für Dich sichtbar“ (alte Satzstellung):** `src/app/manage.tsx:603, 810`, `src/app/challenge/[id]/index.tsx:651–652`. **Vorschlag:** „Sichtbar nur für Dich“ aus `privacy.ts`.
- **„Öffentlich sichtbar.“ als Fragment:** `src/app/onboarding/handle.tsx:95`, `src/app/onboarding/no-email.tsx:85`. **Vorschlag:** ganzer Satz aus `privacy.ts`, etwa „Alle in KiezCoins sehen Deinen Decknamen.“
- **Gruppe ohne Namen:** `src/app/groups/[id]/index.tsx:214–215, 340` („für alle in der Gruppe sichtbar“). **Vorschlag:** `SHOW_FOR_GROUP` mit Namen.
- **Stufe als festes Wort:** `src/app/schaufenster/[id]/visitenkarte.tsx:131` schreibt „Demokratisch“ in den Satz. **Vorschlag:** `LEVEL_WORD.public` einsetzen und die Stufe als Link zur Einstellung (Regel vom 07.12.).
- **„Nicht öffentlich“ als Status:** `src/app/visitenkarten/index.tsx:37, 138`, `src/components/ShowcaseShare.tsx:26` („öffentlich und online“). **Vorschlag:** Wörter aus `LEVEL_WORD` bzw. `REACH`, damit „öffentlich“ nur für „alle im Web“ steht.
- **Altes Modell in Kommentaren und Code:** `src/components/compose/GroupPlaceField.tsx:24` prüft „Sichtbarkeit Alle und online“. **Vorschlag:** gegen das Regeldokument prüfen (Gruppe hat nur „Etwas exklusiver“ und „Konspirativ“).
- **Rechtstexte:** `src/data/legal.ts:143–146, 233` („Schaufenster sind öffentlich“) kennen die drei Stufen noch nicht. **Vorschlag:** an `privacy.ts` angleichen, rechtlich gegenlesen lassen.

## 3. Maße gegen die Regeln

- **Höhe 52 hat kein Token:** steht dreimal als Zahl in `src/components/Button.tsx:230–240`, dazu `Rows.tsx:247`, `NavigationBar.tsx:163`, `GroupCard.tsx:584`. **Vorschlag:** `size.control = 52` in `tokens.ts`.
- **Felder und Zeilen in drei Höhen:** `TextField` 44 (`Form.tsx:958`), `RadioOption` 48 (`Form.tsx:1024`), Suchfeld 44 (`ShowcaseSearch.tsx:136`), Knopf 52. **Vorschlag:** Frage an Daria, ob Felder und Auswahlzeilen auch 52 hoch werden.
- **Inaktiv in sieben Stufen:** Deckkraft 0,3 bis 0,6 (`Button.tsx:270` 0,5; `Form.tsx:947` 0,45; `Stepper.tsx:68` 0,4; `ChatThreadView.tsx:307` 0,35; `TabBar.tsx:691` 0,55; `ActionMenu.tsx:191` 0,6; `routine/styles.ts:317` 0,3). Darias Regel: „90 % matter“. **Vorschlag:** ein Token `opacity.disabled`, Wert mit Aufnahmen hell/dunkel festlegen.
- **Suchfeld setzt eigenen Rand:** `src/components/ShowcaseSearch.tsx:137–139` (`marginHorizontal: 16`, `marginTop`). Bauteile folgen ihrem Container (Flex-Regel). **Vorschlag:** Rand an die Seite geben.
- **Kleine Überschrift auf Einstellungsseiten:** `src/app/account/look.tsx:43` (`SectionLabel`), `src/components/BadgeSettings.tsx:28–67` (`FieldGroup` ohne `heading`). **Vorschlag:** `FieldGroup heading` wie überall.
- **Einstellungen ohne Rahmen:** Kalender (`CalendarSettings`) und Weiterposten (`CrosspostSwitches`) stehen nicht in `SettingsSections`, Abstände kommen von `list: { gap: 8 }`. **Vorschlag:** auf `SettingsSections`/`FieldGroup` umstellen.
- **Knopfspalten:** Abstand 8 fast überall (wie `ActionBar`), Ausnahme `src/app/user/[id]/index.tsx:271` mit 20. **Vorschlag:** prüfen, ob gewollt.

## 4. Webseite kiezcoins.de (`scripts/site/`)

- **Nur das Suchfeld liest Werte aus `tokens.ts`:** `seite.css` hat 37 feste Farbwerte und keine `--kc`-Variablen außer `--suchfeld-*`. **Vorschlag:** Knopf, Fan und Pille wie das Suchfeld an Tokens anbinden.
- **Knöpfe in vier Höhen, keine 52:** `.card .button` 48 (`seite.css:601`), `.play-pille .primaer` 44 (`:1134`), `.testen-fan` Zeilen 48 (`:1156`), `.b-knopf` 44 (`betriebe.css:96`). **Vorschlag:** eine Klasse `.knopf` mit 52 und Varianten. Der Klick-Prototyp (`.p-*`) ist bewusst verkleinert und bleibt außen vor.
- **Veraltete Build-Ausgabe im Repo:** `website/` ist eingecheckt, letzter Stand #876, weicht von `scripts/site/` ab; Vercel baut ohnehin neu. **Vorschlag:** `website/` aus Git nehmen und in `.gitignore`, damit niemand die falsche Datei ändert.

## 5. Sicherheit

### Mittel

- **Testkonten haben alle Rechte:** Anonyme Anmeldung ist an (`src/data/auth.tsx:400`), Testkonten zählen in RLS als `authenticated`. Sie können chatten, posten, Gruppen beitreten, melden (Berater: 56 Tabellen). Nur Finanzen und Abzeichen schließen `is_test` aus. **Vorschlag:** Frage an Daria, was Testkonten dürfen sollen; danach Policies um `not is_test` ergänzen.
- **Zähler ohne Bremse für Gäste:** `like_event` (`supabase/migrations/20261110000500_termin_herzen.sql:18`) zählt ohne Konto beliebig oft hoch, ebenso `count_showcase_visit`. **Vorschlag:** Herzen von Gästen pro Gerät/Tag begrenzen oder nur angemeldet erlauben.
- **Schutz vor geleakten Passwörtern aus:** Supabase prüft Passwörter nicht gegen HaveIBeenPwned. **Vorschlag:** in Supabase unter Authentication › Passwords einschalten (braucht ggf. den Pro-Plan).

### Niedrig

- **42 Funktionen für Gäste aufrufbar:** fast alle gewollt (öffentliche Schaufenster, Karten, Tester, FAQ, Notaus). Darunter Trigger-Funktionen (`push_on_*`, `add_comment_mentions`, `sync_post_mentions`, `pgaudit_*`), die über die API nichts tun, aber gelistet sind. **Vorschlag:** `execute` für Trigger-Funktionen von `anon` und `authenticated` entziehen, damit die Liste nur Gewolltes zeigt.
- **Deckname prüfbar ohne Konto:** `login_email_for_handle` und `handle_taken` verraten, ob ein Deckname existiert (die Mail nur bei Konten ohne Mail). Für die Anmeldung nötig. **Vorschlag:** so lassen.
- **`pgaudit` im Schema `public`.** **Vorschlag:** bei Gelegenheit nach `extensions` verschieben.
- **18 Tabellen mit RLS, aber ohne Policy** (nur über Funktionen erreichbar, z. B. `card_share_links`, `play_testers`, `faq_fragen`): gewollt. **Vorschlag:** so lassen.
- **Links auf der Visitenkarte im Web:** `api/s.mjs:1162` erlaubt `http://`, sonst überall nur `https://`. **Vorschlag:** einheitlich `https://`.
- **Pakete (`npm audit`):** unverändert seit 02.12. 6 mittlere Warnungen: `satori` unter `@vercel/og` (bleibt auf 0.8.6, 1.0.3 stürzt ab), `minimatch` unter `@expo/fingerprint` (wartet auf Expo). **Vorschlag:** nichts tun, beim nächsten Expo-Upgrade prüfen.
- **Geprüft und in Ordnung:** keine Schlüssel im Repo außer dem öffentlichen Firebase-Schlüssel in `google-services.json`; Links in der App über `safeUrl`; HTML in `api/` überall mit `esc()`; CSP für Web-App und Webseite gesetzt.

## Vorschlag für die Reihenfolge

1. **Schalterzeile** (eine `SwitchRow` mit `onLabelPress`): fünf Stellen, sichtbar auf Kalender und Weiterposten, klein.
2. **Ein Suchfeld** für App und Webseite.
3. **Sichtbarkeitstexte** aus Abschnitt 2 nach `privacy.ts`.
4. **Tokens** für Höhe 52 und inaktiv.
5. **Testkonten-Rechte**, nach Darias Entscheidung.
