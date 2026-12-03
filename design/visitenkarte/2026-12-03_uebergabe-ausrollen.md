# Übergabe: Visitenkarte per Mail ausrollen (03.12.2026)

Code ist auf main (PR #863). Damit Mails rausgehen, fehlen zwei Schritte:

1. **Migration** `20261203000200_karte_per_mail.sql` (Projektdateien unter migrationen/) im SQL-Editor ausführen:
   https://supabase.com/dashboard/project/aqxzxpxrshizlaqyjplw/sql/new
   Ohne sie geht die Mail trotzdem raus, aber die Grenzen je Karte zählen nicht.
2. **Edge Function `visitenkarte-mail` neu ausrollen** (Projekt `aqxzxpxrshizlaqyjplw`, verify_jwt **false** wie bisher).
   - Mit Supabase-CLI im Repo-Ordner: `npx supabase functions deploy visitenkarte-mail --project-ref aqxzxpxrshizlaqyjplw --no-verify-jwt`
   - Oder per MCP `deploy_edge_function`: name `visitenkarte-mail`, entrypoint_path `supabase/functions/visitenkarte-mail/index.ts`,
     files mit genau diesen Pfaden und Inhalten von main: `supabase/functions/visitenkarte-mail/index.ts`,
     `supabase/functions/visitenkarte-mail/mail.ts`, `src/data/digitalCard.mjs` (mail.ts importiert sie relativ).

Prüfen: In der App eigene Visitenkarte › Fan › „Per Mail senden“ an eine eigene Zweitadresse, Häkchen „Kopie an mich“ an.
Vor dem Ausrollen meldet die App „Die Mail ging nicht raus“, weil die alte Funktion `art: 'person'` nicht kennt.
