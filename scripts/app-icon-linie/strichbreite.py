#!/usr/bin/env python3
"""Misst die Strichbreite entlang der Linie im gerenderten Bild und meldet, wo sie vom Soll abweicht.

    python3 strichbreite.py <svg-ordner> <png-ordner>

Vorher `node render.mjs <svg-ordner> <png-ordner>` (schwarz auf weiß, 1000 px hoch).
Je Icon: Soll aus stroke-width und viewBox-Höhe der SVG; Ist = doppelter Abstand zum Rand auf dem Grat der Linie.
Meldet (1) Stellen, an denen die Linie über eine Strecke zu dick ist (ein Stück doppelt gezogen oder zwei Linien laufen übereinander),
(2) Tinte am Bildrand (viewBox schneidet die Linie an), (3) Verteilung der gemessenen Breite.
Kreuzungen und Abzweige (Bügel am Kopf, Laschen am Kasten) sind kurze dicke Flecken und zählen nicht; eine dicke Strecke länger als
das Anderthalbfache der Strichbreite zählt. Anlass: 2026-12-29 lief im Kalender B das erste Stück des Kastens zweimal (Catmull-Rom mit
pts + pts[:2]), und die von Hand gesetzte viewBox schnitt die Kurve an den Seiten an; vorher am 2026-12-23 ein doppelt laufender Glockenrand."""
import sys, os, re
import numpy as np
from PIL import Image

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
        flecken = [fl for fl in runs(dick) if max(fl[3]-fl[1], fl[4]-fl[2]) > 1.5 * soll]
        duenn_m = r & (2 * d < 0.8 * soll)   # Einzelpixel am Rand von Punkten und Kappen sind normal; eine Strecke länger als die Strichbreite nicht
        duenn_fl = [fl for fl in runs(duenn_m) if max(fl[3]-fl[1], fl[4]-fl[2]) > soll]
        duenn = float(np.percentile(breite, 5)) if breite.size else 0
        med = float(np.median(breite)) if breite.size else 0
        st = []
        if rand: st.append('ANGESCHNITTEN (Tinte am Bildrand)'); ok = False
        if flecken: st.append('ZU DICK über eine Strecke: ' + ', '.join('bei x %d–%d, y %d–%d' % (fl[2], fl[4], fl[1], fl[3]) for fl in flecken)); ok = False
        if duenn_fl: st.append('ZU DÜNN über eine Strecke: ' + ', '.join('bei x %d–%d, y %d–%d' % (fl[2], fl[4], fl[1], fl[3]) for fl in duenn_fl)); ok = False
        if len(sw) > 1: st.append('MEHRERE STRICHSTÄRKEN %s' % sw); ok = False
        status = '; '.join(st) or 'ok'
        print('%-28s Soll %.1f px  Grat-Median %.1f  5 %% %.1f  95 %% %.1f  %s' % (f, soll, med, duenn, float(np.percentile(breite, 95)) if breite.size else 0, status))
    print('Ergebnis:', 'alle Linien gleichmäßig' if ok else 'Abweichungen, siehe oben')
    return 0 if ok else 1

if __name__ == '__main__':
    sys.exit(main(sys.argv[1], sys.argv[2]))
