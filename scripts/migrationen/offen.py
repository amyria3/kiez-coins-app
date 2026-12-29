#!/usr/bin/env python3
"""Welche Migrationen sind noch nicht live? (für .github/workflows/migrationen.yml)

Aufruf: scripts/migrationen/offen.py <buch.txt>
  buch.txt: Zeilen „<datei> <sha256>“ aus migrationen.eingespielt der Live-Datenbank (leer, solange es das Buch nicht gibt).
Gibt die offenen Dateien in Reihenfolge aus, eine je Zeile. Offen ist, was in supabase/migrations liegt und weder in
supabase/migrationen-von-hand.txt noch im Buch steht. Die Supabase-eigene Liste (supabase_migrations) taugt dafür
nicht: Sie kennt nur 32 der 244 Dateien, und elf Nummern gibt es doppelt (Befund 2026-12-29).
Warnt, wenn eine schon eingespielte Datei seither geändert wurde; die wird nicht noch einmal eingespielt.
"""
import hashlib, pathlib, re, sys

wurzel = pathlib.Path(__file__).resolve().parents[2]
mig = wurzel / "supabase" / "migrations"
von_hand = {z.strip() for z in (wurzel / "supabase" / "migrationen-von-hand.txt").read_text().splitlines()
            if z.strip() and not z.startswith("#")}
buch = {}
for z in pathlib.Path(sys.argv[1]).read_text().splitlines():
    if z.strip():
        datei, sha = (z.split() + [""])[:2]
        buch[datei] = sha
for d in sorted(mig.glob("*.sql")):
    if d.name in von_hand:
        continue
    if not re.fullmatch(r"[0-9]{14}_[a-z0-9_]+\.sql", d.name):
        sys.exit(f"Ungültiger Name einer Migration: {d.name} (erlaubt: 14 Ziffern, _, a-z, 0-9, _)")
    sha = hashlib.sha256(d.read_bytes()).hexdigest()
    if d.name in buch:
        if buch[d.name] != sha:
            print(f"::warning file=supabase/migrations/{d.name}::Schon eingespielt, seither geändert. "
                  "Wird nicht noch einmal eingespielt; Änderungen gehören in eine neue Migration.", file=sys.stderr)
        continue
    print(d.name)
