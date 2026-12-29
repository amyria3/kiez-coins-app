#!/usr/bin/env python3
"""Verdeckt Teile von SUPABASE_DB_URL im Protokoll des Laufs (GitHub verdeckt von sich aus nur das ganze Secret).

Das Repo ist öffentlich und damit die Protokolle. Nennt psql in einer Fehlermeldung Rechner oder Benutzer, erscheinen
sie als ***. Gibt nichts aus außer den Befehlen ::add-mask::, die GitHub selbst nicht anzeigt.
"""
import os
import urllib.parse as u

roh = os.environ.get("SUPABASE_DB_URL", "").strip()
v = u.urlsplit(roh)
teile = {v.hostname, v.username, v.password, u.unquote(v.password or ""), (v.username or "").split(".")[-1]}
for t in sorted(x for x in teile if x and len(x) >= 4):
    print(f"::add-mask::{t}")
