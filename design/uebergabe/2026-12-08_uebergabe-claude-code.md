# Übergabe an Claude Code — Stand 08.12.2026, 00:00

Repo: amyria3/kiez-coins-app. Supabase-Projekt: aqxzxpxrshizlaqyjplw.
Daria ist offline. Alles hier ist Stand des Projekt-Chats und der laufenden Threads.

## Erledigt in der Nacht vom 07. auf den 08.12.

- **Apple:** Version 1.0 mit Build 14 ist eingereicht und wartet auf die Prüfung. Fünf Store-Bilder (1206 × 2622) sind hochgeladen, das alte Bild mit Darias privaten Aufgaben ist gelöscht. Antwort von Apple in etwa 48 Stunden per Mail.
- **Prüf-Konto für Apple:** tryKiezCoins@gmail.com steht in auth.users und ist bestätigt. Daria hat es selbst per SQL angelegt (Insert mit `crypt(pw, gen_salt('bf'))`, pgcrypto), weil Claude kein Passwort in die echte Datenbank schreiben darf. Nutzungsbedingungen und Altersbestätigung nimmt die Prüferin selbst an. Aufgaben und Routine liegen nur auf dem Gerät, deshalb ist dort nichts vorbereitet.
- **Android:** #908 (Farbverlauf der Nav auf iOS, reines JS) ist gemergt und als Update im Kanal `production` draußen. Es erscheint beim zweiten Start der App.

## Offen für Daria

- Migration `20261207000900_faq_fragen.sql` im SQL-Editor einspielen, sonst meldet das FAQ-Formular einen Fehler.
- Im Thread „Sicherheit der App aufnehmen“ wartet eine Freigabe zum Löschen auf ihrem Rechner. Ablehnen genügt, die Liste liegt in den Projektdateien.
- Für den geschlossenen Test bei Google fehlen alle 12 Tester:innen, bisher 0 Einträge auf kiezcoins.de/de/support-by-testing.
- Im Doku-Repo auf ihrem Mac lässt sich `main` erst ziehen, wenn ihre offene Änderung an DATENBANK.md committet ist.

## Sicherheit: Befunde der Bestandsaufnahme (nichts geändert)

Vollständige Liste: /mnt/project-files/sicherheit/2026-12-07_bestandsaufnahme-sicherheit-komponenten.md

Hohes Gewicht:
1. **Notaus-Pfade vertauscht:** `public_person_card_open` steht nur unter „Teilen-Links“, `public_team_card` nur unter „Visitenkarte öffentlich“. Wer „Visitenkarte öffentlich“ abschaltet, lässt genau den Weg vom 07.12. offen.
2. **Kontaktangaben sind beim Anlegen sofort öffentlich:** Neue Karten zeigen Mail und Telefon, neue Schaufenster stehen auf „Demokratisch“. Live sind es 1 Karte und 2 Schaufenster mit offenen Angaben.
3. **Die 30-Tage-Grenze und „Suchmaschinen sehen Mail und Telefon nie“ gelten nur für die gerenderte Seite.** Über die Abfrage bekommt ein Skript beides sofort.

Mittleres Gewicht: Gast-Konten umgehen den Notaus „Alles ohne Anmeldung“; drei Abfragen mit Personenbezug haben keinen Notaus-Pfad; Gruppencodes mit 6 Zeichen lassen sich ohne Grenze raten; der Schutz vor geleakten Passwörtern ist aus; Fotos von Karten bleiben über ihre Adresse erreichbar, auch wenn die Karte aus ist.

In Ordnung: RLS auf allen Tabellen, Teilen-Links mit fester 24-Stunden-Grenze, Edge Functions, keine Secrets im Repo, keine hohe Lücke in den Paketen.

## Komponenten

Vollständige Liste: /mnt/project-files/designsystem-pruefung/2026-12-08_komponenten-und-sicherheit-pruefung.md (auch in der Doku unter kiez-coins/design/).

- **Drei Suchfelder:** Neben `ShowcaseSearchField` haben der Teilen-Dialog und die Einladen- und Textseite jeweils ein eigenes.
- **Schalterzeile viermal nachgebaut:** Kalender, Weiterposten (dreimal) und Funktionen bauen sie selbst statt `SwitchRow` zu nutzen.
- **Rückfragen sehen nicht überall gleich aus:** im Web der App-`Dialog`, auf iPhone und Android der System-Dialog, an 129 Stellen.
- **Zwei Eingabezeilen mit Senden:** Chat und Kommentare haben je eine eigene mit verschiedenen Senden-Knöpfen.
- **Sichtbarkeitstexte außerhalb von `privacy.ts`:** Hinweis beim Posten, „Nur für Dich sichtbar“, „Öffentlich sichtbar.“
- **Feste Werte statt Tokens:** die Knopfhöhe 52 hat kein Token, inaktive Knöpfe haben sieben verschiedene Mattwerte.
- Das Drei-Punkte-Menü (`FloatingMenu`) ist beschlossen und keine Doppelung.

## Regeln, die immer gelten

- Natürliches Deutsch, keine wörtlichen Übersetzungen, keine Fragmente. Antworten an Daria als Stichpunkte mit Fett.
- Rollen und Kreise immer vollständig benennen, „Mitglieder der Gruppe ‹Name›“ nie ohne Namen.
- Alle Texte zur Sichtbarkeit kommen aus `src/data/privacy.ts`, Privatheits-Optionen aus der einen Komponente `PrivacyOption`.
- Bestehende Komponenten nutzen und bei Bedarf um Varianten erweitern, nichts nachbauen.
- Migrationen führt Daria selbst im SQL-Editor aus; Dateien nach /mnt/project-files/migrationen/.
- Claude trägt keine Passwörter ein und schreibt keine in die Datenbank.
