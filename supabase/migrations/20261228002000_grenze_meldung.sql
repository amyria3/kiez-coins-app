-- Meldung bei erreichter Aufrufgrenze (Maria Arkadieff, 2026-12-28: ob die Fehlermeldung korrekt funktioniert, „über
-- das komplette System hinweg“). Entscheidung: Documentation, kiez-coins/cra/notaus-und-rollen.md, Teil 3.
--
-- Anmelden mit Deckname: Über der Grenze (30 Nachfragen je 10 Minuten und Anschluss) kam bisher null wie bei einem
-- unbekannten Decknamen. Die App hielt den Decknamen dann für neu, wollte ein Konto anlegen und meldete „Diesen
-- Decknamen gibt es schon“. Wer etwa im WLAN einer Veranstaltung mit vielen anderen sitzt, kam so nicht mehr hinein.
-- Jetzt ein Fehler mit hint 'rate_limit'; die App sagt, wann es weitergeht. Das verrät nichts darüber, welche
-- Decknamen es gibt. Der Fehler nimmt die Zählung dieses einen Aufrufs zurück; der Zähler steht dann schon auf der
-- Grenze, also bleibt es bis zum Ende des Fensters zu.
--
-- Läuft auch mehrfach ohne Fehler.

create or replace function public.login_email_for_handle(p_handle text)
returns text language plpgsql volatile security definer set search_path = '' as $$
begin
  if not private.grenze_anschluss('deckname_anmelden', 30, 600) then
    raise exception 'zu_viele' using errcode = '54000', hint = 'rate_limit';
  end if;
  return (
    select u.email
    from public.profiles p
    join auth.users u on u.id = p.id
    where lower(btrim(p.handle)) = lower(btrim(p_handle))
      and u.email like '%@ohne-mail.kiezcoins.de'
    limit 1
  );
end;
$$;
