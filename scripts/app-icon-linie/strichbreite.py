#!/usr/bin/env python3
"""Misst die Strichbreite entlang der Linie im gerenderten Bild und meldet, wo sie vom Soll abweicht.

    python3 strichbreite.py <svg-ordner> <png-ordner>

Vorher `node render.mjs <svg-ordner> <png-ordner>` (schwarz auf weiß, 1000 px hoch).
Je Icon: Soll aus stroke-width und viewBox-Höhe der SVG; Ist = doppelter Abstand zum Rand auf dem Grat der Linie.
Meldet (1) Stellen, an denen die Linie über eine Strecke zu dick ist (ein Stück doppelt gezogen oder zwei Linien laufen übereinander),
(2) Tinte am Bildrand (viewBox schneidet die Linie an), (3) Verteilung der gemessenen Breite, (4) Anschlüsse aus den Pfaden; gefüllte Flächen (erlaubt im Kreis des großen Icons) zählen nicht als dicke Stelle:
freie Enden, die als Knubbel über eine andere Linie hinausragen oder kurz vor ihr stehen bleiben (Befund 2026-12-29: Brillenbügel).
Kreuzungen und Abzweige (Bügel am Kopf, Laschen am Kasten) sind kurze dicke Flecken und zählen nicht; eine dicke Strecke länger als
das Anderthalbfache der Strichbreite zählt. Anlass: 2026-12-29 lief im Kalender B das erste Stück des Kastens zweimal (Catmull-Rom mit
pts + pts[:2]), und die von Hand gesetzte viewBox schnitt die Kurve an den Seiten an; vorher am 2026-12-23 ein doppelt laufender Glockenrand."""
import sys, os, re
import numpy as np, math
from PIL import Image

# ---- Anschlüsse aus den Pfaden selbst (nicht aus dem Bild) ----
def parse(d):
    toks = re.findall(r'[MLCZ]|-?\d*\.?\d+(?:e-?\d+)?', d)
    subs, cur, pos, start, i = [], [], None, None, 0
    while i < len(toks):
        tk = toks[i]; i += 1
        if tk == 'M':
            if cur: subs.append(cur)
            cur = []; pos = start = (float(toks[i]), float(toks[i+1])); i += 2
        elif tk == 'L':
            p = (float(toks[i]), float(toks[i+1])); i += 2; cur.append(('L', pos, p)); pos = p
        elif tk == 'C':
            c1 = (float(toks[i]), float(toks[i+1])); c2 = (float(toks[i+2]), float(toks[i+3])); p = (float(toks[i+4]), float(toks[i+5])); i += 6
            cur.append(('C', pos, c1, c2, p)); pos = p
        elif tk == 'Z':
            if pos != start: cur.append(('L', pos, start))
            cur.append(('Z',)); pos = start
    if cur: subs.append(cur)
    return subs

def bez(s, t):
    if s[0] == 'L':
        (x0, y0), (x1, y1) = s[1], s[2]; return (x0 + (x1-x0)*t, y0 + (y1-y0)*t)
    p0, c1, c2, p1 = s[1:]; u = 1-t
    return (u**3*p0[0] + 3*u*u*t*c1[0] + 3*u*t*t*c2[0] + t**3*p1[0], u**3*p0[1] + 3*u*u*t*c1[1] + 3*u*t*t*c2[1] + t**3*p1[1])

def polyline(sub, n=32):
    pts = []
    for s in sub:
        if s[0] == 'Z': continue
        pts += [bez(s, k/n) for k in range(n)]
    last = [s for s in sub if s[0] != 'Z'][-1]; pts.append(bez(last, 1.0))
    return pts

def seg_cross(a, b, c, d):
    """Schnittpunkt der Strecken ab und cd oder None."""
    r = (b[0]-a[0], b[1]-a[1]); s = (d[0]-c[0], d[1]-c[1]); den = r[0]*s[1] - r[1]*s[0]
    if abs(den) < 1e-9: return None
    q = (c[0]-a[0], c[1]-a[1]); t = (q[0]*s[1] - q[1]*s[0]) / den; u = (q[0]*r[1] - q[1]*r[0]) / den
    if 0 <= t <= 1 and 0 <= u <= 1: return (a[0] + r[0]*t, a[1] + r[1]*t)
    return None

def fuellungen(svgtext):
    """Polygone der gefüllten Pfade (Gruppe mit fill="#…", nicht none)."""
    out = []
    for g in re.findall(r'<g fill="#[0-9a-fA-F]+"[^>]*>(.*?)</g>', svgtext):
        for d in re.findall(r' d="([^"]+)"', g):
            for sub in parse(d): out.append(polyline(sub))
    return out

def innen(p, poly):
    x, y = p; c = False; n = len(poly)
    for i in range(n):
        (x1, y1), (x2, y2) = poly[i], poly[(i+1) % n]
        if (y1 > y) != (y2 > y) and x < (x2-x1) * (y-y1) / (y2-y1) + x1: c = not c
    return c

def anschluesse(svgtext, st):
    """Freie Enden offener Pfade gegen alle anderen Pfade prüfen.
    Knubbel: das Ende kreuzt eine andere Linie und ragt um 0,15 bis 1 Strich darüber hinaus (mehr ist eine gewollte Kreuzung).
    Überstand: das Ende liegt auf der Mittellinie einer anderen Linie, die Kappe reicht bis an deren Außenkante und steht schon bei kleinem Winkel über.
    Lücke: das Ende liegt nahe an einer Linie (unter 1,5 Striche), aber die Kappe erreicht ihre Mittellinie nicht.
    Richtig: das Ende liegt einen halben Strich vor der Mittellinie, die Kappe reicht genau bis dorthin."""
    subs = [sub for d in re.findall(r' d="([^"]+)"', svgtext) for sub in parse(d)]
    polys = [polyline(sub) for sub in subs]
    out = []; hinweise = []
    for i, sub in enumerate(subs):
        if any(s[0] == 'Z' for s in sub): continue
        pl = polys[i]
        if math.dist(pl[0], pl[-1]) < 0.01: continue   # geschlossen ohne Z
        laenge = sum(math.dist(pl[k], pl[k+1]) for k in range(len(pl)-1))
        if laenge < st: continue   # Tupfer (Punkt aus kürzestem Strich): hat keine Richtung, keine Anschlussprüfung
        for ende, kette in ((pl[0], pl), (pl[-1], pl[::-1])):
            # Ende, das auf dem eigenen Pfad weiter hinten liegt (Schleife, die in sich zurückläuft): kein freies Ende
            fern = [q for q in kette[12:] if math.dist(ende, q) < 0.1 * st]
            if fern: continue
            # Kette vom Ende her bis 1,5 Striche Länge
            schwanz = [kette[0]]; L = 0
            for p in kette[1:]:
                L += math.dist(schwanz[-1], p); schwanz.append(p)
                if L > 1.5 * st: break
            best = None; gekreuzt = False
            for j, other in enumerate(polys):
                if j == i: continue
                hit = None
                for k in range(len(schwanz)-1):
                    for m in range(len(other)-1):
                        x = seg_cross(schwanz[k], schwanz[k+1], other[m], other[m+1])
                        if x: hit = x; break
                    if hit: break
                if hit:
                    ueber = math.dist(ende, hit)
                    if 0.15 * st < ueber < 1.0 * st: out.append('Knubbel: Ende bei (%.0f, %.0f) ragt %.2f Striche über eine Linie hinaus' % (ende[0], ende[1], ueber / st))
                    gekreuzt = True; break
                dmin = min(math.dist(ende, q) for q in other)
                if best is None or dmin < best: best = dmin
            if gekreuzt: continue
            # nur Linien, die vor dem Ende liegen (in Laufrichtung des Endes), zählen als Anschluss; eine Linie hinter dem Ende ist kein Ziel
            dirv = (kette[0][0] - kette[min(3, len(kette)-1)][0], kette[0][1] - kette[min(3, len(kette)-1)][1])
            voraus = lambda q: (q[0]-ende[0]) * dirv[0] + (q[1]-ende[1]) * dirv[1] > 0
            best = None
            for j, other in enumerate(polys):
                if j == i: continue
                cand = [math.dist(ende, q) for q in other if voraus(q)]
                if cand and (best is None or min(cand) < best): best = min(cand)
            if best is not None and best < 0.15 * st:
                out.append('Überstand: Ende bei (%.0f, %.0f) liegt auf der Mittellinie einer anderen Linie, die runde Kappe steht bis an deren Außenkante; einen halben Strich zurücknehmen' % (ende[0], ende[1]))
            elif best and st / 2 + 0.15 * st < best < 1.5 * st:
                hinweise.append('Lücke: Ende bei (%.0f, %.0f) bleibt %.2f Striche vor einer Linie stehen (gewollt, wenn das Ende frei stehen soll, etwa eine Pupille im Auge)' % (ende[0], ende[1], best / st))
    return out, hinweise

def dist_transform(ink):
    """Abstand jedes Tintenpixels zum nächsten Nicht-Tintenpixel (Chamfer 3-4, in Pixeln)."""
    h, w = ink.shape; INF = 10**6
    d = np.where(ink, INF, 0).astype(np.int64)
    d = np.pad(d, 1, constant_values=0)
    for y in range(1, h+1):
        for x in range(1, w+1):
            if d[y, x]:
                d[y, x] = min(d[y, x], d[y-1, x]+3, d[y, x-1]+3, d[y-1, x-1]+4, d[y-1, x+1]+4)
    for y in range(h, 0, -1):
        for x in range(w, 0, -1):
            if d[y, x]:
                d[y, x] = min(d[y, x], d[y+1, x]+3, d[y, x+1]+3, d[y+1, x+1]+4, d[y+1, x-1]+4)
    return d[1:-1, 1:-1] / 3.0

def dist_transform_fast(ink):
    """Dasselbe mit numpy-Zeilenoperationen (zwei Durchläufe je Richtung reichen für Striche bis ~60 px)."""
    h, w = ink.shape
    d = np.where(ink, 1e6, 0.0)
    for _ in range(2):
        for y in range(h):
            row = d[y]
            up = d[y-1] if y else np.zeros(w)
            cand = np.minimum(row, up + 1)
            cand[1:] = np.minimum(cand[1:], up[:-1] + 1.414)
            cand[:-1] = np.minimum(cand[:-1], up[1:] + 1.414)
            for _ in range(60):  # links → rechts
                nxt = np.minimum(cand[1:], cand[:-1] + 1)
                if np.array_equal(nxt, cand[1:]): break
                cand[1:] = nxt
            for _ in range(60):  # rechts → links
                nxt = np.minimum(cand[:-1], cand[1:] + 1)
                if np.array_equal(nxt, cand[:-1]): break
                cand[:-1] = nxt
            d[y] = cand
        for y in range(h-1, -1, -1):
            row = d[y]
            dn = d[y+1] if y < h-1 else np.zeros(w)
            cand = np.minimum(row, dn + 1)
            cand[1:] = np.minimum(cand[1:], dn[:-1] + 1.414)
            cand[:-1] = np.minimum(cand[:-1], dn[1:] + 1.414)
            for _ in range(60):
                nxt = np.minimum(cand[1:], cand[:-1] + 1)
                if np.array_equal(nxt, cand[1:]): break
                cand[1:] = nxt
            for _ in range(60):
                nxt = np.minimum(cand[:-1], cand[1:] + 1)
                if np.array_equal(nxt, cand[:-1]): break
                cand[:-1] = nxt
            d[y] = cand
    return d

def ridge(d):
    """Gratpixel: Abstand ist lokales Maximum (3×3) und > 0."""
    p = np.pad(d, 1)
    m = d > 0
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            if dy or dx: m &= d >= p[1+dy:1+dy+d.shape[0], 1+dx:1+dx+d.shape[1]]
    return m

def runs(mask):
    """Zusammenhängende Flecken (8er-Nachbarschaft) mit Größe und Kasten."""
    h, w = mask.shape; seen = np.zeros_like(mask); out = []
    ys, xs = np.nonzero(mask)
    for y0, x0 in zip(ys, xs):
        if seen[y0, x0]: continue
        stack = [(y0, x0)]; seen[y0, x0] = True; pts = []
        while stack:
            y, x = stack.pop(); pts.append((y, x))
            for ny, nx in ((y-1, x), (y+1, x), (y, x-1), (y, x+1), (y-1, x-1), (y-1, x+1), (y+1, x-1), (y+1, x+1)):
                if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not seen[ny, nx]:
                    seen[ny, nx] = True; stack.append((ny, nx))
        a = np.array(pts); out.append((len(pts), a[:, 0].min(), a[:, 1].min(), a[:, 0].max(), a[:, 1].max()))
    return out

def main(svgdir, pngdir):
    ok = True
    for f in sorted(os.listdir(svgdir)):
        if not f.endswith('.svg'): continue
        s = open(os.path.join(svgdir, f)).read()
        vb = [float(v) for v in re.search(r'viewBox="([^"]+)"', s).group(1).split()]
        sw = [float(v) for v in re.findall(r'stroke-width="([\d.]+)"', s)]
        im = np.array(Image.open(os.path.join(pngdir, f.replace('.svg', '.png'))).convert('L'))
        H = im.shape[0]; soll = sw[0] / vb[3] * H
        ink = im < 128
        rand = ink[0].any() or ink[-1].any() or ink[:, 0].any() or ink[:, -1].any()
        d = dist_transform_fast(ink)
        r = ridge(d) & ink
        breite = 2 * d[r]
        dick = 2 * d > 1.35 * soll   # alle Pixel, die weiter als 0,675 Striche vom Rand liegen: der Kern einer zu dicken Stelle
        fuell = fuellungen(s)
        sx = vb[2] / im.shape[1]; sy = vb[3] / im.shape[0]
        def in_fuellung(fl):   # Fleck-Mitte in Pfadkoordinaten, liegt sie in einer Füllung?
            p = (vb[0] + (fl[2]+fl[4]) / 2 * sx, vb[1] + (fl[1]+fl[3]) / 2 * sy)
            return any(innen(p, poly) for poly in fuell)
        flecken = [fl for fl in runs(dick) if max(fl[3]-fl[1], fl[4]-fl[2]) > 1.5 * soll and not in_fuellung(fl)]
        duenn_m = r & (2 * d < 0.8 * soll)   # Einzelpixel am Rand von Punkten und Kappen sind normal; eine Strecke länger als die Strichbreite nicht
        duenn_fl = [fl for fl in runs(duenn_m) if max(fl[3]-fl[1], fl[4]-fl[2]) > soll]
        duenn = float(np.percentile(breite, 5)) if breite.size else 0
        med = float(np.median(breite)) if breite.size else 0
        st = []
        if rand: st.append('ANGESCHNITTEN (Tinte am Bildrand)'); ok = False
        if flecken: st.append('ZU DICK über eine Strecke: ' + ', '.join('bei x %d–%d, y %d–%d' % (fl[2], fl[4], fl[1], fl[3]) for fl in flecken)); ok = False
        if duenn_fl: st.append('ZU DÜNN über eine Strecke: ' + ', '.join('bei x %d–%d, y %d–%d' % (fl[2], fl[4], fl[1], fl[3]) for fl in duenn_fl)); ok = False
        if len(set(sw)) > 1: st.append('MEHRERE STRICHSTÄRKEN %s' % sw); ok = False
        an, hinw = anschluesse(s, sw[0])
        if an: st.append('ANSCHLÜSSE: ' + '; '.join(an)); ok = False
        if hinw: st.append('Hinweis: ' + '; '.join(hinw))
        status = '; '.join(st) or 'ok'
        print('%-28s Soll %.1f px  Grat-Median %.1f  5 %% %.1f  95 %% %.1f  %s' % (f, soll, med, duenn, float(np.percentile(breite, 95)) if breite.size else 0, status))
    print('Ergebnis:', 'alle Linien gleichmäßig' if ok else 'Abweichungen, siehe oben')
    return 0 if ok else 1

if __name__ == '__main__':
    sys.exit(main(sys.argv[1], sys.argv[2]))
