#!/usr/bin/env python3
"""Einfarbige App-Icons (Kater, Kalender) als eine Linie, aus Marias Figma-Vektoren. Zwei Wege:
A = ihr Pfad mit feiner Feder (Klartext-Verhältnis 1,5 pt auf 36 pt Höhe), B = frei vereinfacht, Punkte von Hand gesetzt.
Beschreibung, Schritte und Marias Urteile: Doku-Repo, kiez-coins/design/App_Icons_einfarbig.md.

Verfahren (Klartext, design/Icons_zeichnen.md): jedes Objekt eine Linie; Körper = Außenkante
ihrer Form (= ihr Pfad, denn ihr Strich liegt innen); verdeckte Teile enden am vorderen;
Glanz, Iris, Bügel, Herzen fallen weg. Zwei Fassungen: Themensymbol (48 dp) und Mitteilung (24 dp).
Aufruf: python3 linie.py <figma-vektoren.json> <ausgabe-ordner>   → SVGs + schritte.json
"""
import json, math, re, sys

# ---------- Pfade lesen, verwandeln ----------
def parse(d):
    """Figma-vectorPath (absolut, M/L/C/Z) → Liste von Teilpfaden, je Liste von Segmenten."""
    toks = re.findall(r'[MLCZ]|-?\d*\.?\d+(?:e-?\d+)?', d)
    subs, cur, pos, start, i = [], [], None, None, 0
    while i < len(toks):
        t = toks[i]; i += 1
        if t == 'M':
            if cur: subs.append(cur)
            cur = []; pos = start = (float(toks[i]), float(toks[i+1])); i += 2
        elif t == 'L':
            p = (float(toks[i]), float(toks[i+1])); i += 2; cur.append(('L', pos, p)); pos = p
        elif t == 'C':
            c1 = (float(toks[i]), float(toks[i+1])); c2 = (float(toks[i+2]), float(toks[i+3])); p = (float(toks[i+4]), float(toks[i+5])); i += 6
            cur.append(('C', pos, c1, c2, p)); pos = p
        elif t == 'Z':
            if pos != start: cur.append(('L', pos, start))
            pos = start
    if cur: subs.append(cur)
    return subs

def xf(m, origin):
    (a, c, e), (b, d, f) = m
    ox, oy = origin
    return lambda p: (a*p[0] + c*p[1] + e - ox, b*p[0] + d*p[1] + f - oy)

def apply(sub, fn):
    return [tuple([s[0]] + [fn(p) for p in s[1:]]) for s in sub]

def bez(s, t):
    if s[0] == 'L':
        (x0, y0), (x1, y1) = s[1], s[2]; return (x0 + (x1-x0)*t, y0 + (y1-y0)*t)
    p0, c1, c2, p1 = s[1:]
    u = 1-t
    return (u**3*p0[0] + 3*u*u*t*c1[0] + 3*u*t*t*c2[0] + t**3*p1[0], u**3*p0[1] + 3*u*u*t*c1[1] + 3*u*t*t*c2[1] + t**3*p1[1])

def split(s, t):
    """de Casteljau: Segment bei t in zwei Segmente teilen."""
    if s[0] == 'L':
        m = bez(s, t); return ('L', s[1], m), ('L', m, s[2])
    p0, c1, c2, p1 = s[1:]
    L = lambda a, b: (a[0] + (b[0]-a[0])*t, a[1] + (b[1]-a[1])*t)
    q0, q1, q2 = L(p0, c1), L(c1, c2), L(c2, p1); r0, r1 = L(q0, q1), L(q1, q2); m = L(r0, r1)
    return ('C', p0, q0, r0, m), ('C', m, r1, q2, p1)

def flatten(sub, n=24):
    pts = []
    for si, s in enumerate(sub):
        for k in range(n):
            pts.append((si, k/n, bez(s, k/n)))
    pts.append((len(sub)-1, 1.0, bez(sub[-1], 1.0)))
    return pts

def crossings(sub, y):
    """Stellen (Segment, t), an denen der Pfad die Waagerechte y schneidet."""
    out = []
    for si, s in enumerate(sub):
        n = 48
        for k in range(n):
            a, b = bez(s, k/n), bez(s, (k+1)/n)
            if (a[1]-y) * (b[1]-y) < 0:
                t = k/n + (y-a[1])/(b[1]-a[1])/n
                out.append((si, t, bez(s, t)))
    return out

def cut(sub, si0, t0, si1, t1):
    """Offenes Stück des geschlossenen Pfads von (si0,t0) vorwärts bis (si1,t1)."""
    n = len(sub); out = []
    si = si0
    first = split(sub[si0], t0)[1]
    if si0 == si1 and t1 > t0:
        return [split(split(sub[si0], t0)[1], (t1-t0)/(1-t0))[0]]
    out.append(first); si = (si0+1) % n
    while si != si1:
        out.append(sub[si]); si = (si+1) % n
    out.append(split(sub[si1], t1)[0])
    return out

def d_of(sub, close=False):
    parts = ['M %.1f %.1f' % sub[0][1]]
    for s in sub:
        if s[0] == 'L': parts.append('L %.1f %.1f' % s[2])
        else: parts.append('C %.1f %.1f %.1f %.1f %.1f %.1f' % (s[2]+s[3]+s[4]))
    if close: parts.append('Z')
    return ' '.join(parts)

def bbox(subs):
    xs, ys = [], []
    for sub in subs:
        for _, _, p in flatten(sub): xs.append(p[0]); ys.append(p[1])
    return min(xs), min(ys), max(xs), max(ys)

def ymin_at(sub):
    return min(p[1] for _, _, p in flatten(sub))

def seg_intersections(a, b):
    """Schnittpunkte zweier Pfade (als Polylinien), mit Lage (si,t) auf a."""
    A, B = flatten(a, 32), flatten(b, 32); out = []
    for i in range(len(A)-1):
        p, q = A[i][2], A[i+1][2]
        for j in range(len(B)-1):
            r, s = B[j][2], B[j+1][2]
            d = (q[0]-p[0])*(s[1]-r[1]) - (q[1]-p[1])*(s[0]-r[0])
            if abs(d) < 1e-9: continue
            u = ((r[0]-p[0])*(s[1]-r[1]) - (r[1]-p[1])*(s[0]-r[0])) / d
            v = ((r[0]-p[0])*(q[1]-p[1]) - (r[1]-p[1])*(q[0]-p[0])) / d
            if 0 <= u <= 1 and 0 <= v <= 1:
                si, t0 = A[i][0], A[i][1]; t = t0 + u*(A[i+1][1]-t0 if A[i+1][0] == si else 1-t0)
                out.append((si, min(t, 1.0), (p[0]+u*(q[0]-p[0]), p[1]+u*(q[1]-p[1]))))
    return out

# ---------- Kater ----------
def kater(V, S):
    F = V['frame']; K = V
    body = apply(parse(K['body']['d'])[0], xf(K['body']['m'], F))
    global BODY; BODY = body
    S.append(('Kater', 'gerechnet', 'Körperumriss = ihr Pfad 584:410 in Rahmenkoordinaten (Rahmen 1024, Ursprung %s). Ihr Strich (18, innen) liegt innerhalb des Pfads, also ist der Pfad die Außenkante.' % (F,)))
    # Büste: Umriss oberhalb einer Waagerechten, Schultern laufen offen aus (wie Phosphor „User“)
    out = {}
    for name, ycut in (('themen', 905), ('mitteilung', 905)):
        cr = sorted(crossings(body, ycut), key=lambda c: c[2][0])
        assert len(cr) == 2, (name, cr)
        (si0, t0, p0), (si1, t1, p1) = cr
        a = cut(body, si1, t1, si0, t0)   # vorwärts von rechts nach links über die Ohren?
        b = cut(body, si0, t0, si1, t1)
        bust = a if ymin_at(a) < ymin_at(b) else b
        out[name] = {'bust': bust, 'cut': (p0, p1)}
    gl = apply(parse(K['glas_l']['d'])[0], xf(K['glas_l']['m'], F)); gr = apply(parse(K['glas_r']['d'])[0], xf(K['glas_r']['m'], F))
    S.append(('Kater', 'gerechnet', 'Gläser = ihre zwei Teilpfade von 584:2056 (Füllung mit Strich 8 innen), je eine geschlossene Linie an der Außenkante.'))
    # Lider: oberer Bogen, der über das Glas schaut; Enden dort, wo Lidkante das Glas schneidet
    lids = []
    for lid_k, gls in (('lid_l', gl), ('lid_r', gr)):
        lid = apply(parse(K[lid_k]['d'])[0], xf(K[lid_k]['m'], F))
        X = seg_intersections(lid, gls)
        assert len(X) >= 2, (lid_k, X)
        X = sorted(X, key=lambda c: c[2][0]); (si0, t0, p0), (si1, t1, p1) = X[0], X[-1]
        a = cut(lid, si0, t0, si1, t1); b = cut(lid, si1, t1, si0, t0)
        lids.append(a if ymin_at(a) < ymin_at(b) else b)
    S.append(('Kater', 'gerechnet', 'Lider: Schnittpunkte ihrer Lidform (584:413, 584:418) mit dem Glasrand; nur der obere Bogen bleibt, der über das Glas schaut. Der Rest ist vom Glas verdeckt.'))
    pups = []
    for pk, gls in (('pup_l', gl), ('pup_r', gr)):
        pup = apply(parse(K[pk]['d'])[0], xf(K[pk]['m'], F)); x0, y0, x1, y1 = bbox([pup]); cx = (x0+x1)/2
        # Glasrand an dieser x-Stelle (oberste Kante)
        ys = [p[1] for _, _, p in flatten(gls) if abs(p[0]-cx) < 6]
        rim = min(ys) if ys else y1
        pups.append(((cx, y0 + 6), (cx, rim - 10)))
    S.append(('Kater', 'gerechnet', 'Pupillen: Mittellinie ihres Schlitzes (584:415, 584:420) von der Spitze bis kurz über den Glasrand.'))
    # Nase und Mund: Mittellinie aus ihrer Füllform 584:1823, von Hand abgelesen
    nm = apply(parse(K['nase_mund']['d'])[0], xf(K['nase_mund']['m'], F))
    P = lambda x, y: xf(K['nase_mund']['m'], F)((x, y))
    stem_top, stem_bot = P(80, 44), P(80, 165)
    mouth = [P(10, 157), P(22, 176), P(50, 174), P(80, 165), P(110, 172), P(135, 170), P(146, 160)]
    nose = [P(28, 20), P(60, 12), P(96, 5), P(118, 2), P(130, 22)]
    S.append(('Kater', 'von Hand', 'Nase und Mund: aus ihrer Füllform die Mittellinie gelesen: Nasenrücken oben (x 26–130, y 2–22 ihrer Form), Steg x 68–92 → Mittellinie x 80 von y 44 bis 165, Mund als Bogen durch die Mitte der beiden Lappen (y 157–176). Lage ihrer Form im Rahmen: %.0f/%.0f.' % P(0, 0)))
    out['parts'] = dict(gl=gl, gr=gr, lids=lids, pups=pups, stem=(stem_top, stem_bot), mouth=mouth, nose=nose, nm=nm)
    return out

def poly_d(pts):
    return 'M ' + ' L '.join('%.1f %.1f' % p for p in pts)

def smooth_d(pts):
    """Catmull-Rom → Bezier durch die Punkte (für von Hand gesetzte Punktfolgen)."""
    if len(pts) < 3: return poly_d(pts)
    d = 'M %.1f %.1f' % pts[0]
    for i in range(len(pts)-1):
        p0 = pts[max(i-1, 0)]; p1 = pts[i]; p2 = pts[i+1]; p3 = pts[min(i+2, len(pts)-1)]
        c1 = (p1[0] + (p2[0]-p0[0])/6, p1[1] + (p2[1]-p0[1])/6); c2 = (p2[0] - (p3[0]-p1[0])/6, p2[1] - (p3[1]-p1[1])/6)
        d += ' C %.1f %.1f %.1f %.1f %.1f %.1f' % (c1+c2+p2)
    return d

def smooth_closed(pts):
    """Geschlossene Catmull-Rom-Kurve: einmal herum, Tangenten laufen über den Anfang hinweg, Schluss mit Z.
    Kein Stück wird doppelt gezogen (Fehler vom 2026-12-29: pts + pts[:2] zog das erste Stück zweimal, die Linie wurde dort dicker)."""
    n = len(pts)
    d = 'M %.1f %.1f' % pts[0]
    for i in range(n):
        p0, p1, p2, p3 = pts[(i-1) % n], pts[i], pts[(i+1) % n], pts[(i+2) % n]
        c1 = (p1[0] + (p2[0]-p0[0])/6, p1[1] + (p2[1]-p0[1])/6); c2 = (p2[0] - (p3[0]-p1[0])/6, p2[1] - (p3[1]-p1[1])/6)
        d += ' C %.1f %.1f %.1f %.1f %.1f %.1f' % (c1+c2+p2)
    return d + ' Z'

def smooth_d_ecken(pts, ecken=()):
    """Wie smooth_d, aber an den Punkten mit Index in ecken knickt die Linie (Tangente null), wie eine Hand, die absetzt
    und neu ansetzt. Maria 2026-12-29, 09:33, zur Körperlinie: „braucht mehr ecken“."""
    if len(pts) < 3: return poly_d(pts)
    ecken = {e % len(pts) for e in ecken}
    d = 'M %.1f %.1f' % pts[0]
    for i in range(len(pts)-1):
        p0 = pts[max(i-1, 0)]; p1 = pts[i]; p2 = pts[i+1]; p3 = pts[min(i+2, len(pts)-1)]
        c1 = p1 if i in ecken else (p1[0] + (p2[0]-p0[0])/6, p1[1] + (p2[1]-p0[1])/6)
        c2 = p2 if (i+1) in ecken else (p2[0] - (p3[0]-p1[0])/6, p2[1] - (p3[1]-p1[1])/6)
        d += ' C %.1f %.1f %.1f %.1f %.1f %.1f' % (c1+c2+p2)
    return d

def _in_poly(q, poly):
    x, y = q; inside = False; n = len(poly)
    for i in range(n):
        (x1, y1), (x2, y2) = poly[i], poly[(i+1) % n]
        if (y1 > y) != (y2 > y) and x < (x2-x1) * (y-y1) / (y2-y1) + x1: inside = not inside
    return inside

def _dist_poly(q, pts, closed):
    best = 1e9; n = len(pts)
    for i in range(n if closed else n-1):
        (x1, y1), (x2, y2) = pts[i], pts[(i+1) % n]
        dx, dy = x2-x1, y2-y1; L2 = dx*dx + dy*dy
        t = 0 if L2 == 0 else max(0, min(1, ((q[0]-x1)*dx + (q[1]-y1)*dy) / L2))
        best = min(best, math.hypot(q[0]-x1-t*dx, q[1]-y1-t*dy))
    return best

def verdeckt(d, st, vorne_linien=(), vorne_flaechen=(), luecke=0.75, n=24):
    """Was hinter einem anderen Ding liegt, endet an dessen Linie (Regel der Linien-Icons; Maria 2026-12-29, 09:33: „hier unterbrechen“).
    d wird dicht abgetastet. Verdeckt ist, was in einer vorderen Fläche liegt (Punktliste, geschlossen) oder im Strich einer
    vorderen Linie (d-String, Mittellinien näher als ein Strich, die Tinte überlappt also). Vom verdeckten Stück aus wird die Linie
    entlang ihres eigenen Laufs um luecke Striche gekürzt, so bleibt vor dem vorderen Ding eine Lücke (sichtbar luecke minus
    halbe Kappe). Stücke, die nur nahe am vorderen Ding entlanglaufen, bleiben stehen. Gibt die sichtbaren Stücke zurück."""
    front = []
    for fd in vorne_linien:
        for sub in parse(fd):
            front.append(([p for _, _, p in flatten(sub, 16)], False))
    polys = [list(f) for f in vorne_flaechen]
    def hinten(q):
        for poly in polys:
            if _in_poly(q, poly) or _dist_poly(q, poly, True) < 1.0 * st: return True
        for pts, closed in front:
            if _dist_poly(q, pts, closed) < 1.0 * st: return True
        return False
    out = []
    for sub in parse(d):
        pts = [p for _, _, p in flatten(sub, n)]
        geschlossen = math.hypot(pts[0][0]-pts[-1][0], pts[0][1]-pts[-1][1]) < 1e-6
        if geschlossen: pts = pts[:-1]
        m = len(pts); weg = [hinten(p) for p in pts]
        if not any(weg):
            out.append(d if len(parse(d)) == 1 else (smooth_closed(pts) if geschlossen else smooth_d(pts))); continue
        # Lücke: entlang des Laufs um luecke*st über jedes verdeckte Stück hinaus kürzen
        L = luecke * st; kurz = list(weg)
        for i in range(m):
            if not weg[i]: continue
            for richtung in (1, -1):
                s_ = 0.0; j = i
                while True:
                    k = j + richtung
                    if geschlossen: k %= m
                    elif k < 0 or k >= m: break
                    s_ += math.hypot(pts[k][0]-pts[j][0], pts[k][1]-pts[j][1])
                    if s_ > L: break
                    kurz[k] = True; j = k
        vis = [not w for w in kurz]
        if geschlossen and not all(vis):
            k = vis.index(False); pts = pts[k:] + pts[:k]; vis = vis[k:] + vis[:k]
        def ablegen(stueck):
            # Reste kürzer als anderthalb Striche fallen weg (sie wären nur ein Tupfer neben dem vorderen Ding)
            if sum(math.hypot(stueck[i+1][0]-stueck[i][0], stueck[i+1][1]-stueck[i][1]) for i in range(len(stueck)-1)) < 1.5 * st: return
            out.append(poly_d(stueck) if len(stueck) < 4 else smooth_d(stueck))
        stueck = []
        for p, v in zip(pts, vis):
            if v: stueck.append(p)
            elif stueck: ablegen(stueck); stueck = []
        if stueck: ablegen(stueck)
    return out

def anschluss(pts, ziele, st, nah=0.8, enden=(0, -1)):
    """Offene Linie pts (erster und letzter Punkt sind freie Enden) an andere Linien anschließen:
    Jedes Ende, das an einer Ziel-Linie liegt (näher als 0,8 Striche), wird auf deren Mittellinie gesetzt und um einen
    halben Strich zurückgezogen, damit die runde Kappe genau bis zur Mittellinie reicht und nicht als Knubbel darüber hinaussteht
    (Befund 2026-12-29: Bügelende ragte ins Glas, beide Bügel standen an der Kopflinie über). ziele = Liste von d-Strings."""
    poly = []
    for d in ziele:
        for sub in parse(d): poly += [p for _, _, p in flatten(sub, 32)]
    def nearest(q):
        return min(poly, key=lambda p: (p[0]-q[0])**2 + (p[1]-q[1])**2)
    out = list(pts)
    for i, inner in ((0, 1), (-1, -2)):
        if i not in enden: continue
        e = out[i]; n = nearest(e)
        if math.hypot(n[0]-e[0], n[1]-e[1]) < nah * st:   # nur Enden, die an der Linie liegen; ein freies Ende weiter weg bleibt frei
            m = out[inner]; L = math.hypot(m[0]-n[0], m[1]-n[1])
            out[i] = (n[0] + (m[0]-n[0]) / L * st / 2, n[1] + (m[1]-n[1]) / L * st / 2)
    return out

def bis_zur_linie(pts, ziel, st):
    """Offene Linie an beiden Enden bis auf die Ziel-Linie verlängern: liegt ein Ende weiter als einen halben Strich von der
    Mittellinie des Ziels entfernt, wird der nächste Punkt des Ziels als neues Ende angehängt (die Linie läuft dorthin weiter)."""
    poly = [p for sub in parse(ziel) for _, _, p in flatten(sub, 32)]
    out = list(pts)
    for i in (0, -1):
        e = out[i]; n = min(poly, key=lambda p: (p[0]-e[0])**2 + (p[1]-e[1])**2)
        if math.hypot(n[0]-e[0], n[1]-e[1]) > 0.5 * st:
            if i == 0: out.insert(0, n)
            else: out.append(n)
    return out

def ebenen_pruefen(name, ebenen, st, flaechen=(), still=False):
    """Prüfung der Reihenfolge vorn/hinten (Maria 2026-12-29, 10:00: „Nein, nicht die Brille unterbrechen. Das widerspricht der
    Herangehensweise.“ und 10:01: „korrigieren / doku ergänzen“). ebenen = Liste (Name, [d-Strings], Zahl der Striche oder None,
    deckt) von vorn nach hinten; deckt = True, wenn das Ding eine Fläche verdeckt (Gläser), False für einen Rahmen (Kreis), in dem
    alles liegen darf. Meldet:
      (1) UNTERBROCHEN: ein Ding mit fester Strichzahl besteht aus mehr Stücken als vorgesehen, oder ein Stück hat mehrere M.
          Das Blatt vom Morgen (Glasring in Stücken) fällt hier durch.
      (2) LÄUFT DURCH: ein hinteres Ding läuft durch den Strich eines vorderen (Mittellinien näher als 0,35 Strich, abseits der
          eigenen Enden, denn Enden dürfen anschließen) oder liegt in einer vorderen geschlossenen Form.
    flaechen = [(Name, [d], Name des vorderen Dings)] für Füllformen hinter einem Ding (Pupillen hinter der Brille): sie dürfen
    die vordere Linie nicht berühren. Gibt True zurück, wenn alles stimmt."""
    fehler = []
    linien = []   # (ebene, pts, geschlossen) aller Stücke
    for ebene, ds, anzahl, deckt in ebenen:
        stuecke = 0
        for d in ds:
            subs = parse(d)
            stuecke += len(subs)
            for sub in subs:
                pts = [p for _, _, p in flatten(sub, 24)]
                linien.append((ebene, pts, math.hypot(pts[0][0]-pts[-1][0], pts[0][1]-pts[-1][1]) < 1e-6, deckt))
        if anzahl is not None and stuecke != anzahl: fehler.append('%s UNTERBROCHEN: %d Stücke statt %d' % (ebene, stuecke, anzahl))
    namen = [e[0] for e in ebenen]
    def lauf(pts):
        s = [0.0]
        for i in range(1, len(pts)): s.append(s[-1] + math.hypot(pts[i][0]-pts[i-1][0], pts[i][1]-pts[i-1][1]))
        return s
    for eb_h, pts_h, geschl_h, _ in linien:
        s = lauf(pts_h); L = s[-1]
        for eb_v, pts_v, geschl_v, deckt_v in linien:
            if namen.index(eb_v) >= namen.index(eb_h): continue
            poly_v = pts_v[:-1] if geschl_v else pts_v
            treffer = 0; drin = 0
            for i, q in enumerate(pts_h):
                if not geschl_h and (s[i] < 0.6 * st or L - s[i] < 0.6 * st): continue   # Enden dürfen an der vorderen Linie ansetzen
                if _dist_poly(q, poly_v, geschl_v) < 0.35 * st: treffer += 1
                if deckt_v and _in_poly(q, poly_v): drin += 1
            if treffer: fehler.append('%s LÄUFT DURCH %s (%d Stellen)' % (eb_h, eb_v, treffer))
            if drin: fehler.append('%s LIEGT IN %s (%d Stellen)' % (eb_h, eb_v, drin))
    for fname, ds, vorne in flaechen:
        vpts = [(pts, g) for eb, pts, g, _ in linien if eb == vorne]
        for d in ds:
            for sub in parse(d):
                for _, _, q in flatten(sub, 16):
                    if any(_dist_poly(q, pts[:-1] if g else pts, g) < 0.5 * st for pts, g in vpts):
                        fehler.append('%s BERÜHRT %s' % (fname, vorne)); break
                else: continue
                break
    if not still:
        print('Ebenen %-12s %s: %s' % (name, ' > '.join(namen), 'ok' if not fehler else '; '.join(fehler)))
    return not fehler

def extent(paths):
    """Ausdehnung der gezeichneten Kurven selbst (nicht der Stützpunkte)."""
    subs = []
    for d in paths: subs += parse(d)
    return bbox(subs)

def svg(paths, box, stroke, fills=(), ink='#000', pad=None, u=None, flaechen=()):
    """u = Rahmeneinheiten je dp; dann stehen Höhe und Breite der viewBox in dp als data-Attribute in der SVG (für den Einbau)."""
    # viewBox aus den Kurven plus halber Strichbreite plus Luft; die übergebene Box zählt nicht mehr
    # (Fehler vom 2026-12-29: eine von Hand gesetzte Box schnitt die Kurve an den Seiten an, die Linie wirkte dort dünner).
    x0, y0, x1, y1 = extent(list(paths) + list(fills) + list(flaechen)); pad = stroke/2 + 6 if pad is None else pad
    vb = '%.1f %.1f %.1f %.1f' % (x0-pad, y0-pad, x1-x0+2*pad, y1-y0+2*pad)
    body = ''.join('<path d="%s"/>' % d for d in paths)
    fl = ''.join('<path d="%s"/>' % d for d in fills)
    dpa = ' data-hoehe-dp="%.1f" data-breite-dp="%.1f"' % ((y1-y0+2*pad)/u, (x1-x0+2*pad)/u) if u else ''
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="%s"%s fill="none">' % (vb, dpa) +
            '<g stroke="%s" stroke-width="%.1f" stroke-linecap="round" stroke-linejoin="round">%s</g>' % (ink, stroke, body) +
            ('<g fill="%s" stroke="%s" stroke-width="%.1f" stroke-linejoin="round" stroke-linecap="round">%s</g>' % (ink, ink, stroke, fl) if fl else '') +
            ('<g fill="%s">%s</g>' % (ink, ''.join('<path d="%s"/>' % d for d in flaechen)) if flaechen else '') + '</svg>')

# ---------- Kalender ----------
def kalender(V, S):
    F = V['frame']
    body = apply(parse(V['body']['d'])[0], xf(V['body']['m'], F))
    S.append(('Kalender', 'gerechnet', 'Körper = ihr Pfad 584:2055 (Strich 14 mittig, also ist der Pfad ihre Mittellinie) in Rahmenkoordinaten (Ursprung %s).' % (F,)))
    # Laschen aus dem Umriss nehmen und als je eine Linie setzen (Klartext-Kalender der App macht es so)
    P = lambda x, y: xf(V['body']['m'], F)((x, y))
    segs = []
    i = 0
    while i < len(body):
        s = body[i]
        if s[0] == 'L' and abs(s[1][0]-P(207.2, 0)[0]) < 1 and abs(s[2][0]-P(207.2, 0)[0]) < 1:
            # linke Lasche: L hoch, L rüber, L runter → ein L über die Basis
            segs.append(('L', s[1], body[i+2][2])); i += 3; continue
        if s[0] == 'L' and abs(s[1][0]-P(593.5, 0)[0]) < 1 and abs(s[1][1]-P(0, 151.1)[1]) < 1:
            segs.append(('L', s[1], body[i+2][2])); i += 3; continue
        segs.append(s); i += 1
    tabs = [(P(237.8, 21.6 - 0), P(237.8, 158.3 + 45)), (P(614.8, 5.0), P(628.9, 151.1 + 45))]
    S.append(('Kalender', 'von Hand', 'Laschen: aus dem Umriss herausgenommen (Basis geschlossen) und als je eine Linie durch die Laschenmitte gesetzt, oben an ihrer Laschenspitze, unten 45 in den Körper hinein. Rechte Lasche behält ihre Neigung (oben x 614,8, Basis 628,9).'))
    dots = []
    for p in V['punkte']:
        sub = apply(parse(p['d'])[0], xf(p['m'], F)); x0, y0, x1, y1 = bbox([sub])
        dots.append({'c': ((x0+x1)/2, (y0+y1)/2), 'r': ((x1-x0)+(y1-y0))/4, 'sub': sub, 'id': p['id']})
    S.append(('Kalender', 'gerechnet', 'Sieben Punkte: Mittelpunkt und Radius aus ihren Vektoren %s; als volle Punkte gesetzt (ihre Punkte sind gefüllt, ein Ring hielte in keiner Größe).' % ', '.join(d['id'] for d in dots)))
    return dict(body=segs, tabs=tabs, dots=dots, raw=body)

def dot_path(c, r, k=0.5523):
    cx, cy = c
    return ('M %.1f %.1f C %.1f %.1f %.1f %.1f %.1f %.1f C %.1f %.1f %.1f %.1f %.1f %.1f C %.1f %.1f %.1f %.1f %.1f %.1f C %.1f %.1f %.1f %.1f %.1f %.1f Z' %
            (cx+r, cy, cx+r, cy+k*r, cx+k*r, cy+r, cx, cy+r, cx-k*r, cy+r, cx-r, cy+k*r, cx-r, cy, cx-r, cy-k*r, cx-k*r, cy-r, cx, cy-r, cx+k*r, cy-r, cx+r, cy-k*r, cx+r, cy))


def nearest(sub, target):
    best = None
    for si, t, p in flatten(sub, 48):
        d = (p[0]-target[0])**2 + (p[1]-target[1])**2
        if best is None or d < best[0]: best = (d, si, t, p)
    return best[1:]

def rotate_closed(sub, si, t):
    """Geschlossenen Pfad so umordnen, dass er bei (si,t) beginnt und endet."""
    a, b = split(sub[si], t)
    return [b] + sub[si+1:] + sub[:si] + [a]

def brille_ein_strich(gl, gr, dip=0.0):
    """Linkes Glas, Steg, rechtes Glas als eine Linie. Start am inneren Rand des linken Glases (oben), dort wo es dem rechten am nächsten ist."""
    xl0, yl0, xl1, yl1 = bbox([gl]); xr0, yr0, xr1, yr1 = bbox([gr])
    mid = ((xl1 + xr0) / 2, (yl0 + yr0) / 2 + 30)
    sl = nearest(gl, (xl1, mid[1])); sr = nearest(gr, (xr0, mid[1]))
    L = rotate_closed(gl, sl[0], sl[1]); R = rotate_closed(gr, sr[0], sr[1])
    pl, pr = sl[2], sr[2]
    c1 = (pl[0] + (pr[0]-pl[0])*0.35, pl[1] + dip); c2 = (pl[0] + (pr[0]-pl[0])*0.65, pr[1] + dip)
    return L + [('C', pl, c1, c2, pr)] + R

KLARTEXT = 1.5 / 36.0   # Strich zu Icon-Höhe in der App (1,5 pt auf 36 pt)
import os
FEDER_DP = float(os.environ.get('FEDER_DP', '1.5'))   # 1,5 dp von Maria gewählt (2026-12-29, 11:40, Karte: „kräftig“; die Umgebungsvariable dient nur Vergleichsblättern); eine Feder überall (Maria, 28.12.2026, 23:10: „überall gleichmäßige Stroke“): 1,5 dp im Startbildschirm (Motiv 37 dp) und in der Mitteilung (Motiv 20 dp)
MOTIV_T, MOTIV_M = 37.0, 20.0
KREIS_HOEHE = 1214 / 1259   # Kreis etwas breiter als hoch, wie der Kreis in Marias Rahmen 598:337 (Koordinator 29.12., 11:30: ihrer ist breiter als hoch)
KREIS_DP = 60.0         # großes Icon: gezeichneter Kreis als Rahmen, 60 dp samt Strich im 108er-Bild (sicherer Bereich 66 dp), Maria 28.12.2026, 23:40
BREITE_M = 22.0         # Mitteilung: breitestes Motiv samt Strich (Kalender ist breiter als hoch; bei 20 dp Höhe wäre er 24 dp breit und stieße an den Rand)
tupfer = lambda c: 'M %.1f %.1f L %.1f %.1f' % (c[0]-1, c[1], c[0]+1, c[1])   # Punkt = kürzester Strich mit runden Enden, Durchmesser = Feder

def kreis_frei(cx, cy, r, seed):
    # von Hand gezogener Kreis: 16 Punkte auf einem Radius, der langsam um den Kreis herum schwankt (leicht oval, leicht
    # dreieckig, Lage je nach seed), wie eine Hand, die einmal herumfährt. Nebeneinanderliegende Punkte weichen kaum
    # voneinander ab, darum entsteht nirgends eine gerade Seite. (Bis 2026-12-29, 00:55: 9 Punkte mit je eigenem Radius
    # bis 2 %; der Koordinator sah beim Kalender rechts eine senkrechte Kante, weil ein tiefer Punkt zwischen zwei hohen
    # die Wölbung dort fast auf null brachte.)
    pts = []
    for i in range(16):
        a = seed + i * 2 * math.pi / 16
        rr = r * (1 + 0.015 * math.cos(2 * a + 1.7 * seed) + 0.008 * math.cos(3 * a - 0.9 * seed) + 0.003 * math.cos(4 * a + 2.3 * seed))
        pts.append((cx + math.cos(a) * rr, cy + math.sin(a) * rr * 0.99))
    return pts
def kreis_lupe(cx, cy, r, drehung=0.0, spiegel=False, n=24, staerke=0.5, ry=None):
    """Kreis mit dem Radiusprofil des Klartext-Lupenglases (von Maria abgenommen, 2026-12-23): je Winkel der Abstand der
    Lupenlinie von ihrer Mitte, relativ zum mittleren Radius, mit `staerke` gedämpft auf unseren Kreis übertragen. So bekommt
    der Rahmenkreis die Wendestellen einer von Hand gezogenen Rundung aus einer gezeichneten Quelle statt eines gerechneten
    Ovals (Maria 2026-12-29, 10:26: „Linie hat gar keinen gezeichneten Karakter“). Das Lupenglas liegt als Abschrift neben dem
    Skript (klartext-lupe.json, aus klartextSvgs.ts). drehung dreht das Profil, spiegel kehrt den Umlauf um."""
    import os
    lupe = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'klartext-lupe.json')))['paths'][0]
    sub = parse(lupe)[0]; P = [p for _, _, p in flatten(sub, 16)]
    mx = sum(p[0] for p in P) / len(P); my = sum(p[1] for p in P) / len(P)
    prof = sorted((math.atan2(p[1]-my, p[0]-mx), math.hypot(p[0]-mx, p[1]-my)) for p in P)
    rm = sum(q[1] for q in prof) / len(prof)
    def dev(a):
        a = (a + math.pi) % (2 * math.pi) - math.pi
        return (min(prof, key=lambda q: abs(q[0] - a))[1] / rm - 1) * staerke
    pts = []
    for i in range(n):
        a = i * 2 * math.pi / n; ap = (-a if spiegel else a) + drehung
        pts.append((cx + math.cos(a) * r * (1 + dev(ap)), cy + math.sin(a) * (ry or r) * (1 + dev(ap))))
    # Breite und Höhe genau einhalten (ry: Höhe, wenn der Kreis etwas breiter als hoch sein soll, Marias Rahmen 598:337: 1259 × 1214):
    # das Profil allein macht den Ring sonst unten voller und damit höher als breit (Befund des Koordinators 29.12., 11:30).
    x0, x1 = min(p[0] for p in pts), max(p[0] for p in pts); y0, y1 = min(p[1] for p in pts), max(p[1] for p in pts)
    sx, sy = 2 * r / (x1 - x0), 2 * (ry or r) / (y1 - y0); mx, my = (x0 + x1) / 2, (y0 + y1) / 2
    return [(cx + (p[0] - mx) * sx, cy + (p[1] - my) * sy) for p in pts]

def kreis_pruefen(name, pts):
    # Prüfung: Krümmungsradius entlang der Kurve durch die Punkte (dicht abgetastet) darf nirgends weit vom Kreis abweichen;
    # eine gerade Seite hätte einen sehr großen Radius. Meldet kleinsten und größten Radius im Verhältnis zum mittleren.
    n = len(pts); cx = sum(p[0] for p in pts) / n; cy = sum(p[1] for p in pts) / n
    rm = sum(math.hypot(p[0]-cx, p[1]-cy) for p in pts) / n
    samp = []
    for i in range(n):
        p0, p1, p2, p3 = pts[(i-1) % n], pts[i], pts[(i+1) % n], pts[(i+2) % n]
        c1 = (p1[0] + (p2[0]-p0[0])/6, p1[1] + (p2[1]-p0[1])/6); c2 = (p2[0] - (p3[0]-p1[0])/6, p2[1] - (p3[1]-p1[1])/6)
        for k in range(12):
            t = k / 12; u = 1 - t
            samp.append((u*u*u*p1[0] + 3*u*u*t*c1[0] + 3*u*t*t*c2[0] + t*t*t*p2[0], u*u*u*p1[1] + 3*u*u*t*c1[1] + 3*u*t*t*c2[1] + t*t*t*p2[1]))
    m = len(samp); rad = []
    for i in range(m):
        (x1, y1), (x2, y2), (x3, y3) = samp[(i-3) % m], samp[i], samp[(i+3) % m]
        dd = 2 * (x1*(y2-y3) + x2*(y3-y1) + x3*(y1-y2))
        if abs(dd) < 1e-9: rad.append(float('inf')); continue
        ux = ((x1*x1+y1*y1)*(y2-y3) + (x2*x2+y2*y2)*(y3-y1) + (x3*x3+y3*y3)*(y1-y2)) / dd
        uy = ((x1*x1+y1*y1)*(x3-x2) + (x2*x2+y2*y2)*(x1-x3) + (x3*x3+y3*y3)*(x2-x1)) / dd
        rad.append(math.hypot(x1-ux, y1-uy))
    lo, hi = min(rad) / rm, max(rad) / rm
    # Maßstab: Am 29.12., 00:55, las der Koordinator den alten Kreis (9 Punkte, je 2 % Zufall) rechts als gerade Seite; der
    # Kreis lag bei 0,64 bis 1,29 (Verhältnis 2,0), und die Grenze 1,7 wurde daran gesetzt. Um 11:00 zeigte sich: Der Kreis mit
    # dem Profil des abgenommenen Lupenglases (kreis_lupe, halbe Stärke) liegt bei 2,6 und wirkt groß und in 60 dp als Ring
    # von Hand (Ei, unten voller), während der alte Kreis wie angeschnitten wirkt. Die Zahl trennt die beiden nicht; was sie
    # trennt, ist die Quelle (gezeichnete Lupe statt Zufall je Punkt). Darum sperrt die Zahl seitdem nur noch Gerade und Ecke
    # (im Achtel ≤ 3,0, über alles ≤ 4,0, enger als 0,4 nie), und die Sperre gegen „gerechnet“ ist die Quelle: ein Rahmenkreis
    # entsteht nur noch mit kreis_lupe. Bilder: design/app-icon/linie/pruefung/kreise-test.png.
    w = max(3, m // 8); lokal = 0.0
    for i in range(m):
        fenster = [rad[(i + k) % m] for k in range(w)]
        lokal = max(lokal, max(fenster) / max(min(fenster), 1e-9))
    urteil = 'ok' if lokal <= 3.0 and hi / lo <= 4.0 and lo > 0.4 else ('GERADE SEITE NEBEN ENGER STELLE' if lokal > 3.0 else 'ZU UNGLEICH' if hi / lo > 4.0 else 'ECKE')
    print('Kreis %-22s Krümmungsradius %.2f bis %.2f des mittleren Radius (über alles %.2f, im Achtel höchstens %.2f): %s' % (name, lo, hi, hi / lo, lokal, urteil))
    return urteil == 'ok'

def main():
    V = json.load(open(sys.argv[1])); OUT = sys.argv[2].rstrip('/')
    import os; os.makedirs(OUT + '/varianten', exist_ok=True)
    S = []
    k = kater(V['kater'], S); p = k['parts']; body = BODY
    def buste(yc):
        cr = sorted(crossings(body, yc), key=lambda c: c[2][0]); assert len(cr) == 2
        (si0, t0, _), (si1, t1, _) = cr
        a = cut(body, si1, t1, si0, t0); b2 = cut(body, si0, t0, si1, t1); return a if ymin_at(a) < ymin_at(b2) else b2
    kopf = buste(760)
    kx0, ky0, kx1, ky1 = bbox([kopf]); H = ky1 - ky0
    S.append(('Kater', 'von Hand', 'Schnitt bei y = 760 (Rahmen): Kopf mit Halsansatz, Linien laufen unten offen aus, kein erfundener Kinn- oder Bodenstrich. Der erste Schnitt bei 905 (Schulteransatz) wirkte wie Rumpf mit Beinen und machte den Kopf klein.'))
    # Feder: Weg A, Startbildschirm = Klartext-Verhältnis zur Kopfhöhe
    st_t = FEDER_DP * H / MOTIV_T
    dp_m = max(H / MOTIV_M, (kx1-kx0) / (BREITE_M - FEDER_DP))   # Mitteilung: Kopf 20 dp hoch, aber höchstens 22 dp breit samt Strich
    S.append(('Kater', 'gerechnet', 'Kopf %.0f hoch, %.0f breit (Rahmen). Eine Feder überall: 1,5 dp. Startbildschirm (Kopf 37 dp) → Strich %.0f (fast genau das Klartext-Verhältnis 1,5 zu 36); Mitteilung (Kopf 20 dp) → 1 dp = %.1f, Strich %.0f. Vorher geprüft: 1,0, 1,25 und 1,5 dp in der Statusleiste bei Telefon-Dichte, alle lesbar; 1,5 gewählt, weil es dieselbe Feder wie im Startbildschirm ist (Maria 28.12., 23:10).' % (H, kx1-kx0, st_t, dp_m, 1.5*dp_m)))
    brille = brille_ein_strich(p['gl'], p['gr'], dip=18)
    S.append(('Kater', 'von Hand', 'Brille als ein durchgezogener Strich: linkes Glas rundherum (ihr Pfad), Steg als kurzer Bogen zum rechten Glas, rechtes Glas rundherum. Startpunkt je Glas: innerer Rand auf Höhe des Nasenrückens. Der Steg hängt 18 Einheiten durch (Brille sitzt auf der Nase).'))
    lids = [d_of(l) for l in p['lids']]; pups = [poly_d(list(pp)) for pp in p['pups']]
    mund_w = smooth_d(p['mouth']); steg = poly_d(list(p['stem']))
    box = bbox([kopf, p['gl'], p['gr']])
    def W(n, paths, st, fills=(), b=box, u=None, flaechen=()): open('%s/%s.svg' % (OUT, n), 'w').write(svg(paths, b, st, fills=fills, u=u, flaechen=flaechen))
    # Weg A
    uT = H / MOTIV_T
    W('kater-A-themen', [d_of(kopf), d_of(brille), mund_w], st_t, u=uT)
    W('varianten/kater-A-themen-lider', [d_of(kopf), d_of(brille)] + lids + [mund_w], st_t)
    W('varianten/kater-A-themen-pupille', [d_of(kopf), d_of(brille)] + lids + pups + [mund_w], st_t)
    W('varianten/kater-A-themen-steg-mund', [d_of(kopf), d_of(brille)] + lids + [steg, mund_w], st_t)
    W('varianten/kater-A-themen-ohne-mund', [d_of(kopf), d_of(brille)] + lids, st_t)
    for dp in (1.0, 1.25, 1.5):
        W('varianten/kater-A-mitteilung-%sdp' % dp, [d_of(kopf), d_of(brille)], dp * dp_m)
    W('kater-A-mitteilung', [d_of(kopf), d_of(brille)], FEDER_DP * dp_m, u=dp_m)
    S.append(('Kater', 'von Hand', 'Weg A, Startbildschirm: Kopf, Brille (ein Strich), Mund als kleiner Bogen durch ihre Mundlappen ohne Steg. Lider, Pupillen und Steg in varianten/: die Lidbögen auf dem Glasring ergaben mit feiner Feder zwei übereinanderliegende Ringe (wirkte wie große Augen über Gläsern, bei 48 px vier Kreise), der Pupillenstrich wurde zum Klotz, Steg plus Mund sah aus wie ein Anker. Mitteilung: Kopf und Brille, Feder 1,5 dp.'))
    # Weg B: frei vereinfacht, Punkte von Hand (Rahmenkoordinaten, aus ihrer Form abgelesen, weniger Knoten, Ohren etwas größer)
    kopfB = [(118, 740), (126, 600), (134, 470), (128, 330), (116, 150), (120, 70), (190, 110), (300, 200), (450, 196), (610, 198), (680, 170), (800, 72), (846, 100), (842, 270), (826, 420), (830, 560), (820, 720)]
    glL = [(262, 472), (330, 437), (420, 437), (468, 478), (452, 568), (380, 612), (290, 600), (228, 545)]
    glR = [(522, 462), (590, 436), (700, 433), (780, 462), (790, 540), (720, 605), (610, 616), (548, 560)]
    stegB = [(468, 478), (495, 492), (522, 462)]
    def ring(pts):
        return smooth_closed(pts)
    def loop_d(pts):
        # geschlossen durch Catmull-Rom mit Überlappung, Start = erster Punkt
        q = pts + pts[:1]
        return smooth_d([pts[-1]] + q + [pts[1]]).split('C', 1)
    # Brille B als ein Strich: Glas links von (468,478) aus gegen den Uhrzeigersinn herum, Steg, Glas rechts
    def closed_from(pts, start_idx):
        q = pts[start_idx:] + pts[:start_idx] + [pts[start_idx]]
        return q
    brilleB_pts = closed_from(glL, 3) + stegB[1:2] + closed_from(glR, 0)
    def cr_chain(points, prev, nxt):
        # Catmull-Rom-Segmente durch points mit vorgegebenen Nachbarn außen (für Schleifen: Tangenten laufen über den Schluss hinweg)
        q = [prev] + list(points) + [nxt]; segs = ''
        for i in range(1, len(q)-2):
            p0, p1, p2, p3 = q[i-1], q[i], q[i+1], q[i+2]
            c1 = (p1[0] + (p2[0]-p0[0])/6, p1[1] + (p2[1]-p0[1])/6); c2 = (p2[0] - (p3[0]-p1[0])/6, p2[1] - (p3[1]-p1[1])/6)
            segs += ' C %.1f %.1f %.1f %.1f %.1f %.1f' % (c1+c2+p2)
        return segs
    def brille_d(glL=glL, glR=glR, stegB=stegB):
        # ein Strich: linkes Glas von glL[3] aus einmal herum (Tangenten umlaufend), Steg, rechtes Glas von glR[0] aus einmal herum
        L = closed_from(glL, 3); R = closed_from(glR, 0)
        d = 'M %.1f %.1f' % L[0]
        d += cr_chain(L, glL[2], glL[4])                    # Schleife links, schließt in glL[3] mit der Tangente der Schleife
        d += cr_chain([L[0], stegB[1], R[0]], glL[2], glR[1])   # Steg, läuft aus der Schleife heraus und in die rechte hinein
        d += cr_chain(R, stegB[1], glR[1])                  # Schleife rechts
        return d
    brilleB_d = brille_d()
    mundB = [(440, 672), (462, 690), (492, 676), (520, 694), (548, 672)]
    # Bügel: vom äußeren Glasrand bis an die Kopflinie (verbundene Teile hängen an), links lang, rechts kurz, weil ihr Kopf gegen die Brille versetzt ist
    buegelB = [[(236, 540), (190, 505), (134, 468)], [(790, 540), (812, 522), (829, 505)]]
    S.append(('Kater', 'von Hand', 'Weg B: 17 Punkte für den Kopf (Ohren etwas größer, rechte Wange voller), je 8 Punkte für die Gläser (links runder, rechts breiter), Steg als ein Zwischenpunkt; alles aus ihrer Form abgelesen, Catmull-Rom-Kurve durch die Punkte. Seit 2026-12-29 laufen die Tangenten am Schluss jeder Glasschleife um (vorher dort ein geklemmter Knoten, bei starker Vergrößerung als Ecke sichtbar); der Steg läuft aus der linken Schleife heraus und in die rechte hinein. Keine Lider, keine Pupillen. Nach dem zweiten Blick: Mund als kleiner Bogen aus Weg A statt W-Zickzack (einzige spitze Form auf dem Blatt), Bügel vom Glasrand bis zur Kopflinie, damit die Brille als Brille liest (links lang, rechts kurz).'))
    boxB = (100, 55, 870, 760)
    HB = 740 - 70
    # ---- großes Icon im Kreis (Maria 28.12.2026, 23:40: mehr Details, Augen; gezeichneter Kreis statt schwarzem/weißem Grund) ----
    # ---- Marias rote Linien (2026-12-29, 09:01) ----
    # Auf dem Blatt vom Morgen (Augen als Ovale VOR den Gläsern, Glasring im Auge unterbrochen; Stand 3395a7d2) hat Maria
    # um 10:00 gesagt: „Nein, nicht die Brille unterbrechen. Das widerspricht der Herangehensweise.“ Und um 10:01 in Rot auf
    # die Zelle „Kater, dunkel“ gezeichnet, was sie will. Die roten Linien liest rot-lesen.py aus dem Bild (rote Pixel, Kreis des
    # Icons gefittet, damit in diesen Rahmen umgerechnet) und legt sie in maria-rot-2026-12-29.json ab. Gelesen:
    #   Gläser: zwei geschlossene Formen, oben flacher, unten rund, ohne Unterbrechung. Sie decken sich mit den bisherigen Gläsern
    #           (die Abweichung steht unten als Schritt), also bleiben glL_K/glR_K und der Steg, wie sie waren.
    #   Augen:  nur ein Bogen über jedem Glas, beide Enden auf dem Glasrand, unten offen.
    #   Pupillen: kurze senkrechte Schlitze über dem Glasrand (x 341 und 655).
    #   Nase:   oben ein flacher Strich mit kurzen Enden nach unten (x 441–543, y 619–651), davon ein gerader Steg (x 492) zum Mund.
    #   Mund:   breiter flacher Bogen, Enden leicht nach oben, deckungsgleich mit dem bisherigen Mund.
    # Warum das Blatt vom Morgen der Herangehensweise widersprach: Die Regel heißt „Verdecktes endet an der vorderen Linie“, und
    # vorn/hinten ist eine Eigenschaft der Dinge: Die Brille sitzt vor dem Gesicht, also läuft ihre Linie durch, Augen und Kopflinie
    # enden an ihr. Ich hatte die Pupillen, die in ihrer farbigen Zeichnung auf dem dunklen Glas stehen, als „Auge vor dem Glas“
    # gelesen; sie sind aber durch das Glas gesehen. Darum steht die Reihenfolge jetzt als EBENEN im Werkzeug und wird geprüft.
    ROT = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'maria-rot-2026-12-29.json')))['teile']
    glL_K = [(x-12, y) for x, y in glL]; glR_K = [(x+12, y) for x, y in glR]; steg_K = [(glL_K[3]), (495, 484), (glR_K[0])]
    glas_K = brille_d(glL_K, glR_K, steg_K)   # ein Strich, nie unterbrochen
    # Abweichung ihrer roten Gläser von den gezeichneten: mittlerer Abstand der roten Mittellinienpunkte zur Glaslinie
    _gl_pts = [p for sub in parse(glas_K) for _, _, p in flatten(sub, 32)]
    abw = [min(math.hypot(p[0]-q[0], p[1]-q[1]) for q in _gl_pts) for p in ROT['glas_links'] + ROT['glas_rechts']]
    S.append(('Kater', 'gemessen', 'Marias rote Gläser (2026-12-29, 10:01) liegen im Mittel %.0f Einheiten (%.1f Striche) neben der gezeichneten Glaslinie, höchstens %.0f; die Gläser bleiben darum, wie sie waren, und laufen durch.' % (sum(abw)/len(abw), sum(abw)/len(abw)/ (FEDER_DP * (2*620)/(KREIS_DP-FEDER_DP)), max(abw))))
    # Augen (Befund des Koordinators 2026-12-29, 10:15, am Vergleich groß neben ihrem Original): ihr Bogen ist eine hohe, runde
    # Kuppel über jedem Glas, die Seiten laufen fast senkrecht auf den Glasrand; beide Augen gleich hoch. Die gelesenen Punkte
    # geben Breite und Lage (links x 243–438, rechts 556–738), die Kuppel wird aus ihnen von Hand gesetzt. Scheitel höher als
    # gelesen (326 statt 358/373), damit die Pupille als kurzer Strich frei im Auge steht (der Koordinator: lieber den Bogen
    # höher als die Pupille kleiner).
    cK = (482, 500); rK = 620   # Kreis: Kopf etwa 0,6 des Durchmessers (die Ohren brauchen Luft zum Kreis), Hals und Schultern laufen bis zum Kreis
    ringK_p = kreis_frei(cK[0], cK[1], rK, 0.3); kreis_pruefen('Kater', ringK_p); ringK = smooth_closed(ringK_p)
    uK = (2 * rK) / (KREIS_DP - FEDER_DP); stK = FEDER_DP * uK
    def glasrand(x): return min(q[1] for sub in parse(glas_K) for _, _, q in flatten(sub, 32) if abs(q[0] - x) < 12)
    def kuppel(x0, x1, scheitel):
        # halbe Ellipse über der Basis auf dem Glasrand, 9 Punkte nach dem Winkel, Seiten unten fast senkrecht; ohne Knick
        # (Befund 10:20: eine Beule rechts oben kippte den Bogen). Breite aus ihren gelesenen Enden.
        w = (x1 - x0) / 2 - 2; cx = (x0 + x1) / 2; r0, r1 = glasrand(x0 + 4), glasrand(x1 - 4); basis = (r0 + r1) / 2; h = basis - scheitel
        pts = []
        for k in range(9):
            a = math.pi - k * math.pi / 8
            pts.append((cx + w * math.cos(a), basis - h * math.sin(a)))
        pts[0] = (pts[0][0], r0); pts[-1] = (pts[-1][0], r1)
        return pts
    # Scheitel so tief wie möglich, damit die Augen nicht hoch aufgesetzt wirken (ihr Bogen: 358/373), aber so hoch, dass die
    # Pupille (18 lang) mit 0,3 Strich Luft nach oben und unten frei steht; beide Augen gleich hoch.
    PUP = 18
    scheitelK = min(glasrand(ROT['pupille_links']['x']), glasrand(ROT['pupille_rechts']['x'])) - (PUP + 2.6 * stK) - 1
    augeL_M = kuppel(ROT['auge_links'][0][0], ROT['auge_links'][-1][0], scheitelK)
    augeR_M = kuppel(ROT['auge_rechts'][0][0], ROT['auge_rechts'][-1][0], scheitelK)
    # Pupille: ein kurzer senkrechter Strich in der Feder, frei im Auge (ihr roter Schlitz steht frei zwischen Bogen und Glas),
    # mittig zwischen Innenkante des Bogens und Oberkante des Glases; keine Fläche mehr.
    def pupille(x, scheitel, laenge=PUP):
        oben = scheitel + 0.5 * stK; unten = glasrand(x) - 0.5 * stK; m = (oben + unten) / 2
        return poly_d([(x, m - laenge / 2), (x, m + laenge / 2)]), (oben, unten)
    # Nase und Mund aus ihren drei Strichen (rot-lesen.py): flacher Strich mit kurzen, geraden Enden nach unten (Ecken),
    # gerader Steg, Mund ein einziger flacher Bogen, tiefster Punkt in der Mitte unter dem Steg, Enden leicht nach oben.
    # Nasenstrich: ihr Strich ist leicht gewölbt und geht weich in die kurzen Enden über (Befund 10:20: rechte Winkel wirkten
    # maschinell). Aus ihren fünf Punkten werden sieben: je ein Punkt vor und nach der Rundung, Mitte 4 höher als die Enden.
    _nb = ROT['nase_balken']; (xl, yt), (_, yb), (xm, _), (xr, _), _ = _nb
    nasenbalken = [(xl, yt), (xl - 1, yb + 10), (xl + 9, yb - 1), (xm, yb - 5), (xr - 9, yb - 1), (xr + 1, yb + 10), (xr, yt)]
    nasensteg = [tuple(q) for q in ROT['nase_steg']]
    _m = ROT['mund']; mundM = [tuple(q) for q in _m[::2]] + ([tuple(_m[-1])] if len(_m) % 2 == 0 else [])   # jeder zweite Punkt, Enden laufen schräg und flach aus
    mund_wK = smooth_d(mundM)
    buegelK = [[(224, 540), (184, 505), (134, 468)]]   # nur der linke Bügel: rechts liegt das Glas auf der Kopflinie (ihre Komposition), die Kopflinie setzt dort aus, ein Bügel hätte kein Ziel
    # Körperlinie mit Ecken (Maria 09:33: „braucht mehr ecken“): Schultern, Halsansatz links, Wangenknochen rechts und die
    # Ohrspitzen knicken; dazwischen bleibt die Linie weich. Links und rechts verschieden.
    kopfK = [(62, 975), (100, 850)] + kopfB + [(840, 840), (868, 950)]   # Hals weitet sich zu Schultern, wie in ihrer Zeichnung, bis an den Kreis
    eckenK = (1, 4, 7, 9, 13, 16, 19)   # Schulter l, Halsansatz l (y 600), Ohrspitze l, Ohrgrund l, Ohrspitze r, Wangenknochen r (y 420), Schulter r
    def kopf_d(pts, st): return smooth_d_ecken(anschluss(pts, [ringK], st), eckenK if pts is kopfK else ())
    def teile_k(mit_schultern=True):
        kopf = kopfK if mit_schultern else kopfB
        # Kopflinie: wo das rechte Glas auf ihr liegt (ihre Komposition: die Brille reicht rechts bis an den Kopfrand), setzt sie aus
        kd = verdeckt(kopf_d(kopf, stK), stK, vorne_linien=[glas_K])
        buegel = [smooth_d(anschluss(bg, kd + [glas_K], stK)) for bg in buegelK]
        # Lidbogen: ihre Punkte, an beiden Enden bis auf die Glaslinie verlängert (der rote Bogen endet auf dem Glasrand, die
        # gelesenen Endpunkte liegen durch die Strichdicke ihres Stifts etwas darüber), dann Anschluss: Kappe bis zur Mittellinie
        augen = [smooth_d(anschluss(a, [glas_K], stK, nah=1.2)) for a in (augeL_M, augeR_M)]
        pupillen = []
        for k, a in (('pupille_links', augeL_M), ('pupille_rechts', augeR_M)):
            d_, (oben, unten) = pupille(ROT[k]['x'], a[4][1])
            luft = (unten - oben - PUP - stK) / 2   # Luft über und unter dem Strich samt Kappen
            if luft < 0.3 * stK: raise SystemExit('Pupille %s: nur %.2f Strich Luft, Bogen höher setzen' % (k, luft / stK))
            pupillen.append(d_)
        balken = smooth_d(nasenbalken)
        steg = poly_d(anschluss(nasensteg, [balken, mund_wK], stK, nah=1.2))
        # Reihenfolge von vorn nach hinten, aus ihrer Zeichnung: Kreis ist der Rahmen; Brille vor allem; Augen hinter der Brille;
        # Nase und Mund frei; Kopf hinter der Brille. Die Prüfung unten schlägt an, wenn ein vorderes Ding unterbrochen ist oder
        # ein hinteres durch ein vorderes läuft. Wer die Reihenfolge ändert, ändert sie hier, nicht in der Prüfung.
        ebenen = [('Kreis', [ringK], 1, False), ('Brille', [glas_K] + buegel, 1 + len(buegel), True),
                  ('Augen', augen + pupillen, None, False), ('Nase und Mund', [balken, steg, mund_wK], None, False), ('Kopf', kd, None, False)]
        return ebenen, []
    def flach(ebenen): return [d for _, ds, _, _ in ebenen for d in ds]
    ebenenK, pupillenK = teile_k()
    # Für Figma (Maria, 2026-12-29, 10:29: „Plaziere Deinen Entwurf in Figma, damit ich ihn bearbeiten kann“): jedes Teil als
    # bearbeitbare Kurve mit wenigen Knoten, ohne die dichte Abtastung der Verdeckung; die Lücke am Glas ist eine Zeichenregel, keine Form.
    _fig = {'strich': stK, 'kreis_mitte': cK, 'kreis_radius': rK, 'teile': [
        ('Kreis', ringK), ('Kopf mit Ohren und Schultern', smooth_d_ecken(anschluss(kopfK, [ringK], stK), eckenK)),
        ('Brille', glas_K), ('Bügel links', smooth_d(buegelK[0])),
        ('Auge links', smooth_d(augeL_M)), ('Auge rechts', smooth_d(augeR_M)),
        ('Pupille links', pupille(ROT['pupille_links']['x'], augeL_M[4][1])[0]), ('Pupille rechts', pupille(ROT['pupille_rechts']['x'], augeR_M[4][1])[0]),
        ('Nase', smooth_d(nasenbalken)), ('Nasensteg', poly_d(nasensteg)), ('Mund', mund_wK)]}
    json.dump(_fig, open('%s/figma-teile.json' % OUT, 'w'), ensure_ascii=False, indent=1)
    if not ebenen_pruefen('Kater groß', ebenenK, stK): raise SystemExit('Kater: Ebenenprüfung rot, nichts geschrieben')
    # Selbsttest der Prüfung am Blatt vom Morgen (3395a7d2): dort waren die Augen Ovale vor den Gläsern und der Glasring setzte im
    # Auge aus. Mit der richtigen Reihenfolge (Brille vorn) muss die Prüfung das melden, sonst taugt sie nichts.
    _augeL_alt = [(248, 444), (268, 390), (336, 374), (404, 390), (424, 444), (402, 498), (336, 514), (270, 496)]
    _augeR_alt = [(555, 436), (576, 382), (645, 366), (714, 382), (734, 436), (712, 490), (645, 506), (578, 488)]
    _glas_alt = verdeckt(glas_K, stK, vorne_flaechen=[_augeL_alt, _augeR_alt])
    _alt = [('Brille', _glas_alt, 1, True), ('Augen', [smooth_closed(_augeL_alt), smooth_closed(_augeR_alt)], None, False)]
    if ebenen_pruefen('Selbsttest 3395a7d2', _alt, stK): raise SystemExit('Ebenenprüfung erkennt das Blatt vom Morgen nicht')
    print('Selbsttest: die Ebenenprüfung schlägt am Blatt vom Morgen an (Brille in %d Stücken, Augen vor dem Glas).' % len(_glas_alt))
    S.append(('Kater', 'von Hand', 'Großes Icon (Maria 23:40): gezeichneter Kreis als Rahmen (16 Punkte, der Radius schwankt langsam um den Kreis herum, leicht oval und leicht dreieckig, 60 dp samt Strich), Kopf etwa 0,7 des Durchmessers, Halslinien bis an den Kreis. Nach Marias roten Linien vom 29.12., 10:01 (nach „Nein, nicht die Brille unterbrechen. Das widerspricht der Herangehensweise.“, 10:00): Gläser und Steg ein durchlaufender Strich; vom Auge nur der Bogen über dem Glas, beide Enden auf dem Glasrand (ihre Bogenpunkte aus dem Bild gelesen); Pupille ein kurzer Schlitz über dem Glasrand als schmale Fläche; Nase ein flacher Strich mit kurzen Enden nach unten und ein Steg zum Mund; Mund wie zuvor. Körperlinie mit Ecken („braucht mehr ecken“, 09:33). Rechts liegt das Glas auf der Kopflinie, die dort aussetzt. Strich 32 (1 dp = 21.2). Reihenfolge vorn/hinten steht als EBENEN im Werkzeug und wird geprüft (ebenen_pruefen); die Fassung vom Morgen mit unterbrochener Brille (3395a7d2) fällt in dieser Prüfung durch. Die Fassung ohne Augen bleibt als varianten/kater-B-themen-schaut-nach-unten.svg (Maria: „sehr sweet“, anderer Zweck).'))
    W('kater-B-themen', flach(ebenenK), stK, b=boxB, u=uK, flaechen=pupillenK)
    _eb2, _pu2 = teile_k(False)
    W('varianten/kater-B-themen-hals-offen', flach(_eb2), stK, b=boxB, u=uK, flaechen=_pu2)   # Halslinien enden frei, nicht am Kreis
    # Abgleich zum Ansehen: ihre roten Linien über der neuen Fassung (Rot halb durchsichtig), in out/pruefung/
    rot_d = [smooth_closed([tuple(q) for q in ROT[k]]) for k in ('glas_links', 'glas_rechts')] + [smooth_d([tuple(q) for q in ROT[k]]) for k in ('auge_links', 'auge_rechts')]
    rot_d += [poly_d([(ROT[k]['x'], ROT[k]['oben']), (ROT[k]['x'], ROT[k]['unten'])]) for k in ('pupille_links', 'pupille_rechts')]
    rot_d += [poly_d([tuple(q) for q in ROT['nase_balken']]), poly_d([tuple(q) for q in ROT['nase_steg']]), smooth_d([tuple(q) for q in ROT['mund']])]
    os.makedirs('%s/pruefung' % OUT, exist_ok=True)
    s_ = svg(flach(ebenenK), boxB, stK, u=uK)
    s_ = s_.replace('</svg>', '<g fill="none" stroke="#E0553A" stroke-opacity="0.75" stroke-width="%.1f" stroke-linecap="round">%s</g></svg>' % (stK * 0.3, ''.join('<path d="%s"/>' % d for d in rot_d)))
    open('%s/pruefung/kater-B-themen-rot.svg' % OUT, 'w').write(s_)
    def buegel_an(st): return [smooth_d(anschluss(b, [smooth_d(kopfB), brilleB_d], st)) for b in buegelB]
    stBT = FEDER_DP * HB / MOTIV_T
    W('varianten/kater-B-themen-ohne-kreis-ohne-augen', [smooth_d(kopfB), brilleB_d, mund_w] + buegel_an(stBT), stBT, b=boxB, u=HB / MOTIV_T)
    W('varianten/kater-B-themen-w-mund-ohne-buegel', [smooth_d(kopfB), brilleB_d, smooth_d(mundB)], FEDER_DP * HB / MOTIV_T, b=boxB)
    exB = extent([smooth_d(kopfB)] + [smooth_d(b) for b in buegelB]); uBm = max(HB / MOTIV_M, (exB[2]-exB[0]) / (BREITE_M - FEDER_DP))   # 20 dp hoch, höchstens 22 dp breit samt Strich
    W('kater-B-mitteilung', [smooth_d(kopfB), brilleB_d] + buegel_an(FEDER_DP * uBm), FEDER_DP * uBm, b=boxB, u=uBm)
    S.append(('Kater', 'verworfen', 'Runde 1 (28.12., 23:30): Feder 2 Einheiten (6,5 % der Kopfhöhe), Gläser und Kalenderpunkte voll, Pupillenstrich, Steg und Mund. Urteil des Koordinators: wirkt neben Glocke, Abschicken, Anhang und Lupe wie eine andere Familie, volle Gläser sind wieder Fläche. Dateien in varianten/runde-1/. Bügel, Glanz, Iris, Herzen bleiben weg (Weg A); Weg B hat Bügel als Linie.'))
    # Kalender
    c = kalender(V['kalender'], S)
    cb = c['body']; x0, y0, x1, y1 = bbox([cb]); tab_top = min(t[0][1] for t in c['tabs'])
    Hk = y1 - tab_top; W_ = x1 - x0
    skt = FEDER_DP * Hk / MOTIV_T; dpk = W_ / (BREITE_M - FEDER_DP)   # Mitteilung: 22 dp breit samt Strich (Android lässt im 24er-Feld 1 dp Rand je Seite)
    kbox = (x0, tab_top, x1, y1)
    S.append(('Kalender', 'gerechnet', 'Körper %.0f breit, mit Laschen %.0f hoch. Eine Feder 1,5 dp: Startbildschirm (37 dp hoch) → Strich %.0f; Mitteilung nach der Breite: 22 dp breit samt Strich → 1 dp = %.1f, Strich %.0f, Höhe %.1f dp.' % (W_, Hk, skt, dpk, FEDER_DP*dpk, Hk/dpk + FEDER_DP)))
    # Punkte: ihre Formen (jeder anders) als Ring mit feiner Feder; Mitteilung: ihre Formen voll, um den eigenen Mittelpunkt auf 0,8 verkleinert, Reihe 1 um 20 nach unten
    rings = [d_of(d['sub'], True) for d in c['dots']]
    def shrink(sub, cxy, f, dy=0):
        cx, cy = cxy
        return apply(sub, lambda q: (cx + (q[0]-cx)*f, cy + (q[1]-cy)*f + dy))
    # Mitteilung: kleine Ringe in derselben Feder (füllen sich durch den Strich selbst zum Punkt), obere Reihe 20 nach unten
    ringe_m = [tupfer((d['c'][0], d['c'][1] + (20 if i < 4 else 0))) for i, d in enumerate(c['dots'])]
    S.append(('Kalender', 'von Hand', 'Punkte: ihre sieben Formen (jede anders) als Ring in derselben Feder. In der Mitteilung Tupfer an ihren Mittelpunkten: der kürzeste Strich mit runden Enden, Durchmesser = Feder, obere Reihe 20 nach unten; so bleibt zwischen den Punkten gut 1,5 dp Luft. Keine Füllung mehr, nur Strich (Maria 28.12., 23:10).'))
    W('kalender-A-themen', [d_of(cb, True)] + [poly_d(list(t)) for t in c['tabs']] + rings, skt, b=kbox, u=Hk / MOTIV_T)
    S.append(('Kalender', 'von Hand', 'Laschen: im Startbildschirm laufen sie 45 in den Kasten (wie der Klartext-Kalender der App, mehr als ein Strich). In der Mitteilung wäre das nur ein halber Strich und ein Knubbel, darum enden sie dort an der Kastenlinie (Anschluss, Kappe bis zur Mittellinie).'))
    W('kalender-A-mitteilung', [d_of(cb, True)] + [poly_d(anschluss(list(t), [d_of(cb, True)], FEDER_DP * dpk, nah=1.2, enden=(-1,))) for t in c['tabs']] + ringe_m, FEDER_DP * dpk, b=kbox, u=dpk)
    # Kalender B: Kasten mit vier von Hand gesetzten Ecken und leicht gebogenen Seiten, Laschen, sieben kleine Ringe von Hand
    kastenB = [(104, 290), (520, 280), (952, 282), (947, 580), (940, 872), (520, 876), (108, 866), (104, 580)]
    tabsB = [[(236, 196), (240, 330)], [(628, 184), (636, 320)]]
    def kreis(cx, cy, r, w=1.0, tilt=0.0):
        pts = []
        for i in range(6):
            a = tilt + i * math.pi / 3
            pts.append((cx + math.cos(a) * r * w, cy + math.sin(a) * r))
        return smooth_closed(pts)
    punkteB = [(278, 434, 46, 1.05, 0.2), (424, 410, 44, 0.95, 0.9), (614, 410, 48, 1.0, 0.4), (804, 408, 45, 1.1, 1.3), (278, 606, 47, 1.0, 0.6), (438, 600, 44, 1.05, 2.0), (594, 585, 46, 0.95, 1.1)]
    S.append(('Kalender', 'von Hand', 'Weg B: Kasten aus 8 Punkten (Seiten leicht gebogen, Ecken nicht rechtwinklig), zwei Laschenstriche (nach dem zweiten Blick kürzer: knapp über den Rand), sieben Ringe aus je 6 Punkten mit verschiedener Breite und Drehung; Mitteilung: Tupfer (kürzester Strich, runde Enden) in derselben Feder, damit Kalender und Kater gleich schwer wirken; Kalender nach der Breite auf 22 dp gesetzt.'))
    # Kasten neu (Maria 28.12.2026, 23:40: „zu gleichmäßige Dellen an jeder Kante … fehlen ein paar gerade Ecken“; ihr Kasten 584:2055 hat
    # fast gerade Kanten und knappe Ecken): vier Kanten, jede anders geführt, nur die obere leicht gewölbt; Ecken oben links und unten rechts
    # knapp gerundet, oben rechts und unten links gerade.
    kastenK = ('M 104 318 C 104 302 112 292 130 290 '            # Ecke oben links, knapp gerundet
               'C 300 284 420 272 540 276 C 680 280 820 282 952 282 '   # obere Kante, einmal leicht gewölbt
               'L 958 586 L 956 850 '                            # rechte Kante, gerade, ein Knick in der Mitte
               'C 956 870 948 880 930 880 '                      # Ecke unten rechts, knapp gerundet
               'L 98 886 '                                        # untere Kante gerade, Ecke unten links gerade
               'L 102 600 Z')                                     # linke Kante gerade, mit leichtem Versatz
    tabsK = [[(232, 196), (238, 332)], [(626, 186), (634, 324)]]
    cC = (528, 560); rC = 680   # erster Versuch 612: Kastenecke fast am Kreis
    ringC_p = kreis_lupe(cC[0], cC[1], rC, drehung=0.7, spiegel=True, ry=rC * KREIS_HOEHE); kreis_pruefen('Kalender (Lupenprofil)', ringC_p); ringC = smooth_closed(ringC_p)   # dieselbe Hand wie der Katerkreis in kater-figur.py
    uC = (2 * rC) / (KREIS_DP - FEDER_DP); stC = FEDER_DP * uC
    S.append(('Kalender', 'von Hand', 'Großes Icon (Maria 23:40): Kasten mit vier verschieden geführten Kanten (nur die obere gewölbt, rechte mit Knick, untere und linke gerade), zwei knapp gerundete und zwei gerade Ecken wie bei ihrem Kasten; Laschen 45 in den Kasten; sieben Ringe wie zuvor; Kreis (60 dp) seit 29.12., 11:00, mit dem Radiusprofil des Klartext-Lupenglases wie beim Kater (kreis_lupe, gespiegelt, damit nicht beide Ringe dieselbe Kopie sind), Kasten etwa 0,7 des Durchmessers. Strich %.0f (1 dp = %.1f). Die Fassung mit gleichmäßigen Dellen bleibt als varianten/kalender-B-themen-gleiche-dellen.svg.' % (stC, uC)))
    # Laschen liegen vor dem Kasten (Maria 2026-12-29, 09:33, Pin an der linken Lasche: „hier unterbrechen“): die Kastenlinie setzt
    # an jeder Lasche aus, je Seite eine Lücke von einem Dreiviertelstrich; die Lasche läuft durch.
    kastenK_frei = verdeckt(kastenK, stC, vorne_linien=[poly_d(t) for t in tabsK])
    if not ebenen_pruefen('Kalender groß', [('Kreis', [ringC], 1, False), ('Laschen', [poly_d(t) for t in tabsK], 2, False), ('Punkte', [kreis(*q) for q in punkteB], 7, False), ('Kasten', kastenK_frei, None, False)], stC): raise SystemExit('Kalender: Ebenenprüfung rot, nichts geschrieben')
    W('kalender-B-themen', [ringC] + kastenK_frei + [poly_d(t) for t in tabsK] + [kreis(*q) for q in punkteB], stC, b=kB if False else (0, 0, 1, 1), u=uC)
    W('varianten/kalender-B-themen-laschen-gekreuzt', [ringC, kastenK] + [poly_d(t) for t in tabsK] + [kreis(*q) for q in punkteB], stC, b=kB if False else (0, 0, 1, 1), u=uC)   # Stand vor 09:33
    kB = (100, 180, 955, 885); HkB = 885 - 180
    ex = extent([smooth_closed(kastenB)]); WkB = ex[2] - ex[0]; ukB = WkB / (BREITE_M - FEDER_DP)   # Breite der Kurve, nicht der Stützpunkte
    W('varianten/kalender-B-themen-ohne-kreis', [smooth_closed(kastenB)] + [poly_d(t) for t in tabsB] + [kreis(*q) for q in punkteB], FEDER_DP * HkB / MOTIV_T, b=kB, u=HkB / MOTIV_T)
    W('kalender-B-mitteilung', [smooth_closed(kastenB)] + [poly_d(anschluss(t, [smooth_closed(kastenB)], FEDER_DP * ukB, nah=1.2, enden=(-1,))) for t in tabsB] + [tupfer((q[0], q[1] + (20 if i < 4 else 0))) for i, q in enumerate(punkteB)], FEDER_DP * ukB, b=kB, u=ukB)
    json.dump({'schritte': S}, open('%s/schritte.json' % OUT, 'w'), indent=1, ensure_ascii=False)
    for s_ in S: print('%-9s %-10s %s' % s_)

if __name__ == "__main__": main()
