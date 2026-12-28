#!/usr/bin/env python3
"""Einfarbige App-Icons (Kater, Kalender) als eine Linie, aus Marias Figma-Vektoren.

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
    S.append(('Kater', 'von Hand', 'Erster Schnitt der Büste bei y = 905 (Rahmen, Schulteransatz): die Schultern laufen unten offen aus, kein erfundener Kinn- oder Bodenstrich. Schnittpunkte links %.0f, rechts %.0f.' % (out['themen']['cut'][0][0], out['themen']['cut'][1][0])))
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

def svg(paths, box, stroke, fills=(), ink='#000', pad=None):
    x0, y0, x1, y1 = box; pad = stroke if pad is None else pad
    vb = '%.1f %.1f %.1f %.1f' % (x0-pad, y0-pad, x1-x0+2*pad, y1-y0+2*pad)
    body = ''.join('<path d="%s"/>' % d for d in paths)
    fl = ''.join('<path d="%s"/>' % d for d in fills)
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="%s" fill="none">' % vb +
            '<g stroke="%s" stroke-width="%.1f" stroke-linecap="round" stroke-linejoin="round">%s</g>' % (ink, stroke, body) +
            ('<g fill="%s" stroke="%s" stroke-width="%.1f" stroke-linejoin="round">%s</g>' % (ink, ink, stroke*0.5, fl) if fl else '') + '</svg>')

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

def main():
    V = json.load(open(sys.argv[1])); OUT = sys.argv[2].rstrip('/')
    S = []
    k = kater(V['kater'], S); p = k['parts']
    # Strichstärke: Themensymbol 2 dp bei ~37 dp Motivhöhe (1,5 und 2,5 verglichen: 1,5 am nächsten an der Klartext-Feder, 2,5 schon Filzstift), Mitteilung 2 dp bei 20 dp Motivhöhe (Rahmen-Einheiten je dp aus der Büstenhöhe)
    body = BODY; bust = k['themen']['bust']; bx0, by0, bx1, by1 = bbox([bust]); H = by1 - by0
    unit_t = H / 37.0; unit_m = H / 20.0
    st_t, st_m = 2.0 * unit_t, 2.0 * unit_m
    S.append(('Kater', 'gerechnet', 'Büste (Schnitt 905) %.0f hoch, %.0f breit (Rahmen); 1 Einheit = 1/37 davon (%.1f) für das Themensymbol, 1/20 (%.1f) für die Mitteilung. Strich Themensymbol 2 Einheiten = %.0f, Mitteilung 2 Einheiten = %.0f. Auf den Kopf (Schnitt 760, 696 hoch) bezogen sind das 6,5 %% und 12 %% der Kopfhöhe; im Startbildschirm (Kopf 37 dp) und in der Statusleiste (Kopf 20 dp) je 2,4 dp. Verglichen: 1,5, 2,5 und 3 Einheiten (varianten/); 1,5 liegt am nächsten an der Klartext-Feder, 2,5 wirkt schon wie Filzstift, Android braucht in der Statusleiste mindestens 2 dp.' % (H, bx1-bx0, unit_t, unit_m, st_t, st_m)))
    gls = [d_of(p['gl'], True), d_of(p['gr'], True)]
    lids = [d_of(l) for l in p['lids']]; pups = [poly_d(list(pp)) for pp in p['pups']]
    mund = [poly_d(list(p['stem'])), smooth_d(p['mouth'])]
    import os; os.makedirs(OUT + '/varianten', exist_ok=True)
    def W(n, bust_, paths, st, fills=()):
        box = bbox([bust_, p['gl'], p['gr']])
        open('%s/%s.svg' % (OUT, n), 'w').write(svg(paths, box, st, fills=fills))
    def buste(yc):
        cr = sorted(crossings(body, yc), key=lambda c: c[2][0]); assert len(cr) == 2
        (si0, t0, _), (si1, t1, _) = cr
        a = cut(body, si1, t1, si0, t0); b2 = cut(body, si0, t0, si1, t1); return a if ymin_at(a) < ymin_at(b2) else b2
    kopf = buste(760); schulter = bust
    S.append(('Kater', 'von Hand', 'Schnitt bei y = 760 (Rahmen) statt 905 gewählt: Kopf mit Halsansatz, die Linien laufen unten offen aus. Bei 905 wirkte das Stück darunter wie ein Rumpf mit Beinen, und der Kopf wurde kleiner. Beide Schnitte sind ohne erfundenen Kinn- oder Bodenstrich.'))
    # Endfassungen
    W('kater-themen', kopf, [d_of(kopf)] + lids + pups + mund, st_t, fills=gls)
    W('kater-mitteilung', kopf, [d_of(kopf)], st_m, fills=gls)
    S.append(('Kater', 'von Hand', 'Themensymbol (48 dp): Kopf, Lidbogen, Pupillenstrich, Gläser voll (dunkle Sonnenbrille), Steg und Mund. Gläser als Ring verworfen: bei 2 dp Strich blieb ein Schlitz, wirkte wie eine Schutzbrille, und die Lider darüber ergaben ein Gewirr.'))
    # Varianten zum Nachsehen
    W('varianten/kater-themen-ring', kopf, [d_of(kopf)] + gls + lids + mund, st_t)
    W('varianten/kater-themen-ohne-pupille', kopf, [d_of(kopf)] + lids + mund, st_t, fills=gls)
    W('varianten/kater-themen-ohne-mund', kopf, [d_of(kopf)] + lids, st_t, fills=gls)
    for dp in (1.5, 2.5, 3.0):
        W('varianten/kater-themen-strich-%sdp' % dp, kopf, [d_of(kopf)] + lids + pups + mund, dp*unit_t, fills=gls)
    W('varianten/kater-themen-schulter', schulter, [d_of(schulter)] + lids + pups + mund, st_t, fills=gls)
    W('varianten/kater-mitteilung-schulter', schulter, [d_of(schulter)], st_m, fills=gls)
    W('varianten/kater-mitteilung-mund', kopf, [d_of(kopf)] + mund, st_m, fills=gls)
    W('varianten/kater-mitteilung-ring', kopf, [d_of(kopf)] + gls, st_m)
    S.append(('Kater', 'von Hand', 'Mitteilung (24 dp): nur Kopf und Gläser. Die Gläser sind gefüllt, weil der Ring bei 2 dp Strich keine Öffnung mehr hätte (Glas %.0f hoch = %.1f dp). Lider, Pupillen, Steg, Mund fallen weg; mit Steg und Mund wurde es bei 18 px ein Fleck.' % (bbox([p['gl']])[3]-bbox([p['gl']])[1], (bbox([p['gl']])[3]-bbox([p['gl']])[1])/unit_m)))
    box = bbox([kopf, p['gl'], p['gr']])
    S.append(('Kater', 'verworfen', 'Bügel (584:1826/1827): bei 2 dp Strich ein Stummel von 6 dp neben der Wange, Abstand zur Wangenlinie unter 2 dp. Glanz, Iris, Herzen: Klartext-Regel (Glanz fällt weg, kleine Fassung ohne Herzen).'))
    # Kalender
    c = kalender(V['kalender'], S)
    cb = c['body']; x0, y0, x1, y1 = bbox([cb]); tab_top = min(t[0][1] for t in c['tabs'])
    Hk = y1 - tab_top; W = x1 - x0
    ut, um = W / 40.0, W / 20.0
    skt, skm = 2.0 * ut, 2.0 * um
    S.append(('Kalender', 'gerechnet', 'Körper %.0f breit, mit Laschen %.0f hoch. Themensymbol 40 dp breit → 1 dp = %.1f, Strich %.0f. Mitteilung 20 dp breit → 1 dp = %.1f, Strich %.0f.' % (W, Hk, ut, skt, um, skm)))
    dots_t = [dot_path(d['c'], d['r'] + 7) for d in c['dots']]   # ihr Strich 14 mittig: Außenkante = r + 7
    kbox = (x0, tab_top, x1, y1)
    open('%s/kalender-themen.svg' % OUT, 'w').write(svg([d_of(cb, True)] + [poly_d(list(t)) for t in c['tabs']], kbox, skt, fills=dots_t))
    for dp in (1.5, 2.5, 3.0):
        open('%s/varianten/kalender-themen-strich-%sdp.svg' % (OUT, dp), 'w').write(svg([d_of(cb, True)] + [poly_d(list(t)) for t in c['tabs']], kbox, dp*ut, fills=dots_t))
    # Mitteilung: Punkte kleiner und tiefer, damit Lücken ≥ 1 dp bleiben
    rm = 1.4 * um
    dots_m = []
    for d in c['dots']:
        cx, cy = d['c']; dots_m.append(dot_path((cx, cy + 0.9*um), rm))
    open('%s/kalender-mitteilung.svg' % OUT, 'w').write(svg([d_of(cb, True)] + [poly_d(list(t)) for t in c['tabs']], kbox, skm, fills=dots_m))
    open('%s/varianten/kalender-mitteilung-ihre-punkte.svg' % OUT, 'w').write(svg([d_of(cb, True)] + [poly_d(list(t)) for t in c['tabs']], kbox, skm, fills=[dot_path(d['c'], d['r'] + 7) for d in c['dots']]))
    S.append(('Kalender', 'von Hand', 'Mitteilung: Punkte auf Radius 1,4 dp (%.0f) verkleinert und um 0,9 dp nach unten gerückt, damit zwischen Punkten und zur Kopfkante mindestens 1 dp Luft bleibt (ihre Punkte: Radius %.0f, Abstand zur Kopfkante %.0f = %.1f dp). Variante mit ihrer Punktgröße in varianten/, zum Vergleich: die Punkte liefen bei 18 px zu einem Balken zusammen.' % (rm, c['dots'][1]['r']+7, c['dots'][1]['c'][1]-c['dots'][1]['r']-7-y0, (c['dots'][1]['c'][1]-c['dots'][1]['r']-7-y0)/um)))
    json.dump({'schritte': S, 'kater': {'box': box, 'strich_themen': st_t, 'strich_mitteilung': st_m, 'buste_hoehe': H}, 'kalender': {'box': kbox, 'strich_themen': skt, 'strich_mitteilung': skm}}, open('%s/schritte.json' % OUT, 'w'), indent=1, ensure_ascii=False)
    for s in S: print('%-9s %-10s %s' % s)

main()

