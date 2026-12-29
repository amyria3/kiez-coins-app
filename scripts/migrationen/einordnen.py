#!/usr/bin/env python3
"""Ordnet Migrationen ein: rein ergänzend oder löschend/umbauend.

Maria Arkadieff, 2026-12-29: Claude darf Migrationen selbst einspielen; bevor etwas Daten löscht oder umbaut,
fragt Claude sie. Dieses Skript ist die technische Sperre dafür (Ablauf: .github/workflows/migrationen.yml).

Aufruf: scripts/migrationen/einordnen.py <datei.sql> ...
Ausgabe: je Datei die Fundstellen. Endet mit 0, wenn alles rein ergänzend ist, mit 3, wenn mindestens eine Datei
löscht oder umbaut (dann braucht der Live-Lauf Marias Freigabe), mit 1 bei einem Fehler.

Geprüft wird alles außer Funktionskörpern (`as $$ … $$`): Was eine Funktion später tut, läuft nicht beim
Einspielen. `do $$ … $$`-Blöcke und Texte für cron.schedule laufen sofort bzw. regelmäßig und werden mitgeprüft.
Im Zweifel lieber einmal zu oft fragen: Ein Fund heißt nur, dass Maria vorher Ja sagt.
"""
import re
import sys

# Was Daten löscht oder umbaut: braucht Marias Ja vor dem Live-Lauf
UMBAU = [
    (r"\bdrop\s+(table|schema|type|domain|materialized\s+view|sequence|extension|owned)\b", "löscht {0}"),
    (r"\balter\s+table\b[^;]*?\bdrop\s+(?!constraint\b|not\s+null\b|default\b|policy\b|trigger\b|identity\b|expression\b)(column\s+)?(if\s+exists\s+)?[\w\"]+",
     "löscht eine Spalte"),
    (r"\btruncate\b", "leert eine Tabelle (truncate)"),
    (r"\bdelete\s+from\b", "löscht Zeilen (delete)"),
    (r"\bupdate\s+(only\s+)?[\w.\"]+\s+(as\s+)?(\w+\s+)?set\b", "ändert vorhandene Zeilen (update)"),
    (r"\bon\s+conflict\b[^;]*?\bdo\s+update\b", "überschreibt vorhandene Zeilen (on conflict do update)"),
    (r"\balter\s+column\b[^;,]*?\b(set\s+data\s+)?type\b", "ändert den Typ einer Spalte"),
    (r"\balter\s+(table|view|materialized\s+view|function|type|schema|sequence)\b[^;]*?\brename\b", "benennt {0} oder Spalte um (rename)"),
    (r"\bdisable\s+row\s+level\s+security\b", "schaltet den Zeilenschutz (RLS) ab"),
    (r"\balter\s+type\b[^;]*?\b(drop|rename)\s+value\b", "ändert Werte einer Aufzählung"),
    (r"\breassign\s+owned\b", "gibt Besitz weiter"),
    (r"\b(concurrently|vacuum)\b", "kann nicht in einer Transaktion laufen"),
]
# Nur zur Info im Bericht, keine Sperre: ändert Verhalten oder Rechte, löscht aber keine Daten
HINWEIS = [
    (r"\bdrop\s+(function|policy|trigger|view|index)\b", "entfernt {0} (wird meist gleich neu angelegt)"),
    (r"\balter\s+table\b[^;]*?\bdrop\s+constraint\b", "entfernt eine Regel (constraint)"),
    (r"\brevoke\b", "nimmt Rechte weg (revoke)"),
    (r"\bgrant\b[^;]*\bto\s+[^;]*\banon\b", "gibt Gästen ohne Anmeldung Rechte (grant … anon)"),
    (r"\bset\s+not\s+null\b", "macht eine Spalte zur Pflicht"),
    (r"\bcron\.(un)?schedule\b", "ändert einen Zeitplan (pg_cron)"),
]


def ohne_funktionskoerper(sql: str) -> str:
    """Entfernt Kommentare und Funktionskörper. Behält Texte in '…' und do-Blöcke."""
    aus, i, n = [], 0, len(sql)
    while i < n:
        c = sql[i]
        if sql.startswith("--", i):
            j = sql.find("\n", i)
            i = n if j < 0 else j
            continue
        if sql.startswith("/*", i):
            j = sql.find("*/", i + 2)
            i = n if j < 0 else j + 2
            aus.append(" ")
            continue
        if c == "'":
            j = i + 1
            while j < n:
                if sql[j] == "'" and j + 1 < n and sql[j + 1] == "'":
                    j += 2
                    continue
                if sql[j] == "'":
                    break
                j += 1
            aus.append(sql[i:j + 1])
            i = j + 1
            continue
        m = re.match(r"\$([A-Za-z_]\w*)?\$", sql[i:])
        if m and (i == 0 or not (sql[i - 1].isalnum() or sql[i - 1] == "_")):
            tag = m.group(0)
            j = sql.find(tag, i + len(tag))
            ende = n if j < 0 else j + len(tag)
            davor = "".join(aus)[-40:].lower()
            if re.search(r"\bas\s*$", davor):
                aus.append(" '…' ")  # Funktionskörper: läuft erst, wenn jemand die Funktion aufruft
            else:
                aus.append(" " + sql[i + len(tag):(j if j >= 0 else n)] + " ")
            i = ende
            continue
        aus.append(c)
        i += 1
    return re.sub(r"\s+", " ", "".join(aus)).lower()


def einordnen(sql: str):
    text = ohne_funktionskoerper(sql)
    umbau, hinweis = [], []
    for muster, satz in UMBAU:
        for m in re.finditer(muster, text):
            umbau.append((satz.format(*(g or "" for g in m.groups())).strip(), m.group(0)[:80]))
    for muster, satz in HINWEIS:
        for m in re.finditer(muster, text):
            hinweis.append((satz.format(*(g or "" for g in m.groups())).strip(), m.group(0)[:80]))
    return umbau, hinweis


def main(dateien):
    if not dateien:
        print("Keine Migration angegeben.")
        return 1
    gesperrt = False
    for d in dateien:
        umbau, hinweis = einordnen(open(d, encoding="utf-8").read())
        name = d.rsplit("/", 1)[-1]
        if umbau:
            gesperrt = True
            print(f"LÖSCHT ODER BAUT UM: {name}")
        else:
            print(f"rein ergänzend: {name}")
        for satz, stelle in umbau:
            print(f"  ! {satz}: {stelle}")
        for satz, stelle in sorted(set(hinweis)):
            print(f"  · {satz}: {stelle}")
    return 3 if gesperrt else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
