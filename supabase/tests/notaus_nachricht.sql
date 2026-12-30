-- Prüft den Notaus-Schalter `nachricht_ki` (Migration 20261230000100): Zeile da, aus = false, Häkchen = true.
-- Bricht mit „FAIL: …“ ab. Läuft in einer Transaktion und wird zurückgerollt.
begin;
do $$
begin
  if not exists (select 1 from public.notaus where key = 'nachricht_ki') then raise exception 'FAIL: Zeile nachricht_ki fehlt'; end if;
  if public.notaus_aus('nachricht_ki') then raise exception 'FAIL: nachricht_ki ist ohne Häkchen abgeschaltet'; end if;
  update public.notaus set abgeschaltet = true where key = 'nachricht_ki';
  if not public.notaus_aus('nachricht_ki') then raise exception 'FAIL: Häkchen bei nachricht_ki wirkt nicht'; end if;
end;
$$;
rollback;
