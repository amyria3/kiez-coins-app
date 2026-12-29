# Funktionsstand: Was die App heute kann

> **Erzeugt aus dem Code, nicht von Hand ändern.** Neu erzeugen mit `node scripts/funktionsstand.mjs`. Die Prüfung
> „Funktionsstand“ in GitHub schlägt an, wenn diese Datei nicht mehr zum Code passt. Jede Angabe nennt Datei und
> Zeile. Fehlt eine Angabe oder soll eine dazu, wird `scripts/funktionsstand.mjs` angepasst.

## Weiterposten zu anderen Diensten

**Live** (in der App wählbar und in der Edge Function `weiterposten` gebaut):

- **BlueSky** ([data/crosspost.ts:35](../../src/data/crosspost.ts#L35))
- **Mastodon** ([data/crosspost.ts:36](../../src/data/crosspost.ts#L36))
- **Instagram** ([data/crosspost.ts:37](../../src/data/crosspost.ts#L37))
- **Facebook** ([data/crosspost.ts:38](../../src/data/crosspost.ts#L38))
- **LinkedIn** ([data/crosspost.ts:39](../../src/data/crosspost.ts#L39))
- **Telegram** ([data/crosspost.ts:40](../../src/data/crosspost.ts#L40))

Liste der Live-Dienste: [data/crosspost.ts:70](../../src/data/crosspost.ts#L70)

**Noch nicht** (steht in der Liste, ist aber nicht live):

- **X**: nur ein Knopf, der Interesse zählt ([data/crosspost.ts:41](../../src/data/crosspost.ts#L41))

**Regeln:**

- Aus Schaufenstern, die nicht „Demokratisch“ sind, geht es nur zu **Telegram** ([data/crosspost.ts:77](../../src/data/crosspost.ts#L77))
- Instagram und Facebook verbinden nur mit einem **Zugangs-Token** ([data/crosspost.ts:80](../../src/data/crosspost.ts#L80))
- LinkedIn und Telegram verbinden per **Anmeldung beim Dienst** bzw. Start im Bot-Chat ([data/crosspost.ts:88](../../src/data/crosspost.ts#L88))
- Nur mit **echten Daten**, nicht im Beispieldaten-Modus, und nur mit Freischaltung `weiterposten` ([data/crosspost.ts:98](../../src/data/crosspost.ts#L98))
- Weitergepostete Beiträge lassen sich dort auch **wieder löschen** ([supabase/functions/weiterposten/index.ts:1708](../../supabase/functions/weiterposten/index.ts#L1708))
- Verbundene Konten liegen in der Tabelle **`crosspost_accounts`**, welche davon eine Person verbunden hat, ist ihre Einstellung, keine Grenze der App ([data/crosspost.ts:113](../../src/data/crosspost.ts#L113))

## Coins und Zahlungen

**Coins in We-Challenges:**

- Währung **Euro**, Anzeige „15 €“ bzw. „15,00 €“ ([packages/posts/data/format.ts:10](../../packages/posts/data/format.ts#L10))
- **Keine echte Zahlung in der App**: Coins sind ein Betrag in Euro ([packages/posts/data/types.ts:182](../../packages/posts/data/types.ts#L182))
- Höchstens **10 Personen** je Challenge mit Coins ([data/coins.ts:13](../../src/data/coins.ts#L13))
- Pro Platz mindestens **5 €** ([data/coins.ts:15](../../src/data/coins.ts#L15))
- Pro Platz höchstens **50 €** ([data/coins.ts:16](../../src/data/coins.ts#L16))
- Mehrere Personen **teilen den Betrag**, übrige Cent an die Ersten ([data/coins.ts:44](../../src/data/coins.ts#L44))
- Coins gibt es **nicht in Gruppen**, dort Edensteine ([data/coins.ts:8](../../src/data/coins.ts#L8))

**Auszahlung (Zahlungsdaten freigeben):**

- Wege: **IBAN, PayPal** ([packages/posts/data/types.ts:83](../../packages/posts/data/types.ts#L83))
- Pflicht bei IBAN: **gültige IBAN** (Prüfziffer) und **Kontoinhaber:in** ([app/challenge/[id]/complete/payout.tsx:54](../../src/app/challenge/[id]/complete/payout.tsx#L54))
- Pflicht bei PayPal: **E-Mail-Adresse oder paypal.me-Link** ([packages/posts/data/format.ts:137](../../packages/posts/data/format.ts#L137))

**Zahlungslinks im Schaufenster:**

- Der Betrieb trägt **eigene Links von Stripe, SumUp oder PayPal** ein, KiezCoins speichert nur den Link, das Geld geht direkt an den Betrieb ([data/paymentLinks.mjs:1](../../src/data/paymentLinks.mjs#L1))
- Höchstens **10 Zahlungslinks** je Schaufenster ([data/paymentLinks.mjs:7](../../src/data/paymentLinks.mjs#L7))
- Pflicht: **Titel** (höchstens 80 Zeichen) und **Link mit https://**; Betrag ist freier Text, kein Pflichtfeld ([data/paymentLinks.mjs:47](../../src/data/paymentLinks.mjs#L47))

## Gruppen und ihre Grenzen

- Höchstens **27 Mitglieder** je Gruppe ([data/groups.ts:13](../../src/data/groups.ts#L13))
- Dieselbe Zahl in der Datenbank: `group_max_members()` gibt **27** zurück ([supabase/migrations/20261202001000_gruppe_27_mitglieder.sql:14](../../supabase/migrations/20261202001000_gruppe_27_mitglieder.sql#L14))
- Höchstens **10 Gruppen** je Person ([data/groups.ts:14](../../src/data/groups.ts#L14))
- Ausnahme: Die Gruppe eines Schaufensters zählt nicht, solange die Gründer:in allein darin ist ([data/groups.ts:22](../../src/data/groups.ts#L22))
- Stufen einer Gruppe: nur **„Etwas exklusiver“** und **„Konspirativ“** ([data/privacy.ts:42](../../src/data/privacy.ts#L42))
- Ausgeschaltetes Schaufenster bleibt **120 Tage** gespeichert, dann gelöscht ([data/groups.ts:8](../../src/data/groups.ts#L8))

## Schaufenster, Digitale Visitenkarte und Sichtbarkeit

**Wörter für die Stufen** (eine Quelle für App, Webseite und FAQ):

- `public` = **Demokratisch** ([data/privacy.ts:19](../../src/data/privacy.ts#L19))
- `invite` = **Etwas exklusiver** ([data/privacy.ts:20](../../src/data/privacy.ts#L20))
- `hidden` = **Konspirativ** ([data/privacy.ts:21](../../src/data/privacy.ts#L21))
- `card` = **Nur per Link** ([data/privacy.ts:22](../../src/data/privacy.ts#L22))

**Was die Stufen bedeuten:**

- Schaufenster `public`: Alle sehen Deine Posts und Termine, in der App und auf Deiner Seite im Web. ([data/privacy.ts:27](../../src/data/privacy.ts#L27))
- Schaufenster `invite`: Alle sehen Name, Logo und Kurztext, in KiezCoins und im Web. Wer folgen möchte, stellt eine Anfrage. Nur Mitglieder der Gruppe und angenommene Follower:innen des Schaufensters sehen Adresse, Angaben, Posts und Termine. Ist die Digitale Visitenkarte eingeschaltet, sehen auch alle, die ihren Link oder QR-Code öffnen, die Angaben, die nicht ausgeblendet sind. ([data/privacy.ts:28](../../src/data/privacy.ts#L28))
- Schaufenster `hidden`: Niemand findet Dein Schaufenster. Nur Mitglieder der Gruppe und eingeladene Follower:innen des Schaufensters sehen es. ([data/privacy.ts:29](../../src/data/privacy.ts#L29))
- Digitale Visitenkarte: Deine Digitale Visitenkarte sieht nur, wer den Link zur Digitalen Visitenkarte von Dir bekommt: als QR-Code, Link oder Mail. Der Link gilt, solange Deine Digitale Visitenkarte eingeschaltet ist. Angaben, die Du ausblendest, zeigt er nur in den ersten 2 Stunden nach dem Teilen und nur auf dem Gerät, das ihn zuerst öffnet. Sie steht in keiner Suche von KiezCoins und ist für Google und andere Suchmaschinen als „nicht aufnehmen“ markiert. ([data/privacy.ts:50](../../src/data/privacy.ts#L50))

**Angaben und Grenzen:**

- Eigener Schalter für Sichtbarkeit bei **Adresse, E-Mail, Telefon**, dazu jeder Link ([data/cardOnly.mjs:9](../../src/data/cardOnly.mjs#L9))
- Ausgeblendete Angaben zeigt nur der **Link zur Digitalen Visitenkarte**, in den **ersten 2 Stunden** nach dem Teilen ([data/cardOnly.mjs:13](../../src/data/cardOnly.mjs#L13))
- Der Link selbst **bleibt gültig** und zeigt danach die Karte ohne ausgeblendete Angaben ([data/cardOnly.mjs:13](../../src/data/cardOnly.mjs#L13))
- Höchstens **10 Links** im Schaufenster ([data/showcase.ts:957](../../src/data/showcase.ts#L957))
- Höchstens **5 Links** auf der persönlichen Karte ([data/teamCard.mjs:18](../../src/data/teamCard.mjs#L18))
- Mails von der Karte: höchstens **2 je Adresse** ([data/cardMailLog.ts:15](../../src/data/cardMailLog.ts#L15))
- Suche nach Schaufenstern ab **2 Zeichen** ([data/showcase.ts:1473](../../src/data/showcase.ts#L1473))

**Entschieden (Maria, 09.12.2026, Entscheidungszweig Z1 in der Doku):** Digitale Visitenkarten gibt es nur per Link, ohne Suche und ohne Sitemap.

## Funktionen mit Freischaltung

Standard der App, wenn die Datenbank nichts liefert. Der echte Stand je Person steht in `public.features` (nicht im Repo prüfbar). Quelle: [data/unlock.ts:41](../../src/data/unlock.ts#L41)

| Schlüssel | Name | Standard |
|---|---|---|
| `routine` | Routine | an ([data/unlock.ts:42](../../src/data/unlock.ts#L42)) |
| `kalender` | Kalender | an ([data/unlock.ts:43](../../src/data/unlock.ts#L43)) |
| `schaufenster` | Schaufenster | an ([data/unlock.ts:44](../../src/data/unlock.ts#L44)) |
| `schaufenster_posten` | Im Schaufenster posten | an ([data/unlock.ts:46](../../src/data/unlock.ts#L46)) |
| `schaufenster_mehr` | Mehr Posts im Schaufenster | an ([data/unlock.ts:47](../../src/data/unlock.ts#L47)) |
| `schaufenster_suche` | Schaufenster suchen | an ([data/unlock.ts:49](../../src/data/unlock.ts#L49)) |
| `schaufenster_bezahlen` | Zahlungslinks im Schaufenster | an ([data/unlock.ts:51](../../src/data/unlock.ts#L51)) |
| `weiterposten` | Weiterposten | an ([data/unlock.ts:52](../../src/data/unlock.ts#L52)) |
| `bildkommentare` | Bildkommentare | an ([data/unlock.ts:53](../../src/data/unlock.ts#L53)) |
| `ohne_wasserzeichen` | Wasserzeichen und Rahmen entfernen | an ([data/unlock.ts:55](../../src/data/unlock.ts#L55)) |
| `weiterposten_rahmen` | Weiterposten mit Rahmen | an ([data/unlock.ts:57](../../src/data/unlock.ts#L57)) |
| `weiterposten_ohne_logo` | Logo im Rahmen entfernen | an ([data/unlock.ts:60](../../src/data/unlock.ts#L60)) |
| `weiterposten_meta_anmeldung` | Mit Facebook und Instagram anmelden | **aus** ([data/unlock.ts:64](../../src/data/unlock.ts#L64)) |
| `raetsel` | Rätsel | an ([data/unlock.ts:66](../../src/data/unlock.ts#L66)) |
| `sticker` | Eigene Sticker | an ([data/unlock.ts:68](../../src/data/unlock.ts#L68)) |
| `kater_ki` | KI-Kater | an ([data/unlock.ts:70](../../src/data/unlock.ts#L70)) |
| `gesicht` | Gesicht zeigen | an ([data/unlock.ts:73](../../src/data/unlock.ts#L73)) |
| `videos` | Videos in Posts | **aus** ([data/unlock.ts:76](../../src/data/unlock.ts#L76)) |

## Was ohne Verbindung geht

- Beim Start zeigt die App den **letzten Stand von Profil und Feed** vom Gerät und lädt im Hintergrund neu ([data/startCache.ts:6](../../src/data/startCache.ts#L6))
- Ohne Netz zeigt der Feed **„Du bist offline“** ([components/FeedStateMessage.tsx:23](../../src/components/FeedStateMessage.tsx#L23))
- Ein Kommentar, der nicht ankommt, bleibt **im Feld stehen**, statt verloren zu gehen ([components/Comments.tsx:253](../../src/components/Comments.tsx#L253))
- **Routine und Erinnerungen liegen auf dem Server** (Tabelle `reminders`), nicht nur auf dem Gerät ([packages/daten/data/reminders.ts:507](../../packages/daten/data/reminders.ts#L507))
- Check-in: Was ohne Netz nicht gespeichert wurde, **speichert die App beim nächsten Mal nach** ([components/routine/checkIn.tsx:118](../../src/components/routine/checkIn.tsx#L118))
- Feed-Zustand **offline** wird an „fetch/network“-Fehlern erkannt ([data/store/provider.tsx:140](../../src/data/store/provider.tsx#L140))

## App, Builds und Stores

- Version **1.0.1** ([app.json:5](../../app.json#L5))
- Paketname iPhone **de.kiezcoins.app** ([app.json:19](../../app.json#L19))
- Paketname Android **de.kiezcoins.app** ([app.json:35](../../app.json#L35))
- App Store Connect, App-ID **6842377908** ([eas.json:28](../../eas.json#L28))
- Store-Builds bekommen Updates über den Kanal **production** ([eas.json:21](../../eas.json#L21))
- Die selbst geladene Android-APK nutzt den Kanal **preview** ([eas.json:17](../../eas.json#L17))
- Web-App unter **https://app.kiezcoins.de** ([data/groups.ts:49](../../src/data/groups.ts#L49))
- Store-Builds laufen **nur von Hand** über den Workflow „Store-Build“ ([.github/workflows/store.yml:3](../../.github/workflows/store.yml#L3))

**Nicht im Code:** ob eine Version bei Apple oder Google gerade geprüft wird oder live ist. Das steht nur in App Store Connect und in der Play Console.

**Edge Functions im Repo** (13): `download`, `fotos-aufraeumen`, `kalender`, `kater`, `ki`, `konto-ohne-mail`, `linkedin-anmeldung`, `meta-anmeldung`, `push`, `telegram-bot`, `videos`, `visitenkarte-mail`, `weiterposten`. Ob jede davon auch in Supabase eingespielt ist, prüft das Skript nicht.

## Anhang: automatisch gesucht

**Auf dem Gerät gespeichert** (AsyncStorage, 46 Stellen, automatisch gesucht): `GROUP_KEY` [packages/daten/data/calendar.ts:131](../../packages/daten/data/calendar.ts#L131), `DEVICE_KEY` [packages/daten/data/calendar.ts:194](../../packages/daten/data/calendar.ts#L194), `KEY` [packages/daten/data/hiddenEvents.ts:32](../../packages/daten/data/hiddenEvents.ts#L32), `key` [packages/daten/data/hiddenEvents.ts:42](../../packages/daten/data/hiddenEvents.ts#L42), `PENDING_KEY` [packages/daten/data/hiddenEvents.ts:53](../../packages/daten/data/hiddenEvents.ts#L53), `POSTPONED_KEY` [packages/daten/data/reminders.ts:653](../../packages/daten/data/reminders.ts#L653), `NUDGE_KEY` [packages/daten/data/reminders.ts:808](../../packages/daten/data/reminders.ts#L808), `KEY` [packages/daten/data/shownCalendars.ts:16](../../packages/daten/data/shownCalendars.ts#L16), `key` [packages/daten/lib/authStorage.native.ts:50](../../packages/daten/lib/authStorage.native.ts#L50), `CACHE_KEY` [packages/daten/lib/textsRemote.ts:28](../../packages/daten/lib/textsRemote.ts#L28), `OLD_CACHE_KEY` [packages/daten/lib/textsRemote.ts:30](../../packages/daten/lib/textsRemote.ts#L30), `LAST_CALENDAR` [packages/routine/ReminderForm.tsx:182](../../packages/routine/ReminderForm.tsx#L182), `GENDER_KEY` [packages/sprache/texts.ts:148](../../packages/sprache/texts.ts#L148), `LANG_KEY` [packages/sprache/texts.ts:173](../../packages/sprache/texts.ts#L173), `START_FILM_DAY_KEY` [packages/ui/lib/startFilm.ts:16](../../packages/ui/lib/startFilm.ts#L16), `TOUR_OFFER_KEY` [app/onboarding/features.tsx:68](../../src/app/onboarding/features.tsx#L68), `TOUR_OFFER_KEY` [app/onboarding/start.tsx:58](../../src/app/onboarding/start.tsx#L58), `key` [app/schaufenster/index.tsx:634](../../src/app/schaufenster/index.tsx#L634), `TOUR_SEEN_KEY` [app/tour.tsx:90](../../src/app/tour.tsx#L90), `SESSION_KEY` [components/AudienceHint.tsx:45](../../src/components/AudienceHint.tsx#L45), `seenKey` [components/NewsHint.tsx:21](../../src/components/NewsHint.tsx#L21), `askedKey` [components/PushAutoOn.tsx:66](../../src/components/PushAutoOn.tsx#L66), `TOUR_OFFER_KEY` [components/TourOffer.tsx:27](../../src/components/TourOffer.tsx#L27), `TOUR_SEEN_KEY` [components/TourOffer.tsx:27](../../src/components/TourOffer.tsx#L27), `KEY` [components/UpdateHint.tsx:29](../../src/components/UpdateHint.tsx#L29), `MOOD_KEY` [components/routine/checkIn.tsx:97](../../src/components/routine/checkIn.tsx#L97), `ANSWERED_KEY` [components/routine/checkIn.tsx:97](../../src/components/routine/checkIn.tsx#L97), `LATER_KEY` [components/routine/shared.tsx:74](../../src/components/routine/shared.tsx#L74), `OPEN_KEY` [components/showcase/ShowcaseSummary.tsx:26](../../src/components/showcase/ShowcaseSummary.tsx#L26), `DEVICE_KEY` [data/cardLink.ts:40](../../src/data/cardLink.ts#L40), `KEY` [data/cardMailLog.ts:32](../../src/data/cardMailLog.ts#L32), `INTEREST_KEY` [data/crosspost.ts:55](../../src/data/crosspost.ts#L55), `meKey` [data/crosspost.ts:328](../../src/data/crosspost.ts#L328), `SELECTION_KEY` [data/crosspost.ts:426](../../src/data/crosspost.ts#L426), `LOOK_KEY` [data/crosspostLook.ts:15](../../src/data/crosspostLook.ts#L15), `USED_KEY` [data/faceLook.ts:47](../../src/data/faceLook.ts#L47), `KEY` [data/features.ts:157](../../src/data/features.ts#L157), `LINK_KEY` [data/features.ts:245](../../src/data/features.ts#L245), `storageKey` [data/katerKi.ts:114](../../src/data/katerKi.ts#L114), `KEY` [data/pendingConsent.ts:11](../../src/data/pendingConsent.ts#L11), `KEY` [data/pendingInvite.ts:17](../../src/data/pendingInvite.ts#L17), `LIKES_KEY` [data/showcase.ts:1274](../../src/data/showcase.ts#L1274), `KEY` [data/startCache.ts:17](../../src/data/startCache.ts#L17), `snoozeKey` [data/survey.ts:135](../../src/data/survey.ts#L135), `usageKey` [data/survey.ts:167](../../src/data/survey.ts#L167), `PHOTO_SIZE_KEY` [lib/photoSize.ts:12](../../src/lib/photoSize.ts#L12)

**Braucht eine Verbindung:** alles, was diese 62 Tabellen, 93 Datenbankfunktionen und 6 Edge Functions anspricht (automatisch gesucht, erste Stelle je Name):

- Edge Functions: `kalender` [packages/daten/data/calendar.ts:144](../../packages/daten/data/calendar.ts#L144), `fotos-aufraeumen` [packages/posts/data/remote/photos.ts:118](../../packages/posts/data/remote/photos.ts#L118), `weiterposten` [data/crosspost.ts:142](../../src/data/crosspost.ts#L142), `kater` [data/katerKi.ts:196](../../src/data/katerKi.ts#L196), `videos` [data/remote/videos.ts:32](../../src/data/remote/videos.ts#L32), `visitenkarte-mail` [data/showcase.ts:1507](../../src/data/showcase.ts#L1507)
- Tabellen: `app_news` [components/NewsHint.tsx:58](../../src/components/NewsHint.tsx#L58), `app_news_seen` [components/NewsHint.tsx:22](../../src/components/NewsHint.tsx#L22), `app_texts` [packages/daten/lib/textsRemote.ts:54](../../packages/daten/lib/textsRemote.ts#L54), `avatar_badges` [data/badges.ts:76](../../src/data/badges.ts#L76), `badges` [data/badges.ts:227](../../src/data/badges.ts#L227), `blocks` [data/remote/interactions.ts:210](../../src/data/remote/interactions.ts#L210), `button_presses` [data/remote/interactions.ts:286](../../src/data/remote/interactions.ts#L286), `calendar_shares` [packages/daten/data/groupCalendar.ts:144](../../packages/daten/data/groupCalendar.ts#L144), `challenge_participants` [data/remote/load.ts:101](../../src/data/remote/load.ts#L101), `challenge_payouts` [data/remote/mapping.ts:77](../../src/data/remote/mapping.ts#L77), `challenge_reports` [data/remote/interactions.ts:199](../../src/data/remote/interactions.ts#L199), `challenge_views` [data/remote/interactions.ts:68](../../src/data/remote/interactions.ts#L68), `challenges` [packages/daten/data/reminders.ts:171](../../packages/daten/data/reminders.ts#L171), `comment_likes` [data/remote/interactions.ts:146](../../src/data/remote/interactions.ts#L146), `comments` [data/remote/interactions.ts:101](../../src/data/remote/interactions.ts#L101), `crosspost_accounts` [data/crosspost.ts:113](../../src/data/crosspost.ts#L113), `crosspost_posts` [data/crosspost.ts:355](../../src/data/crosspost.ts#L355), `downloads` [data/appRelease.ts:46](../../src/data/appRelease.ts#L46), `error_reports` [packages/daten/lib/errorReport.ts:56](../../packages/daten/lib/errorReport.ts#L56), `event_saves` [packages/daten/data/savedEvents.ts:18](../../packages/daten/data/savedEvents.ts#L18), `friendships` [data/chat.ts:247](../../src/data/chat.ts#L247), `group_calendar_prefs` [packages/daten/data/groupCalendar.ts:153](../../packages/daten/data/groupCalendar.ts#L153), `group_entries` [packages/daten/data/groupCalendar.ts:45](../../packages/daten/data/groupCalendar.ts#L45), `group_invites` [data/groupInvites.ts:42](../../src/data/groupInvites.ts#L42), `group_members` [data/showcase.ts:852](../../src/data/showcase.ts#L852), `group_order` [data/remote/load.ts:71](../../src/data/remote/load.ts#L71), `groups` [packages/daten/data/groupCalendar.ts:191](../../packages/daten/data/groupCalendar.ts#L191), `habit_breaks` [packages/daten/data/habitBreaks.ts:9](../../packages/daten/data/habitBreaks.ts#L9), `kiezcoins_stickers` [data/stickers.ts:33](../../src/data/stickers.ts#L33), `likes` [data/remote/interactions.ts:136](../../src/data/remote/interactions.ts#L136), `mentions` [data/remote/load.ts:262](../../src/data/remote/load.ts#L262), `messages` [data/chat.ts:144](../../src/data/chat.ts#L144), `operation_names` [data/remote/interactions.ts:94](../../src/data/remote/interactions.ts#L94), `payout_details` [data/remote/interactions.ts:172](../../src/data/remote/interactions.ts#L172), `payout_shares` [data/remote/interactions.ts:154](../../src/data/remote/interactions.ts#L154), `praises` [data/remote/interactions.ts:233](../../src/data/remote/interactions.ts#L233), `profile_settings` [packages/daten/data/consent.ts:9](../../packages/daten/data/consent.ts#L9), `profiles` [packages/posts/data/remote/rows.ts:37](../../packages/posts/data/remote/rows.ts#L37), `push_subscriptions` [data/push.ts:74](../../src/data/push.ts#L74), `reminder_done` [packages/daten/data/habitDays.ts:16](../../packages/daten/data/habitDays.ts#L16), `reminder_postponed` [packages/daten/data/reminders.ts:663](../../packages/daten/data/reminders.ts#L663), `reminder_skipped` [packages/daten/data/habitDays.ts:17](../../packages/daten/data/habitDays.ts#L17), `reminder_stacks` [packages/daten/data/stacks.ts:16](../../packages/daten/data/stacks.ts#L16), `reminders` [packages/daten/data/habitDays.ts:45](../../packages/daten/data/habitDays.ts#L45), `riddles` [data/remote/riddles.ts:38](../../src/data/remote/riddles.ts#L38), `routine_calendars` [packages/daten/data/calendar.ts:80](../../packages/daten/data/calendar.ts#L80), `routine_day` [packages/daten/data/dayTimes.ts:9](../../packages/daten/data/dayTimes.ts#L9), `routine_moods` [packages/daten/data/reminders.ts:630](../../packages/daten/data/reminders.ts#L630), `routine_resets` [packages/daten/data/reminders.ts:258](../../packages/daten/data/reminders.ts#L258), `showcase_events` [packages/posts/data/remote/photos.ts:203](../../packages/posts/data/remote/photos.ts#L203), `showcase_follows` [data/showcase.ts:855](../../src/data/showcase.ts#L855), `showcase_guests` [data/showcase.ts:854](../../src/data/showcase.ts#L854), `showcases` [packages/posts/data/remote/photos.ts:187](../../packages/posts/data/remote/photos.ts#L187), `sticker_collections` [data/stickers.ts:50](../../src/data/stickers.ts#L50), `stickers` [data/stickers.ts:114](../../src/data/stickers.ts#L114), `support_requests` [data/remote/interactions.ts:410](../../src/data/remote/interactions.ts#L410), `survey_answers` [data/remote/feedback.ts:14](../../src/data/remote/feedback.ts#L14), `team_cards` [packages/posts/data/remote/photos.ts:231](../../packages/posts/data/remote/photos.ts#L231), `tour_feedback` [data/remote/feedback.ts:57](../../src/data/remote/feedback.ts#L57), `travel_home` [packages/daten/data/travelTimes.ts:43](../../packages/daten/data/travelTimes.ts#L43), `travel_times` [packages/daten/data/travelTimes.ts:11](../../packages/daten/data/travelTimes.ts#L11), `user_reports` [data/remote/interactions.ts:189](../../src/data/remote/interactions.ts#L189)
- Datenbankfunktionen: `accept_friend_invite` [data/remote/friends.ts:115](../../src/data/remote/friends.ts#L115), `accept_group_invite` [data/groupInvites.ts:61](../../src/data/groupInvites.ts#L61), `answer_group_entry` [packages/daten/data/groupCalendar.ts:124](../../packages/daten/data/groupCalendar.ts#L124), `answer_group_join` [data/groupRequests.ts:55](../../src/data/groupRequests.ts#L55), `answer_showcase_request` [data/showcase.ts:1363](../../src/data/showcase.ts#L1363), `app_release` [data/appRelease.ts:38](../../src/data/appRelease.ts#L38), `app_texts_stand` [packages/daten/lib/textsRemote.ts:74](../../packages/daten/lib/textsRemote.ts#L74), `attach_showcase_post` [data/showcase.ts:1397](../../src/data/showcase.ts#L1397), `calendar_busy` [packages/daten/data/groupCalendar.ts:168](../../packages/daten/data/groupCalendar.ts#L168), `can_post_showcase` [data/showcase.ts:858](../../src/data/showcase.ts#L858), `can_see_showcase` [data/showcase.ts:856](../../src/data/showcase.ts#L856), `card_link_open` [data/cardLink.ts:41](../../src/data/cardLink.ts#L41), `challenge_likers` [data/remote/load.ts:176](../../src/data/remote/load.ts#L176), `check_my_badges` [data/badges.ts:140](../../src/data/badges.ts#L140), `count_showcase_visit` [data/showcaseCard.ts:17](../../src/data/showcaseCard.ts#L17), `create_card_share_link` [data/showcase.ts:775](../../src/data/showcase.ts#L775), `create_showcase` [data/showcase.ts:895](../../src/data/showcase.ts#L895), `delete_group_entry` [packages/daten/data/groupCalendar.ts:118](../../packages/daten/data/groupCalendar.ts#L118), `delete_my_account` [data/remote/interactions.ts:439](../../src/data/remote/interactions.ts#L439), `delete_person_card` [data/teamCards.ts:273](../../src/data/teamCards.ts#L273), `ensure_own_profile` [data/remote/write.ts:37](../../src/data/remote/write.ts#L37), `event_save_count` [data/showcase.ts:1287](../../src/data/showcase.ts#L1287), `finanzierung_ist` [data/remote/interactions.ts:325](../../src/data/remote/interactions.ts#L325), `finanzierung_link` [data/remote/interactions.ts:311](../../src/data/remote/interactions.ts#L311), `finanzierung_mein_punkt` [data/remote/interactions.ts:324](../../src/data/remote/interactions.ts#L324), `group_invite_candidates` [data/groupInvites.ts:70](../../src/data/groupInvites.ts#L70), `group_invite_preview` [data/remote/friends.ts:151](../../src/data/remote/friends.ts#L151), `group_join_requests_of` [data/groupRequests.ts:49](../../src/data/groupRequests.ts#L49), `group_member_cards` [data/teamCards.ts:178](../../src/data/teamCards.ts#L178), `gruppen_feature` [data/showcase.ts:561](../../src/data/showcase.ts#L561), `invite_to_group` [data/groupInvites.ts:49](../../src/data/groupInvites.ts#L49), `is_moderator` [data/remote/interactions.ts:331](../../src/data/remote/interactions.ts#L331), `join_group` [data/remote/write.ts:442](../../src/data/remote/write.ts#L442), `join_showcase` [data/showcase.ts:1348](../../src/data/showcase.ts#L1348), `kater_online` [data/katerKi.ts:56](../../src/data/katerKi.ts#L56), `like_counts` [data/remote/load.ts:116](../../src/data/remote/load.ts#L116), `like_event` [data/showcase.ts:1266](../../src/data/showcase.ts#L1266), `link_routine_post` [packages/daten/data/reminders.ts:781](../../packages/daten/data/reminders.ts#L781), `login_email_for_handle` [packages/daten/lib/signIn.ts:130](../../packages/daten/lib/signIn.ts#L130), `meine_datenabrufe` [data/dataAccess.ts:25](../../src/data/dataAccess.ts#L25), `meine_features` [data/unlock.ts:87](../../src/data/unlock.ts#L87), `my_friend_invite` [data/remote/friends.ts:109](../../src/data/remote/friends.ts#L109), `my_group_invites` [data/groupInvites.ts:27](../../src/data/groupInvites.ts#L27), `notaus_aus` [data/faceLook.ts:19](../../src/data/faceLook.ts#L19), `open_before_after` [data/remote/beforeAfter.ts:68](../../src/data/remote/beforeAfter.ts#L68), `praise_count` [data/remote/interactions.ts:232](../../src/data/remote/interactions.ts#L232), `public_group` [data/groupRequests.ts:21](../../src/data/groupRequests.ts#L21), `public_showcase` [data/showcase.ts:455](../../src/data/showcase.ts#L455), `public_showcase_slug_of` [data/showcase.ts:1329](../../src/data/showcase.ts#L1329), `public_team_card` [data/teamCards.ts:114](../../src/data/teamCards.ts#L114), `public_team_card_weitergabe` [data/teamCards.ts:143](../../src/data/teamCards.ts#L143), `remove_push_subscription` [data/push.ts:154](../../src/data/push.ts#L154), `rename_challenge_photos` [packages/posts/data/remote/photos.ts:175](../../packages/posts/data/remote/photos.ts#L175), `request_group_join` [data/groupRequests.ts:29](../../src/data/groupRequests.ts#L29), `request_group_join_blind` [data/groupRequests.ts:38](../../src/data/groupRequests.ts#L38), `request_showcase_friend` [data/showcase.ts:547](../../src/data/showcase.ts#L547), `routine_feed_paused` [packages/daten/data/calendar.ts:69](../../packages/daten/data/calendar.ts#L69), `routine_feed_set_paused` [packages/daten/data/calendar.ts:73](../../packages/daten/data/calendar.ts#L73), `routine_feed_token` [packages/daten/data/calendar.ts:58](../../packages/daten/data/calendar.ts#L58), `save_group_entry` [packages/daten/data/groupCalendar.ts:96](../../packages/daten/data/groupCalendar.ts#L96), `save_person_card` [data/teamCards.ts:237](../../src/data/teamCards.ts#L237), `save_push_subscription` [data/push.ts:114](../../src/data/push.ts#L114), `schaufenster_suche` [data/showcase.ts:1482](../../src/data/showcase.ts#L1482), `set_badge` [data/badges.ts:188](../../src/data/badges.ts#L188), `set_group_entry_done` [packages/daten/data/groupCalendar.ts:130](../../packages/daten/data/groupCalendar.ts#L130), `set_person_card_from_showcase` [data/teamCards.ts:256](../../src/data/teamCards.ts#L256), `set_person_card_hidden` [data/teamCards.ts:266](../../src/data/teamCards.ts#L266), `set_push_language` [data/push.ts:138](../../src/data/push.ts#L138), `set_showcase_poster` [data/showcase.ts:1117](../../src/data/showcase.ts#L1117), `set_showcase_posters` [data/showcase.ts:1112](../../src/data/showcase.ts#L1112), `set_showcase_visibility` [data/showcase.ts:417](../../src/data/showcase.ts#L417), `set_team_card_enabled` [data/teamCards.ts:279](../../src/data/teamCards.ts#L279), `share_my_calendar` [packages/daten/data/groupCalendar.ts:138](../../packages/daten/data/groupCalendar.ts#L138), `showcase_accepts_friends` [data/showcase.ts:434](../../src/data/showcase.ts#L434), `showcase_card_by_key` [data/showcase.ts:463](../../src/data/showcase.ts#L463), `showcase_card_fields` [data/showcase.ts:730](../../src/data/showcase.ts#L730), `showcase_details` [data/showcase.ts:299](../../src/data/showcase.ts#L299), `showcase_founder_hidden` [data/showcase.ts:793](../../src/data/showcase.ts#L793), `showcase_frame` [data/showcase.ts:470](../../src/data/showcase.ts#L470), `showcase_outside_followers` [data/showcase.ts:428](../../src/data/showcase.ts#L428), `showcase_private` [data/showcase.ts:695](../../src/data/showcase.ts#L695), `showcase_schalter` [data/showcase.ts:554](../../src/data/showcase.ts#L554), `showcase_slug_status` [data/showcase.ts:1064](../../src/data/showcase.ts#L1064), `showcase_summary` [data/showcaseCard.ts:52](../../src/data/showcaseCard.ts#L52), `solve_riddle` [data/remote/riddles.ts:65](../../src/data/remote/riddles.ts#L65), `start_before_after` [data/remote/beforeAfter.ts:51](../../src/data/remote/beforeAfter.ts#L51), `start_before_after_timer` [data/remote/beforeAfter.ts:78](../../src/data/remote/beforeAfter.ts#L78), `survey_results` [data/remote/feedback.ts:32](../../src/data/remote/feedback.ts#L32), `sync_challenge_photo_names` [packages/posts/data/remote/photos.ts:179](../../packages/posts/data/remote/photos.ts#L179), `take_new_invite_friends` [data/remote/friends.ts:123](../../src/data/remote/friends.ts#L123), `tour_feedback_results` [data/remote/feedback.ts:69](../../src/data/remote/feedback.ts#L69), `withdraw_group_invite` [data/groupInvites.ts:55](../../src/data/groupInvites.ts#L55), `withdraw_group_join` [data/groupRequests.ts:43](../../src/data/groupRequests.ts#L43)
