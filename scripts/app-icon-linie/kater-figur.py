#!/usr/bin/env python3
"""Kater als Linie, neu aus Marias Figur (2026-12-29, nach ihren sechs Pins von 10:25 bis 10:27 und ihrem Maßstab:
„Proportionen des Gesichts sind wichtiger, als Linien, wenn die Nase nicht passt dann ist sie eben nur ein Punkt“).

Was anders ist als in linie.py (Weg B, Stand 6328e9a7, verworfen):
- Kopf, Ohren, Hals und Schultern sind IHR Pfad (584:410), am Kreis abgeschnitten, nicht 17 von Hand gesetzte Punkte.
  Ihre Figur ist kein gerader Schlauch: unter den Augen am schmalsten, dann weitet sie sich bis zu den Schultern stetig.
- Augen sind der obere Bogen IHRER Mandel (584:413/418), abgeschnitten, wo sie hinter das Glas tritt; Pupille ihr Schlitz
  von der Spitze bis auf den Glasrand (verdeckt endet an der vorderen Linie).
- Nase und Mund sitzen, wo sie bei ihr sitzen (Form 584:1823: Nase am Brillensteg, Mund darunter), drei Lösungen.
- Der Kreis trägt das Radiusprofil des Klartext-Lupenglases (von Maria abgenommen): dieselbe Hand, kein Zufallszittern.
- Gläser und Steg: ihre Glasformen als ein Strich (wie Weg A).
Aufruf: python3 kater-figur.py <figma-vektoren.json> <klartext-search.json> <ausgabe-ordner>
"""
import json, math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import linie as L

def kuerzen(sub, laenge, anfang=True, ende=True):
    """Offenen Pfad an den Enden um laenge kürzen (für Enden, die auf einer vorderen Linie liegen: Kappe bis zur Mittellinie)."""
    def trim_front(sub):
        s = sub[0]; pts = [L.bez(s, k / 48) for k in range(49)]; acc = 0
        for k in range(48):
            d = math.hypot(pts[k+1][0]-pts[k][0], pts[k+1][1]-pts[k][1])
            if acc + d >= laenge:
                t = (k + (laenge - acc) / d) / 48
                return [L.split(s, t)[1]] + sub[1:]
            acc += d
        return sub[1:] if len(sub) > 1 else sub
    out = list(sub)
    if anfang: out = trim_front(out)
    if ende:
        rev = [(('L', s[2], s[1]) if s[0] == 'L' else ('C', s[4], s[3], s[2], s[1])) for s in reversed(out)]
        rev = trim_front(rev)
        out = [(('L', s[2], s[1]) if s[0] == 'L' else ('C', s[4], s[3], s[2], s[1])) for s in reversed(rev)]
    return out

def kreis_schnitt(sub, c, r):
    """Wo der Pfad den Kreis (Mitte c, Radius r) kreuzt: Liste (si, t, Punkt) in Pfadrichtung."""
    pts = L.flatten(sub, 48); out = []
    for i in range(len(pts) - 1):
        (si, t0, p), (sj, t1, q) = pts[i], pts[i+1]
        d0 = math.hypot(p[0]-c[0], p[1]-c[1]) - r; d1 = math.hypot(q[0]-c[0], q[1]-c[1]) - r
        if d0 * d1 < 0:
            u = d0 / (d0 - d1); tt = t0 + u * ((t1 - t0) if sj == si else (1 - t0))
            out.append((si, min(tt, 1.0), (p[0] + u*(q[0]-p[0]), p[1] + u*(q[1]-p[1]))))
    return out

# Rahmenkreis: linie.kreis_lupe (Profil des Klartext-Lupenglases), dieselbe Funktion wie beim Kalender.
def main():
    V = json.load(open(sys.argv[1]))['kater']; LUPE = json.load(open(sys.argv[2])); OUT = sys.argv[3].rstrip('/')
    os.makedirs(OUT + '/varianten', exist_ok=True); os.makedirs(OUT + '/pruefung', exist_ok=True)
    S = []
    F = V['frame']
    X = lambda key: L.apply(L.parse(V[key]['d'])[0], L.xf(V[key]['m'], F))
    body = X('body'); gl = X('glas_l'); gr = X('glas_r')
    teile = L.kater(V, [])['parts']
    P = lambda x, y: L.xf(V['nase_mund']['m'], F)((x, y))
    # Kreis wie bisher: 60 dp samt Strich, Mitte und Radius aus linie.py (Kopf etwa 0,6 des Durchmessers)
    cK, rK = (482, 500), 620
    uK = (2 * rK) / (L.KREIS_DP - L.FEDER_DP); stK = L.FEDER_DP * uK
    # Kreis mit dem Profil des Lupenglases; so stark wie nötig, dass die Kreisprüfung besteht
    staerke = float(os.environ.get('KREIS_STAERKE', '0.5'))
    ring_p = L.kreis_lupe(cK[0], cK[1], rK, drehung=0.7, staerke=staerke)
    L.kreis_pruefen('Kater (Lupenprofil %.2f)' % staerke, ring_p)
    ring = L.smooth_closed(ring_p)
    S.append(('Kater', 'von Hand', 'Kreis: 24 Punkte, Radius je Winkel wie beim Klartext-Lupenglas (Abstand der Lupenlinie von ihrer Mitte, relativ), Profil um 0,7 rad gedreht, Stärke %.1f; so bekommt der Kreis die Wendestellen einer von Hand gezogenen Rundung statt einer gerechneten Ovalform.' % staerke))
    # Kopf, Hals, Schultern: ihr Pfad, abgeschnitten, wo er den Kreis erreicht (Ende einen halben Strich vor der Kreislinie)
    cr = kreis_schnitt(body, cK, rK - stK / 2)
    assert len(cr) == 2, ('Körper kreuzt den Kreis %d-mal' % len(cr), [c[2] for c in cr])
    (si0, t0, p0), (si1, t1, p1) = cr
    a = L.cut(body, si0, t0, si1, t1); b = L.cut(body, si1, t1, si0, t0)
    kopf = a if L.ymin_at(a) < L.ymin_at(b) else b
    kx0, ky0, kx1, ky1 = L.bbox([kopf])
    S.append(('Kater', 'gerechnet', 'Kopf samt Ohren, Hals und Schultern = ihr Pfad 584:410, am Kreis abgeschnitten (Schnitt links %.0f/%.0f, rechts %.0f/%.0f). Ihre Proportionen, gemessen: Kopf unter den Augen am schmalsten (675 bei y 400), 710 am Halsansatz (y 680), dann stetig breiter bis 1000 an den Schultern (y 1240); Ohrspitzen y 64, Gesicht: Augenlider y 347–549, Brille 439–619, Nase und Mund 510–707, also Mitte des Gesichts bei 0,30 bis 0,69 der Kopfhöhe (Ohrspitze bis Halsansatz).' % (p0 + p1)))
    # Brille: ihre zwei Gläser als ein Strich mit Steg (Weg A), vorn, läuft durch
    brille = L.brille_ein_strich(gl, gr, dip=18); glas_d = L.d_of(brille)
    # Augen: oberer Bogen ihrer Lidmandel über dem Glas, Enden auf dem Glasrand (Kappe bis zur Mittellinie); Pupille von der
    # Spitze ihres Schlitzes bis auf den Glasrand
    augen = [L.d_of(kuerzen(lid, stK / 2)) for lid in teile['lids']]
    pupillen = []
    for (ptop, pbot), lid in zip(teile['pups'], teile['lids']):
        x = ptop[0]; rim = pbot[1] + 10   # kater(): pbot = rim - 10
        # Oberkante: ihr Schlitz beginnt y0+6; unter dem Lidbogen muss Luft bleiben (0,3 Strich zur Innenkante des Bogens)
        lid_y = min(p[1] for _, _, p in L.flatten(lid, 16) if abs(p[0] - x) < 20)
        oben = max(ptop[1] - 6 + stK * 0.2, lid_y + stK * 1.3)
        unten = rim - stK / 2
        if unten - oben < stK * 0.6: raise SystemExit('Pupille bei x %.0f: zu wenig Platz zwischen Lid und Glas (%.1f Striche)' % (x, (unten-oben)/stK))
        pupillen.append(L.poly_d([(x, oben), (x, unten)]))
    S.append(('Kater', 'gerechnet', 'Augen: ihre Lidmandeln (584:413, 584:418) sind 250 breit und 200 hoch und reichen 100 über das Glas hinauf; sichtbar ist nur der Bogen über dem Glasrand, beide Enden auf dem Rand. Pupille: ihr Schlitz von knapp unter der Spitze bis auf den Glasrand (dahinter verdeckt). Keine erfundene Kuppel mehr.'))
    # Nase und Mund an ihrer Stelle (Form 584:1823: Nasenstrich oben am Steg der Brille y 510–530, Steg bis 675, Mund 660–707)
    nase_strich = [P(36, 16), P(60, 10), P(96, 6), P(120, 8)]
    steg = [P(80, 40), P(80, 160)]
    mund = [P(10, 157), P(22, 176), P(50, 174), P(80, 165), P(110, 172), P(135, 170), P(146, 160)]
    mund_d = L.smooth_d(mund)
    nasen_punkt = P(80, 34)
    loesungen = {
        'nase-strich': lambda: [L.poly_d(L.anschluss(steg, [L.smooth_d(nase_strich), mund_d], stK, nah=1.5)), mund_d] + L.verdeckt(L.smooth_d(nase_strich), stK, vorne_linien=[glas_d]),
        'nase-punkt':  lambda: [L.tupfer(nasen_punkt), mund_d],
        'nur-mund':    lambda: [mund_d],
        'punkt-steg':  lambda: [L.tupfer(nasen_punkt), L.poly_d(L.anschluss([(nasen_punkt[0], nasen_punkt[1] + stK * 0.5), steg[1]], [mund_d], stK, nah=1.5, enden=(-1,))), mund_d],
    }
    S.append(('Kater', 'von Hand', 'Nase und Mund an ihrer Stelle, drei Lösungen: (1) ihr Nasenstrich am Brillensteg (hinter den Gläsern, sichtbar nur die Mitte), Steg, Mund; (2) Nase nur ein Punkt unter dem Steg, Mund darunter (ihr Satz 10:27); (3) nur der Mund, der Brillensteg steht für die Nase. Dazu in varianten/: Punkt mit Steg zum Mund.'))
    # Kopflinie: wo ein Glas auf ihr liegt, setzt sie aus; Enden am Kreis
    kopf_d = L.d_of(kuerzen(kopf, stK / 2, anfang=False, ende=False))
    kopf_frei = L.verdeckt(kopf_d, stK, vorne_linien=[glas_d])
    for name, fn in loesungen.items():
        nm = fn()
        ebenen = [('Kreis', [ring], 1, False), ('Brille', [glas_d], 1, True), ('Augen', augen + pupillen, None, False),
                  ('Nase und Mund', nm, None, False), ('Kopf', kopf_frei, None, False)]
        if not L.ebenen_pruefen('Kater %s' % name, ebenen, stK): raise SystemExit('Ebenenprüfung rot: ' + name)
        paths = [d for _, ds, _, _ in ebenen for d in ds]
        pfad = ('%s/kater-B-themen.svg' % OUT) if name == 'nase-strich' else ('%s/varianten/kater-F-%s.svg' % (OUT, name))
        open(pfad, 'w').write(L.svg(paths, None, stK, u=uK))
        open('%s/varianten/kater-F-%s.svg' % (OUT, name), 'w').write(L.svg(paths, None, stK, u=uK))
    # Abgleich: neue Fassung über ihrem Original (ihr Körperpfad, Gläser, Lider, Nase-Mund-Form als dünne rote Linien)
    rot = [L.d_of(body, True), L.d_of(gl, True), L.d_of(gr, True), L.d_of(X('lid_l'), True), L.d_of(X('lid_r'), True), L.d_of(X('pup_l'), True), L.d_of(X('pup_r'), True), L.d_of(X('nase_mund'), True)]
    paths = [ring, glas_d] + augen + pupillen + loesungen['nase-strich']() + kopf_frei
    s_ = L.svg(paths, None, stK, u=uK)
    s_ = s_.replace('</svg>', '<g fill="none" stroke="#E0553A" stroke-opacity="0.8" stroke-width="%.1f" stroke-linecap="round">%s</g></svg>' % (stK * 0.25, ''.join('<path d="%s"/>' % d for d in rot)))
    open('%s/pruefung/kater-F-original.svg' % OUT, 'w').write(s_)
    json.dump({'schritte': S, 'kreis_profil_staerke': staerke, 'strich': stK, 'kreis': [cK, rK]}, open('%s/schritte-figur.json' % OUT, 'w'), indent=1, ensure_ascii=False)
    for s in S: print('%-9s %-10s %s' % s)

if __name__ == '__main__': main()
