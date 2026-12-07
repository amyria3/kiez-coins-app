# KiezCoins: Bestandsaufnahme Sicherheit und Komponenten

**Stand:** 08.12.2026, 0:20 · Repo `amyria3/kiez-coins-app` auf `main` (891a1ea) · Supabase-Projekt `aqxzxpxrshizlaqyjplw`
**Nur Bestandsaufnahme:** nichts geändert, kein PR, keine Migration. Zahlen zu Daten sind gezählt, nicht gelesen.

---

## Befunde nach Risiko

### Hoch

1. **Notaus-Pfade über Kreuz** · Tabelle `notaus`
   - `public_person_card_open` (die offene Karte unter `/karte/<name>`, mit Mail und Telefon) steht nur bei **teilen_links**, nicht bei **visitenkarte_oeffentlich**.
   - `public_team_card` (24-Stunden-Link, zeigt **alle** Angaben, auch ausgeblendete) steht nur bei **visitenkarte_oeffentlich**, nicht bei **teilen_links**.
   - **Folge:** Wer im Ernstfall „Visitenkarte öffentlich“ abschaltet, lässt genau den Weg offen, auf dem am 07.12. Adresse, Mail und Telefon zu sehen waren.
   - **Vorschlag:** beide Pfade in beide Zeilen eintragen.

2. **Neue Karten und Schaufenster zeigen ihre Kontaktangaben sofort öffentlich** · Standardwerte in der DB
   - `team_cards.hidden` ist leer: Mail und Telefon einer neuen Karte sind von Anfang an sichtbar.
   - `showcases.visibility` steht auf **public** („Demokratisch“), `search_listing` auf an; `card_only` ist leer, also Adresse, Mail und Telefon offen.
   - **Live gezählt:** 1 auffindbare Karte mit offener Mail und offenem Telefon, 1 öffentliches Schaufenster mit offener Mail, 2 mit offener Adresse.
   - **Vorschlag (Deine Entscheidung, berührt das Modell):** Mail, Telefon und Adresse beim Anlegen ausgeblendet, Schaufenster beim Anlegen auf „Etwas exklusiver“.

3. **Die Schutzregeln für Suchmaschinen gelten nur für die Suchmaschinenseite** · `api/s.mjs` gegen RPC
   - „Nie Mail und Telefon“ und „erst nach 30 Tagen“ setzt nur die Seite für Bots um.
   - Die RPC `public_person_card_open` gibt Mail und Telefon jedem, der den öffentlichen Schlüssel der App nimmt, sofort und ohne Abrufgrenze.
   - `visitenkarte_suche` liefert jedem Gast-Konto (ein Tipp, keine Mail nötig) die Kurznamen aller auffindbaren Karten.
   - **Folge:** Ein Skript kann alle nicht ausgeblendeten Mails und Nummern einsammeln. Das folgt aus „Karten sind immer öffentlich“, ist aber mehr, als die Suchmaschinen-Regel vermuten lässt.
   - **Vorschlag:** Mail und Telefon in der offenen Karte nur angemeldeten Personen (ohne Gäste) oder nur über Teilen-Link zeigen, mindestens eine Abrufgrenze.

### Mittel

4. **Notaus „Alles ohne Anmeldung“ (gaeste) hält Gäste nicht auf** · `notaus_pruefen`
   - Er sperrt nur die Rolle `anon`. Gast-Konten (`signInAnonymously`, live 8) laufen als `authenticated` weiter.
   - Auch die Registrierung ohne Mail (Edge Function `konto-ohne-mail`) und neue Gast-Anmeldungen laufen weiter, obwohl die Beschreibung beides nennt.
   - **Vorschlag:** in `notaus_pruefen` auch `is_anonymous` aus dem Token prüfen, `konto-ohne-mail` fragt `notaus_aus('gaeste')`, Beschreibung angleichen.

5. **Gast-Konten dürfen alles, was echte Konten dürfen** · RLS und RPC
   - Keine Richtlinie und keine Funktion prüft `is_anonymous` (außer zwei Test-Funktionen): Gäste können posten, Gruppen und Schaufenster anlegen, Karten suchen.
   - **Vorschlag:** festlegen, was Gäste dürfen, und das in RLS und RPC prüfen.

6. **Öffentliche Abfragen ohne Notaus-Pfad**
   - Mit Personenbezug: `group_invite_preview` (Gruppenname per Code), `login_email_for_handle` (verrät, ob ein Deckname existiert), angemeldet `showcase_private` (Adresse, Mail, Telefon).
   - Ohne Personenbezug: `showcase_slug_status`, `showcase_accepts_friends`, `count_showcase_visit`, `event_save_count`, `like_event`, `faq_frage_einreichen`, `play_tester_eintragen`.
   - **Vorschlag:** die drei mit Personenbezug in die passende Zeile eintragen.

7. **Gruppencodes lassen sich raten** · `group_invite_preview`
   - Codes haben 6 Zeichen, die Abfrage geht ohne Anmeldung und ohne Abrufgrenze; sie nennt den Namen auch einer konspirativen Gruppe.
   - **Vorschlag:** Abrufgrenze je Anschluss oder längere Codes; Namen nur zeigen, wenn die Gruppe nicht konspirativ ist.

8. **Schutz vor geleakten Passwörtern ist aus** · Supabase Auth
   - **Vorschlag:** einschalten unter [Auth › Passwörter](https://supabase.com/dashboard/project/aqxzxpxrshizlaqyjplw/auth/providers?provider=Email) (gibt es ab dem Pro-Tarif).

9. **Fotos von Karten und Schaufenstern bleiben über ihre Adresse erreichbar** · Eimer `photos` ist öffentlich
   - Kartenfoto, Logo und Titelbild bleiben abrufbar, auch wenn die Karte aus ist oder das Schaufenster konspirativ wird.
   - Posts in Gruppen und private Posts liegen richtig im privaten Eimer (live 0 falsch abgelegt).
   - **Vorschlag:** beim Ausschalten oder Wechsel auf „Konspirativ“ die Bilder in `photos-private` verschieben.

### Niedrig

10. **Alte Edge Function läuft noch** · `apk-einmalig-hochladen` (Version 12) steht nicht mehr im Repo. **Vorschlag:** löschen.
11. **Abgelaufener Teilen-Link verrät den Kurznamen** · `public_team_card` nennt `public_slug` auch bei einer Karte, die nicht auffindbar ist. **Vorschlag:** nur bei auffindbarer Karte nennen.
12. **Formulare lassen sich für alle sperren** · `faq_frage_einreichen` (60 je Stunde) und `play_tester_eintragen` (100 je Stunde) zählen für alle zusammen; `button_presses` nimmt von allen beliebig viel an. **Vorschlag:** Grenze je Anschluss.
13. **Trigger-Funktionen stehen in der Liste der RPC** · `push_on_*`, `team_cards_k5`, `sync_post_mentions`, `add_comment_mentions`, `pgaudit_*`. Aufrufen lassen sie sich nicht, sie füllen aber die Warnungen. **Vorschlag:** `execute` für anon und authenticated entziehen.
14. **pgaudit liegt im Schema public** · Supabase-Hinweis. **Vorschlag:** in ein eigenes Schema.
15. **Abgelaufene Teilen-Links bleiben gespeichert** · `card_share_links` (live 10, alle abgelaufen). **Vorschlag:** nach 30 Tagen löschen.
16. **Abhängigkeiten** · `npm audit`: 6 mittlere, keine hohen oder kritischen, gleich wie am 02.12. (satori unter @vercel/og 0.8.6 bewusst, esbuild nur in Tests, minimatch unter Expo).
17. **GitHub-Warnungen aus der Cloud nicht lesbar** (403). **Vorschlag:** selbst unter [Security](https://github.com/amyria3/kiez-coins-app/security) schauen.
18. **Firebase-Schlüssel in `google-services.json`** ist üblich und öffentlich gedacht. **Vorschlag:** in Google Cloud auf die Android-App beschränken, falls noch nicht geschehen.
19. **Migration `20261207000900_faq_fragen.sql`:** Tabelle `faq_fragen` und `faq_frage_einreichen` stehen schon in der Datenbank, obwohl die Migration als nicht eingespielt notiert ist. **Vorschlag:** vor dem Einspielen prüfen, ob sie zweimal laufen darf.

---

## Konsistenz der Komponenten

- **Mittel · Rückfragen über `Alert.alert` (137 Stellen):** am Handy erscheint der Systemdialog, im Web der eigene `Dialog` (über `WebAlert`). Dieselbe Rückfrage sieht also je Gerät anders aus. **Vorschlag:** `Alert.alert` überall durch den eigenen `Dialog` ersetzen.
- **Mittel · Zweites Suchfeld:** `ShareDialog` („Freunde suchen“) baut ein eigenes Feld mit `TextInput`, statt `ShowcaseSearchField` zu nutzen (Lupe, Leeren-Knopf, Fokusfarbe fehlen). **Vorschlag:** ein `SearchField` mit Variante für den Platzhalter.
- **Niedrig · Alter Name:** `ListToggle` ist nur noch ein anderer Name für `Pill` (7 Importe). **Vorschlag:** Importe auf `Pill` umstellen.
- **Niedrig · Feste Farben:** 30 Hex-Werte außerhalb des Themas, meist bewusst (Badge-Szenen, Marke, Visitenkarte `#F0FFA6`/`#000027`); in der Vorschau von „Schaufenster bearbeiten“ stehen Terminfarben fest im Code. **Vorschlag:** die Vorschau-Farben ins Thema.
- Offen bleiben die acht To-dos der Flex-Prüfung (siehe Projektnotiz „flex-pruefung“); nicht neu geprüft.

---

## In Ordnung

- **RLS** ist auf allen Tabellen an. Ohne Anmeldung lassen sich direkt nur `app_texts` und `notaus` lesen; schreiben nur Knopfzähler, Fehlerberichte und Tour-Rückmeldungen.
- **avatar_badges** ist eine Sicht mit `security_invoker`, sie folgt also den Regeln von `badges`.
- **Alle security-definer-Funktionen** haben einen festen `search_path`.
- **Teilen-Links:** 64 Zeichen Zufall, 24 Stunden fest im Server, nur die Eigentümerin erzeugt sie; live 0 gültige, keiner länger als 24 Stunden. Der alte Kartenschlüssel (16 Zeichen) öffnet keine Angaben mehr.
- **showcase_card_by_key, showcase_card_fields:** nur mit gültigem Link, nur bei „Demokratisch“ oder „Etwas exklusiver“, nur bei eingeschalteter Karte.
- **showcase_private:** Nicht-Mitglieder bekommen Adresse, Mail und Telefon nur über `can_see_showcase`, Angaben „Nur Visitenkarte“ fallen weg.
- **public_index_angaben:** nennt nur, welche Angaben reif sind, nie ihre Werte.
- **Suchmaschinenseite** (`api/s.mjs`): nie Mail oder Telefon, `noindex` bis 30 Tage um sind.
- **Edge Functions:** `weiterposten` mit JWT-Prüfung; `ki`, `kalender` (Import) und `visitenkarte-mail` prüfen die Anmeldung selbst; `telegram-bot` prüft das Webhook-Geheimnis; `linkedin-anmeldung` nimmt jeden `state` nur einmal und 10 Minuten; `konto-ohne-mail` mit Grenze je Anschluss; `push` verschickt nur, was schon in der Warteschlange steht; `download` vergleicht Passwörter in konstanter Zeit. `visitenkarte-mail` fragt den Notaus.
- **Secrets:** keine im Repo oder Verlauf, nur der öffentliche Publishable Key. Workflows: Actions auf Commit-SHA, Rechte nur Lesen (Übersetzungen: Schreiben, nur aus PRs im eigenen Repo).
- **Drei-Punkte-Menü (`FloatingMenu`):** beschlossen (Stift bearbeitet direkt, Zahnrad öffnet die Verwaltung, drei Punkte öffnen das Menü), keine Doppelung zu Fan und Dropdown.
- **Fotos:** private Posts und Posts in Gruppen liegen im privaten Eimer.
