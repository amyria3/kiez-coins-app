#!/usr/bin/env python3
"""Kater für das große Android-Icon aus Marias eigener Fassung in Figma (Rahmen 598:337, Gruppe „Entwurf, Linien“ und ihr neuer
Kopfpfad 600:6; Maria 2026-12-29, 10:51 Berlin: „ich habe das Icon für sw aktualisiert, die Liniendicke muss angepasst und gewählt
werden. Der Kreis muss handgezeichnet werden. Kalender sw muss angepasst werden“).
Ihre Formen bleiben, wie sie sind (kein Umformen, kein Glätten, keine Anschlüsse): Dieses Skript tauscht nur den Kreis gegen
linie.kreis_lupe (die Hand des Klartext-Lupenglases) und setzt die Feder in dp. Läuft bei einer Stärke etwas zu, meldet es das
und formt nicht um (Vorgabe des Koordinators 10:51).
Aufruf: FEDER_DP=1.5 python3 kater-figma.py maria-598-337-teile.json <out>
  liest: die Teile, wie sie use_figma aus dem Rahmen gelesen hat (id, name, x, y, Matrix, vectorPaths; Koordinaten relativ zum Rahmen)
  schreibt: <out>/kater-B-themen.svg (+ data-hoehe-dp), <out>/pruefung/kater-figma-bericht.txt, <out>/schritte-figma.json
"""
import json, math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import linie as L

KREIS_DP = L.KREIS_DP
FEDER_DP = float(os.environ.get('FEDER_DP', '1.5'))

def main():
    T = json.load(open(sys.argv[1])); OUT = sys.argv[2].rstrip('/'); os.makedirs(OUT + '/pruefung', exist_ok=True)
    teile = {}
    for n in T['teile']:
        a, c, b, d = n['m']; tx, ty = n['x'], n['y']
        fn = lambda p, a=a, b=b, c=c, d=d, tx=tx, ty=ty: (a*p[0] + c*p[1] + tx, b*p[0] + d*p[1] + ty)
        subs = [L.apply(sub, fn) for p in n['paths'] for sub in L.parse(p['d'])]
        teile.setdefault(n['name'] if n['id'] != '600:6' else 'Kopf', []).append((n['id'], subs))
    def ds(name): return [L.d_of(sub) for _, subs in teile[name] for sub in subs]
    # Kreis: Mitte und Radius ihres (noch gerechneten) Kreises 598:536, neu gezogen mit der Hand der Lupe
    kp = [p for _, subs in teile['Kreis'] for sub in subs for _, _, p in L.flatten(sub, 16)]
    x0, x1 = min(p[0] for p in kp), max(p[0] for p in kp); y0, y1 = min(p[1] for p in kp), max(p[1] for p in kp)
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2; r, ry = (x1 - x0) / 2, (y1 - y0) / 2   # ihr Kreisfeld ist breiter als hoch (1259 × 1214); das bleibt
    ring_p = L.kreis_lupe(cx, cy, r, drehung=0.7, ry=ry); ok_k = L.kreis_pruefen('Kater (Figma, Lupenprofil)', ring_p); ring = L.smooth_closed(ring_p)
    u = (2 * r) / (KREIS_DP - FEDER_DP); st = FEDER_DP * u
    buegel = ds('Bügel links')            # Maria hat den linken Bügel kopiert und rechts gesetzt; beide heißen in Figma „Bügel links“
    augen = ds('Auge links')              # ebenso die Augen
    pupillen = ds('Pupille links') + ds('Pupille rechts')
    ebenen = [('Kreis', [ring], 1, False), ('Brille', ds('Brille') + buegel, None, True),   # Stückzahl der Brille ist ihre Sache, nicht geprüft

              ('Augen', augen + pupillen, None, False), ('Nase und Mund', ds('Nase') + ds('Nasensteg') + ds('Mund'), None, False), ('Kopf', ds('Kopf'), None, False)]
    bericht = []
    import io, contextlib
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf): ok_e = L.ebenen_pruefen('Kater (Marias Figma-Fassung)', ebenen, st)
    print(buf.getvalue(), end=''); bericht.append(buf.getvalue().strip())
    # Läuft etwas zu? Geschlossene Formen brauchen innen Luft, kurze Striche werden mit der Kappe zum Punkt. Offene Linien zählen nicht.
    for name, dd, _, _ in ebenen:
        for d in dd:
            for sub in L.parse(d):
                P = [p for _, _, p in L.flatten(sub, 16)]
                w = max(p[0] for p in P) - min(p[0] for p in P); h = max(p[1] for p in P) - min(p[1] for p in P)
                geschlossen = math.hypot(P[0][0] - P[-1][0], P[0][1] - P[-1][1]) < 0.5 * st
                if max(w, h) < 1.2 * st: bericht.append('%s: Strich %.0f×%.0f, kürzer als 1,2 Striche (%.0f): wird bei %.2f dp ein Punkt' % (name, w, h, 1.2 * st, FEDER_DP))
                elif geschlossen and min(w, h) < 2.0 * st: bericht.append('%s: geschlossene Form %.0f×%.0f, innen %.1f Striche Luft: läuft bei %.2f dp zu' % (name, w, h, max(0, min(w, h) / st - 1), FEDER_DP))
    # Variante nach ihrer Regel vom 29.12., 10:00 (vorn läuft durch, hinten endet mit Lücke): die Kopflinie setzt aus, wo sie
    # hinter der Brille liegt. Keine Form wird geändert, nur die Linie unterbrochen; die Hauptfassung bleibt ihre Linie am Stück.
    kopf_l = [p for d in ds('Kopf') for p in L.verdeckt(d, st, vorne_linien=ds('Brille') + buegel)]
    ebenen_l = ebenen[:-1] + [('Kopf', kopf_l, None, False)]
    buf2 = io.StringIO()
    with contextlib.redirect_stdout(buf2): ok_l = L.ebenen_pruefen('Kater (Figma, Kopf hinter der Brille mit Lücke)', ebenen_l, st)
    print(buf2.getvalue(), end=''); bericht.append(buf2.getvalue().strip())
    os.makedirs(OUT + '/varianten', exist_ok=True)
    open(OUT + '/varianten/kater-B-themen-luecke-am-glas.svg', 'w').write(L.svg([d for _, dd, _, _ in ebenen_l for d in dd], None, st, u=u))
    flach = [d for _, dd, _, _ in ebenen for d in dd]
    open(OUT + '/kater-B-themen.svg', 'w').write(L.svg(flach, None, st, u=u))
    kopf = '\n'.join(['Kater aus Marias Figma-Fassung 598:337, Feder %.2f dp (Strich %.1f Rahmeneinheiten, 1 dp = %.1f), Kreis %.0f dp samt Strich, Mitte %.0f/%.0f, Radius %.0f' % (FEDER_DP, st, u, KREIS_DP, cx, cy, r), 'Kreis: %s' % ('ok' if ok_k else 'ROT'), 'Ebenen: %s' % ('ok' if ok_e else 'ROT (ihre Formen bleiben, Befund gemeldet)')])
    open(OUT + '/pruefung/kater-figma-bericht.txt', 'w').write(kopf + '\n' + '\n'.join(bericht) + '\n')
    S = [('Kater', 'übernommen', 'Marias Fassung aus Figma (Rahmen 598:337, gelesen 2026-12-29 ~10:55): Kopf mit Ohren und Schultern (ihr neuer Pfad 600:6), Brille, zwei Bügel, zwei Augenbögen, zwei Pupillenstriche, Nase, Nasensteg, Mund, alles unverändert, Figma-Strich 20 px (≈ %.2f dp bei diesem Kreis).' % (20 / u)),
         ('Kater', 'von Hand', 'Kreis an der Stelle und in der Breite und Höhe ihres Kreises (%.0f × %.0f, breiter als hoch) neu mit dem Radiusprofil des Klartext-Lupenglases (kreis_lupe), %d Punkte.' % (2*r, 2*ry, len(ring_p))),
         ('Kater', 'gerechnet', 'Feder %.2f dp: 1 dp = %.1f Rahmeneinheiten (Kreis %.0f dp samt Strich). %s' % (FEDER_DP, u, KREIS_DP, ' '.join(bericht[1:]) or 'Nichts läuft zu.'))]
    json.dump(S, open(OUT + '/schritte-figma.json', 'w'), ensure_ascii=False, indent=1)
    print(kopf); print('\n'.join(bericht[1:]))

if __name__ == '__main__': main()
