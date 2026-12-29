-- Kopie aus dem Doku-Repo (scripts/sicherung/cron.sql, 2026-12-23), für die Testdatenbank von .github/workflows/migrationen.yml.
-- Zeitpläne aus pg_cron als Befehle zum Wiederanlegen. Der Datenabzug enthält das Schema cron nicht.
select format('select cron.schedule(%L, %L, %L);', jobname, schedule, command) from cron.job order by jobname;
