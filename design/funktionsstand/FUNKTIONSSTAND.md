# Funktionsstand: Was die App heute kann

> **Erzeugt aus dem Code, nicht von Hand ändern.** Neu erzeugen mit `node scripts/funktionsstand.mjs`. Die Prüfung
> „Funktionsstand“ in GitHub schlägt an, wenn diese Datei nicht mehr zum Code passt. Jede Angabe nennt Datei und
> Zeile. Fehlt eine Angabe oder soll eine dazu, wird `scripts/funktionsstand.mjs` angepasst.

## Weiterposten zu anderen Diensten

**Live** (in der App wählbar und in der Edge Function `weiterposten` gebaut):

- **BlueSky** ([data/crosspost.ts:32](../../src/data/crosspost.ts#L32))
- **Mastodon** ([data/crosspost.ts:33](../../src/data/crosspost.ts#L33))
- **Instagram** ([data/crosspost.ts:34](../../src/data/crosspost.ts#L34))
- **Facebook** ([data/crosspost.ts:35](../../src/data/crosspost.ts#L35))
- **LinkedIn** ([data/crosspost.ts:36](../../src/data/crosspost.ts#L36))
- **Telegram** ([data/crosspost.ts:37](../../src/data/crosspost.ts#L37))

Liste der Live-Dienste: [data/crosspost.ts:67](../../src/data/crosspost.ts#L67)

**Noch nicht** (steht in der Liste, ist aber nicht live):

- **X**: nur ein Knopf, der Interesse zählt ([data/crosspost.ts:38](../../src/data/crosspost.ts#L38))

**Regeln:**

- Aus Schaufenstern, die nicht „Demokratisch“ sind, geht es nur zu **Telegram** ([data/crosspost.ts:74](../../src/data/crosspost.ts#L74))
- Instagram und Facebook verbinden nur mit einem **Zugangs-Token** ([data/crosspost.ts:77](../../src/data/crosspost.ts#L77))
- LinkedIn und Telegram verbinden per **Anmeldung beim Dienst** bzw. Start im Bot-Chat ([data/crosspost.ts:84](../../src/data/crosspost.ts#L84))
- Nur mit **echten Daten**, nicht im Beispieldaten-Modus, und nur mit Freischaltung `weiterposten` ([data/crosspost.ts:94](../../src/data/crosspost.ts#L94))
- Weitergepostete Beiträge lassen sich dort auch **wieder löschen** ([supabase/functions/weiterposten/index.ts:1016](../../supabase/functions/weiterposten/index.ts#L1016))
- Verbundene Konten liegen in der Tabelle **`crosspost_accounts`**, welche davon eine Person verbunden hat, ist ihre Einstellung, keine Grenze der App ([data/crosspost.ts:109](../../src/data/crosspost.ts#L109))

## Coins und Zahlungen

**Coins in We-Challenges:**

- Währung **Euro**, Anzeige „15 €“ bzw. „15,00 €“ ([data/format.ts:10](../../src/data/format.ts#L10))
- **Keine echte Zahlung in der App**: Coins sind ein Betrag in Euro ([data/types.ts:181](../../src/data/types.ts#L181))
- Höchstens **10 Personen** je Challenge mit Coins ([data/coins.ts:13](../../src/data/coins.ts#L13))
- Pro Platz mindestens **5 €** ([data/coins.ts:15](../../src/data/coins.ts#L15))
- Pro Platz höchstens **50 €** ([data/coins.ts:16](../../src/data/coins.ts#L16))
- Mehrere Personen **teilen den Betrag**, übrige Cent an die Ersten ([data/coins.ts:44](../../src/data/coins.ts#L44))
- Coins gibt es **nicht in Gruppen**, dort Edensteine ([data/coins.ts:8](../../src/data/coins.ts#L8))

**Auszahlung (Zahlungsdaten freigeben):**

- Wege: **IBAN, PayPal** ([data/types.ts:82](../../src/data/types.ts#L82))
- Pflicht bei IBAN: **gültige IBAN** (Prüfziffer) und **Kontoinhaber:in** ([app/challenge/[id]/complete/payout.tsx:54](../../src/app/challenge/[id]/complete/payout.tsx#L54))
- Pflicht bei PayPal: **E-Mail-Adresse oder paypal.me-Link** ([data/format.ts:137](../../src/data/format.ts#L137))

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
- Schaufenster `invite`: Alle sehen Name, Logo und Kurztext, in KiezCoins und im Web. Wer folgen möchte, stellt eine Anfrage. Nur Mitglieder der Gruppe und angenommene Follower des Schaufensters sehen Adresse, Angaben, Posts und Termine. Ist die Digitale Visitenkarte eingeschaltet, sehen auch alle, die ihren Link oder QR-Code öffnen, die Angaben, die nicht ausgeblendet sind. ([data/privacy.ts:28](../../src/data/privacy.ts#L28))
- Schaufenster `hidden`: Niemand findet Dein Schaufenster. Nur Mitglieder der Gruppe und eingeladene Follower des Schaufensters sehen es. ([data/privacy.ts:29](../../src/data/privacy.ts#L29))
- Digitale Visitenkarte: Deine Digitale Visitenkarte sieht nur, wer den Link zur Digitalen Visitenkarte von Dir bekommt: als QR-Code, Link oder Mail. Der Link gilt, solange Deine Digitale Visitenkarte eingeschaltet ist. Angaben, die Du ausblendest, zeigt er nur in den ersten 2 Stunden nach dem Teilen und nur auf dem Gerät, das ihn zuerst öffnet. Sie steht in keiner Suche von KiezCoins und ist für Google und andere Suchmaschinen als „nicht aufnehmen“ markiert. ([data/privacy.ts:50](../../src/data/privacy.ts#L50))

**Angaben und Grenzen:**

- Eigener Schalter für Sichtbarkeit bei **Adresse, E-Mail, Telefon**, dazu jeder Link ([data/cardOnly.mjs:9](../../src/data/cardOnly.mjs#L9))
- Ausgeblendete Angaben zeigt nur der **Link zur Digitalen Visitenkarte**, in den **ersten 2 Stunden** nach dem Teilen ([data/cardOnly.mjs:13](../../src/data/cardOnly.mjs#L13))
- Der Link selbst **bleibt gültig** und zeigt danach die Karte ohne ausgeblendete Angaben ([data/cardOnly.mjs:13](../../src/data/cardOnly.mjs#L13))
- Höchstens **10 Links** im Schaufenster ([data/showcase.ts:938](../../src/data/showcase.ts#L938))
- Höchstens **5 Links** auf der persönlichen Karte ([data/teamCard.mjs:18](../../src/data/teamCard.mjs#L18))
- Mails von der Karte: höchstens **2 je Adresse** ([data/cardMailLog.ts:15](../../src/data/cardMailLog.ts#L15))
- Suche nach Schaufenstern ab **2 Zeichen** ([data/showcase.ts:1455](../../src/data/showcase.ts#L1455))

**Entschieden (Maria, 09.12.2026, Entscheidungszweig Z1 in der Doku):** Digitale Visitenkarten gibt es nur per Link, ohne Suche und ohne Sitemap.

## Funktionen mit Freischaltung

Standard der App, wenn die Datenbank nichts liefert. Der echte Stand je Person steht in `public.features` (nicht im Repo prüfbar). Quelle: [data/unlock.ts:38](../../src/data/unlock.ts#L38)

| Schlüssel | Name | Standard |
|---|---|---|
| `routine` | Routine | an ([data/unlock.ts:39](../../src/data/unlock.ts#L39)) |
| `kalender` | Kalender | an ([data/unlock.ts:40](../../src/data/unlock.ts#L40)) |
| `schaufenster` | Schaufenster | an ([data/unlock.ts:41](../../src/data/unlock.ts#L41)) |
| `schaufenster_posten` | Im Schaufenster posten | an ([data/unlock.ts:43](../../src/data/unlock.ts#L43)) |
| `schaufenster_mehr` | Mehr Posts im Schaufenster | an ([data/unlock.ts:44](../../src/data/unlock.ts#L44)) |
| `schaufenster_suche` | Schaufenster suchen | an ([data/unlock.ts:46](../../src/data/unlock.ts#L46)) |
| `schaufenster_bezahlen` | Zahlungslinks im Schaufenster | an ([data/unlock.ts:48](../../src/data/unlock.ts#L48)) |
| `weiterposten` | Weiterposten | an ([data/unlock.ts:49](../../src/data/unlock.ts#L49)) |
| `bildkommentare` | Bildkommentare | an ([data/unlock.ts:50](../../src/data/unlock.ts#L50)) |
| `ohne_wasserzeichen` | Wasserzeichen und Rahmen entfernen | an ([data/unlock.ts:52](../../src/data/unlock.ts#L52)) |
| `weiterposten_rahmen` | Weiterposten mit Rahmen | an ([data/unlock.ts:54](../../src/data/unlock.ts#L54)) |
| `weiterposten_ohne_logo` | Logo im Rahmen entfernen | an ([data/unlock.ts:57](../../src/data/unlock.ts#L57)) |
| `weiterposten_meta_anmeldung` | Mit Facebook und Instagram anmelden | **aus** ([data/unlock.ts:60](../../src/data/unlock.ts#L60)) |
| `raetsel` | Rätsel | an ([data/unlock.ts:62](../../src/data/unlock.ts#L62)) |
| `sticker` | Eigene Sticker | an ([data/unlock.ts:64](../../src/data/unlock.ts#L64)) |

## Was ohne Verbindung geht

- Beim Start zeigt die App den **letzten Stand von Profil und Feed** vom Gerät und lädt im Hintergrund neu ([data/startCache.ts:6](../../src/data/startCache.ts#L6))
- Ohne Netz zeigt der Feed **„Du bist offline“** ([components/FeedStateMessage.tsx:23](../../src/components/FeedStateMessage.tsx#L23))
- Ein Kommentar, der nicht ankommt, bleibt **im Feld stehen**, statt verloren zu gehen ([components/Comments.tsx:253](../../src/components/Comments.tsx#L253))
- **Routine und Erinnerungen liegen auf dem Server** (Tabelle `reminders`), nicht nur auf dem Gerät ([data/reminders.ts:367](../../src/data/reminders.ts#L367))
- Check-in: Was ohne Netz nicht gespeichert wurde, **speichert die App beim nächsten Mal nach** ([components/routine/checkIn.tsx:113](../../src/components/routine/checkIn.tsx#L113))
- Feed-Zustand **offline** wird an „fetch/network“-Fehlern erkannt ([data/store/provider.tsx:138](../../src/data/store/provider.tsx#L138))

## App, Builds und Stores

- Version **1.0.0** ([app.json:5](../../app.json#L5))
- Paketname iPhone **de.kiezcoins.app** ([app.json:19](../../app.json#L19))
- Paketname Android **de.kiezcoins.app** ([app.json:33](../../app.json#L33))
- App Store Connect, App-ID **6842377908** ([eas.json:28](../../eas.json#L28))
- Store-Builds bekommen Updates über den Kanal **production** ([eas.json:21](../../eas.json#L21))
- Die selbst geladene Android-APK nutzt den Kanal **preview** ([eas.json:17](../../eas.json#L17))
- Web-App unter **https://app.kiezcoins.de** ([data/groups.ts:49](../../src/data/groups.ts#L49))
- Store-Builds laufen **nur von Hand** über den Workflow „Store-Build“ ([.github/workflows/store.yml:3](../../.github/workflows/store.yml#L3))

**Nicht im Code:** ob eine Version bei Apple oder Google gerade geprüft wird oder live ist. Das steht nur in App Store Connect und in der Play Console.

**Edge Functions im Repo** (11): `download`, `fotos-aufraeumen`, `kalender`, `ki`, `konto-ohne-mail`, `linkedin-anmeldung`, `meta-anmeldung`, `push`, `telegram-bot`, `visitenkarte-mail`, `weiterposten`. Ob jede davon auch in Supabase eingespielt ist, prüft das Skript nicht.

## Anhang: automatisch gesucht

**Auf dem Gerät gespeichert** (AsyncStorage, 37 Stellen, automatisch gesucht): `TOUR_OFFER_KEY` [app/onboarding/features.tsx:60](../../src/app/onboarding/features.tsx#L60), `TOUR_OFFER_KEY` [app/onboarding/start.tsx:57](../../src/app/onboarding/start.tsx#L57), `key` [app/schaufenster/index.tsx:509](../../src/app/schaufenster/index.tsx#L509), `TOUR_SEEN_KEY` [app/tour.tsx:89](../../src/app/tour.tsx#L89), `SESSION_KEY` [components/AudienceHint.tsx:45](../../src/components/AudienceHint.tsx#L45), `askedKey` [components/PushAutoOn.tsx:53](../../src/components/PushAutoOn.tsx#L53), `SEEN` [components/Quests.tsx:32](../../src/components/Quests.tsx#L32), `TOUR_OFFER_KEY` [components/TourOffer.tsx:27](../../src/components/TourOffer.tsx#L27), `TOUR_SEEN_KEY` [components/TourOffer.tsx:27](../../src/components/TourOffer.tsx#L27), `KEY` [components/UpdateHint.tsx:28](../../src/components/UpdateHint.tsx#L28), `MOOD_KEY` [components/routine/checkIn.tsx:92](../../src/components/routine/checkIn.tsx#L92), `ANSWERED_KEY` [components/routine/checkIn.tsx:92](../../src/components/routine/checkIn.tsx#L92), `LATER_KEY` [components/routine/shared.tsx:109](../../src/components/routine/shared.tsx#L109), `OPEN_KEY` [components/showcase/ShowcaseSummary.tsx:26](../../src/components/showcase/ShowcaseSummary.tsx#L26), `GROUP_KEY` [data/calendar.ts:116](../../src/data/calendar.ts#L116), `DEVICE_KEY` [data/calendar.ts:172](../../src/data/calendar.ts#L172), `DEVICE_KEY` [data/cardLink.ts:40](../../src/data/cardLink.ts#L40), `KEY` [data/cardMailLog.ts:32](../../src/data/cardMailLog.ts#L32), `INTEREST_KEY` [data/crosspost.ts:52](../../src/data/crosspost.ts#L52), `meKey` [data/crosspost.ts:271](../../src/data/crosspost.ts#L271), `SELECTION_KEY` [data/crosspost.ts:332](../../src/data/crosspost.ts#L332), `LOOK_KEY` [data/crosspostLook.ts:15](../../src/data/crosspostLook.ts#L15), `KEY` [data/features.ts:152](../../src/data/features.ts#L152), `LINK_KEY` [data/features.ts:241](../../src/data/features.ts#L241), `KEY` [data/hiddenEvents.ts:24](../../src/data/hiddenEvents.ts#L24), `KEY` [data/pendingConsent.ts:11](../../src/data/pendingConsent.ts#L11), `KEY` [data/pendingInvite.ts:17](../../src/data/pendingInvite.ts#L17), `POSTPONED_KEY` [data/reminders.ts:579](../../src/data/reminders.ts#L579), `NUDGE_KEY` [data/reminders.ts:697](../../src/data/reminders.ts#L697), `LIKES_KEY` [data/showcase.ts:1257](../../src/data/showcase.ts#L1257), `KEY` [data/startCache.ts:17](../../src/data/startCache.ts#L17), `snoozeKey` [data/survey.ts:135](../../src/data/survey.ts#L135), `usageKey` [data/survey.ts:167](../../src/data/survey.ts#L167), `GENDER_KEY` [data/texts.ts:148](../../src/data/texts.ts#L148), `LANG_KEY` [data/texts.ts:173](../../src/data/texts.ts#L173), `CACHE_KEY` [data/texts.ts:258](../../src/data/texts.ts#L258), `key` [lib/authStorage.native.ts:50](../../src/lib/authStorage.native.ts#L50)

**Braucht eine Verbindung:** alles, was diese 51 Tabellen, 85 Datenbankfunktionen und 3 Edge Functions anspricht (automatisch gesucht, erste Stelle je Name):

- Edge Functions: `kalender` [data/calendar.ts:126](../../src/data/calendar.ts#L126), `weiterposten` [data/crosspost.ts:137](../../src/data/crosspost.ts#L137), `visitenkarte-mail` [data/showcase.ts:1489](../../src/data/showcase.ts#L1489)
- Tabellen: `app_texts` [data/remote/interactions.ts:239](../../src/data/remote/interactions.ts#L239), `avatar_badges` [data/badges.ts:150](../../src/data/badges.ts#L150), `badges` [data/badges.ts:301](../../src/data/badges.ts#L301), `blocks` [data/remote/interactions.ts:198](../../src/data/remote/interactions.ts#L198), `button_presses` [data/remote/interactions.ts:265](../../src/data/remote/interactions.ts#L265), `challenge_participants` [data/remote/load.ts:100](../../src/data/remote/load.ts#L100), `challenge_payouts` [data/remote/mapping.ts:76](../../src/data/remote/mapping.ts#L76), `challenge_reports` [data/remote/interactions.ts:187](../../src/data/remote/interactions.ts#L187), `challenge_views` [data/remote/interactions.ts:56](../../src/data/remote/interactions.ts#L56), `challenges` [data/reminders.ts:132](../../src/data/reminders.ts#L132), `comment_likes` [data/remote/interactions.ts:134](../../src/data/remote/interactions.ts#L134), `comments` [data/remote/interactions.ts:89](../../src/data/remote/interactions.ts#L89), `crosspost_accounts` [data/crosspost.ts:109](../../src/data/crosspost.ts#L109), `crosspost_posts` [data/crosspost.ts:298](../../src/data/crosspost.ts#L298), `downloads` [data/appRelease.ts:46](../../src/data/appRelease.ts#L46), `error_reports` [lib/errorReport.ts:56](../../src/lib/errorReport.ts#L56), `event_saves` [data/showcase.ts:1139](../../src/data/showcase.ts#L1139), `friendships` [data/chat.ts:246](../../src/data/chat.ts#L246), `group_invites` [data/groupInvites.ts:42](../../src/data/groupInvites.ts#L42), `group_members` [data/showcase.ts:855](../../src/data/showcase.ts#L855), `group_order` [data/remote/load.ts:72](../../src/data/remote/load.ts#L72), `groups` [data/remote/friends.ts:131](../../src/data/remote/friends.ts#L131), `likes` [data/remote/interactions.ts:124](../../src/data/remote/interactions.ts#L124), `mentions` [data/remote/load.ts:261](../../src/data/remote/load.ts#L261), `messages` [data/chat.ts:143](../../src/data/chat.ts#L143), `operation_names` [data/remote/interactions.ts:82](../../src/data/remote/interactions.ts#L82), `payout_details` [data/remote/interactions.ts:160](../../src/data/remote/interactions.ts#L160), `payout_shares` [data/remote/interactions.ts:142](../../src/data/remote/interactions.ts#L142), `praises` [data/remote/interactions.ts:221](../../src/data/remote/interactions.ts#L221), `profile_settings` [data/features.ts:187](../../src/data/features.ts#L187), `profiles` [data/remote/friends.ts:17](../../src/data/remote/friends.ts#L17), `push_subscriptions` [data/push.ts:49](../../src/data/push.ts#L49), `reminder_done` [data/reminders.ts:116](../../src/data/reminders.ts#L116), `reminder_skipped` [data/reminders.ts:137](../../src/data/reminders.ts#L137), `reminder_stacks` [data/stacks.ts:16](../../src/data/stacks.ts#L16), `reminders` [data/reminders.ts:104](../../src/data/reminders.ts#L104), `riddles` [data/remote/riddles.ts:38](../../src/data/remote/riddles.ts#L38), `routine_calendars` [data/calendar.ts:62](../../src/data/calendar.ts#L62), `routine_moods` [data/reminders.ts:558](../../src/data/reminders.ts#L558), `routine_resets` [data/reminders.ts:206](../../src/data/reminders.ts#L206), `showcase_events` [data/feedSummary.ts:52](../../src/data/feedSummary.ts#L52), `showcase_follows` [data/showcase.ts:858](../../src/data/showcase.ts#L858), `showcase_guests` [data/showcase.ts:857](../../src/data/showcase.ts#L857), `showcases` [app/schaufenster/index.tsx:330](../../src/app/schaufenster/index.tsx#L330), `sticker_collections` [data/stickers.ts:32](../../src/data/stickers.ts#L32), `stickers` [data/stickers.ts:95](../../src/data/stickers.ts#L95), `support_requests` [data/remote/interactions.ts:389](../../src/data/remote/interactions.ts#L389), `survey_answers` [data/remote/feedback.ts:14](../../src/data/remote/feedback.ts#L14), `team_cards` [data/remote/photos.ts:214](../../src/data/remote/photos.ts#L214), `tour_feedback` [data/remote/feedback.ts:57](../../src/data/remote/feedback.ts#L57), `user_reports` [data/remote/interactions.ts:177](../../src/data/remote/interactions.ts#L177)
- Datenbankfunktionen: `accept_friend_invite` [data/remote/friends.ts:115](../../src/data/remote/friends.ts#L115), `accept_group_invite` [data/groupInvites.ts:61](../../src/data/groupInvites.ts#L61), `answer_group_join` [data/groupRequests.ts:59](../../src/data/groupRequests.ts#L59), `answer_showcase_request` [data/showcase.ts:1345](../../src/data/showcase.ts#L1345), `app_release` [data/appRelease.ts:38](../../src/data/appRelease.ts#L38), `attach_showcase_post` [data/showcase.ts:1379](../../src/data/showcase.ts#L1379), `can_post_showcase` [data/showcase.ts:861](../../src/data/showcase.ts#L861), `can_see_showcase` [data/showcase.ts:859](../../src/data/showcase.ts#L859), `card_link_open` [data/cardLink.ts:41](../../src/data/cardLink.ts#L41), `challenge_likers` [data/remote/load.ts:175](../../src/data/remote/load.ts#L175), `check_my_badges` [data/badges.ts:214](../../src/data/badges.ts#L214), `count_showcase_visit` [data/showcaseCard.ts:16](../../src/data/showcaseCard.ts#L16), `create_card_share_link` [data/showcase.ts:778](../../src/data/showcase.ts#L778), `create_group` [data/remote/write.ts:413](../../src/data/remote/write.ts#L413), `create_showcase` [data/showcase.ts:891](../../src/data/showcase.ts#L891), `create_showcase_group` [data/remote/write.ts:409](../../src/data/remote/write.ts#L409), `delete_my_account` [data/remote/interactions.ts:418](../../src/data/remote/interactions.ts#L418), `delete_person_card` [data/teamCards.ts:290](../../src/data/teamCards.ts#L290), `ensure_own_profile` [data/remote/write.ts:34](../../src/data/remote/write.ts#L34), `event_save_count` [data/showcase.ts:1270](../../src/data/showcase.ts#L1270), `finanzierung_ist` [data/remote/interactions.ts:304](../../src/data/remote/interactions.ts#L304), `finanzierung_link` [data/remote/interactions.ts:290](../../src/data/remote/interactions.ts#L290), `finanzierung_mein_punkt` [data/remote/interactions.ts:303](../../src/data/remote/interactions.ts#L303), `group_invite_candidates` [data/groupInvites.ts:70](../../src/data/groupInvites.ts#L70), `group_invite_preview` [data/remote/friends.ts:151](../../src/data/remote/friends.ts#L151), `group_join_requests_of` [data/groupRequests.ts:53](../../src/data/groupRequests.ts#L53), `group_member_cards` [data/teamCards.ts:182](../../src/data/teamCards.ts#L182), `gruppen_feature` [data/showcase.ts:555](../../src/data/showcase.ts#L555), `invite_to_group` [data/groupInvites.ts:49](../../src/data/groupInvites.ts#L49), `is_moderator` [data/remote/interactions.ts:310](../../src/data/remote/interactions.ts#L310), `join_group` [data/remote/write.ts:418](../../src/data/remote/write.ts#L418), `join_showcase` [data/showcase.ts:1330](../../src/data/showcase.ts#L1330), `like_counts` [data/remote/load.ts:115](../../src/data/remote/load.ts#L115), `like_event` [data/showcase.ts:1249](../../src/data/showcase.ts#L1249), `link_routine_post` [data/reminders.ts:670](../../src/data/reminders.ts#L670), `login_email_for_handle` [data/auth.tsx:361](../../src/data/auth.tsx#L361), `meine_datenabrufe` [data/dataAccess.ts:25](../../src/data/dataAccess.ts#L25), `meine_features` [data/unlock.ts:75](../../src/data/unlock.ts#L75), `my_friend_invite` [data/remote/friends.ts:109](../../src/data/remote/friends.ts#L109), `my_group_invites` [data/groupInvites.ts:27](../../src/data/groupInvites.ts#L27), `open_before_after` [data/remote/beforeAfter.ts:68](../../src/data/remote/beforeAfter.ts#L68), `praise_count` [data/remote/interactions.ts:220](../../src/data/remote/interactions.ts#L220), `public_group` [data/groupRequests.ts:25](../../src/data/groupRequests.ts#L25), `public_showcase` [data/showcase.ts:449](../../src/data/showcase.ts#L449), `public_showcase_slug_of` [data/showcase.ts:1311](../../src/data/showcase.ts#L1311), `public_team_card` [data/teamCards.ts:118](../../src/data/teamCards.ts#L118), `public_team_card_weitergabe` [data/teamCards.ts:147](../../src/data/teamCards.ts#L147), `remove_push_subscription` [data/push.ts:96](../../src/data/push.ts#L96), `rename_challenge_photos` [data/remote/photos.ts:158](../../src/data/remote/photos.ts#L158), `request_group_join` [data/groupRequests.ts:33](../../src/data/groupRequests.ts#L33), `request_group_join_blind` [data/groupRequests.ts:42](../../src/data/groupRequests.ts#L42), `request_showcase_friend` [data/showcase.ts:541](../../src/data/showcase.ts#L541), `routine_feed_paused` [data/calendar.ts:51](../../src/data/calendar.ts#L51), `routine_feed_set_paused` [data/calendar.ts:55](../../src/data/calendar.ts#L55), `routine_feed_token` [data/calendar.ts:40](../../src/data/calendar.ts#L40), `save_person_card` [data/teamCards.ts:249](../../src/data/teamCards.ts#L249), `save_push_subscription` [data/push.ts:76](../../src/data/push.ts#L76), `schaufenster_suche` [data/showcase.ts:1464](../../src/data/showcase.ts#L1464), `set_badge` [data/badges.ts:262](../../src/data/badges.ts#L262), `set_person_card_from_showcase` [data/teamCards.ts:268](../../src/data/teamCards.ts#L268), `set_person_card_hidden` [data/teamCards.ts:278](../../src/data/teamCards.ts#L278), `set_showcase_poster` [data/showcase.ts:1100](../../src/data/showcase.ts#L1100), `set_showcase_posters` [data/showcase.ts:1095](../../src/data/showcase.ts#L1095), `set_showcase_visibility` [data/showcase.ts:405](../../src/data/showcase.ts#L405), `set_team_card_enabled` [data/teamCards.ts:300](../../src/data/teamCards.ts#L300), `showcase_accepts_friends` [data/showcase.ts:428](../../src/data/showcase.ts#L428), `showcase_card_by_key` [data/showcase.ts:457](../../src/data/showcase.ts#L457), `showcase_card_fields` [data/showcase.ts:733](../../src/data/showcase.ts#L733), `showcase_details` [data/showcase.ts:300](../../src/data/showcase.ts#L300), `showcase_founder_hidden` [data/showcase.ts:796](../../src/data/showcase.ts#L796), `showcase_frame` [data/showcase.ts:464](../../src/data/showcase.ts#L464), `showcase_outside_followers` [data/showcase.ts:422](../../src/data/showcase.ts#L422), `showcase_private` [data/showcase.ts:698](../../src/data/showcase.ts#L698), `showcase_schalter` [data/showcase.ts:548](../../src/data/showcase.ts#L548), `showcase_slug_status` [data/showcase.ts:1047](../../src/data/showcase.ts#L1047), `showcase_summary` [data/showcaseCard.ts:52](../../src/data/showcaseCard.ts#L52), `solve_riddle` [data/remote/riddles.ts:65](../../src/data/remote/riddles.ts#L65), `start_before_after` [data/remote/beforeAfter.ts:51](../../src/data/remote/beforeAfter.ts#L51), `start_before_after_timer` [data/remote/beforeAfter.ts:78](../../src/data/remote/beforeAfter.ts#L78), `survey_results` [data/remote/feedback.ts:32](../../src/data/remote/feedback.ts#L32), `sync_challenge_photo_names` [data/remote/photos.ts:162](../../src/data/remote/photos.ts#L162), `take_new_invite_friends` [data/remote/friends.ts:123](../../src/data/remote/friends.ts#L123), `tour_feedback_results` [data/remote/feedback.ts:69](../../src/data/remote/feedback.ts#L69), `withdraw_group_invite` [data/groupInvites.ts:55](../../src/data/groupInvites.ts#L55), `withdraw_group_join` [data/groupRequests.ts:47](../../src/data/groupRequests.ts#L47)
