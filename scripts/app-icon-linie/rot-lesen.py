#!/usr/bin/env python3
"""Marias rote Linien aus einem Blatt lesen und in den Rahmen des Katers umrechnen.

Maria zeichnet in Rot auf das gerenderte Blatt (hier: 2026-12-29_app-icons-linie-weg-b-linie.png, Zelle „Kater, dunkel“).
Das Skript findet die roten Pixel, fittet den gezeichneten Kreis des Icons in der Zelle (Mittelpunkt, Radius in Pixeln) und
rechnet damit jeden roten Pixel in den Rahmen des Katers um (Kreis dort: cK, rK aus linie.py). Je zusammenhängendem roten
Stück entsteht eine Mittellinie: geschlossene Formen (Gläser) als 16 Winkelschritte um den Schwerpunkt, offene Bögen (Augen)
in 8 Spalten, Schlitze (Pupillen) als Lage und Höhe, Nase und Mund als Zeilenprofil. Ergebnis: JSON im Rahmen des Katers.

    python3 rot-lesen.py <blatt-mit-rot.png> <ausgabe.json> [x0 y0 x1 y1 der Zelle in Pixeln]
"""
import sys, json, math
import numpy as np
from PIL import Image
from collections import deque

cK = (482, 500); rK = 620   # wie in linie.py (großes Icon im Kreis)
src, dst = sys.argv[1], sys.argv[2]
x0, y0, x1, y1 = (int(v) for v in sys.argv[3:7]) if len(sys.argv) >= 7 else (1000, 1200, 1600, 1750)
im = np.array(Image.open(src).convert('RGB')).astype(int)
r, g, b = im[..., 0], im[..., 1], im[..., 2]
rot = (r > 150) & (g < 140) & (b < 130) & (r - g > 60)
# Kreis der Zelle: helle Tinte auf dunklem Grund, äußerster Ring
sub = im[y0:y1, x0:x1]; hell = (sub[..., 0] > 200) & (sub[..., 1] > 200) & (sub[..., 2] > 190)
ys, xs = np.nonzero(hell); xs = xs + x0; ys = ys + y0
cx, cy = (xs.min() + xs.max()) / 2, (ys.min() + ys.max()) / 2
d = np.hypot(xs - cx, ys - cy); m = d > 0.9 * d.max()
A = np.c_[2 * xs[m], 2 * ys[m], np.ones(m.sum())]; sol = np.linalg.lstsq(A, xs[m] ** 2 + ys[m] ** 2, rcond=None)[0]
fcx, fcy = sol[0], sol[1]
r_px = d[d > 0.85 * d.max()].mean()   # mittlerer Radius der Ringpixel ≈ Mittellinie des Kreises
sc = rK / r_px   # Rahmeneinheiten je Pixel
def frame(xx, yy): return cK[0] + (xx - fcx) * sc, cK[1] + (yy - fcy) * sc
# zusammenhängende rote Stücke
lab = np.zeros(rot.shape, int); n = 0; H, W = rot.shape
for y, x in zip(*np.nonzero(rot)):
    if lab[y, x]: continue
    n += 1; lab[y, x] = n; q = deque([(x, y)])
    while q:
        a, c = q.popleft()
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                xx, yy = a + dx, c + dy
                if 0 <= xx < W and 0 <= yy < H and rot[yy, xx] and not lab[yy, xx]: lab[yy, xx] = n; q.append((xx, yy))
teile = []
for i in range(1, n + 1):
    yy, xx = np.nonzero(lab == i)
    if len(xx) < 15: continue
    fx, fy = frame(xx.astype(float), yy.astype(float))
    teile.append((len(xx), fx, fy))
out = {'quelle': src, 'kreis_px': [fcx, fcy, r_px], 'einheiten_je_px': sc, 'teile': {}}
def geschlossen(fx, fy):
    cx, cy = fx.mean(), fy.mean(); ang = np.arctan2(fy - cy, fx - cx); rad = np.hypot(fx - cx, fy - cy); pts = []
    for k in range(16):
        a0 = -math.pi + k * 2 * math.pi / 16; s = (ang >= a0) & (ang < a0 + 2 * math.pi / 16)
        if s.sum(): rr = np.median(rad[s]); a = a0 + math.pi / 16; pts.append([round(cx + rr * math.cos(a)), round(cy + rr * math.sin(a))])
    return pts
def bogen(fx, fy, n=8):
    xs_ = np.linspace(fx.min(), fx.max(), n + 1); pts = []
    for a, b_ in zip(xs_[:-1], xs_[1:]):
        s = (fx >= a) & (fx <= b_); pts.append([round((a + b_) / 2), round(np.median(fy[s]))])
    pts[0][0] = round(fx.min()); pts[-1][0] = round(fx.max()); return pts
for cnt, fx, fy in teile:
    xm, ym = fx.mean(), fy.mean()
    if cnt > 1000 and 440 < ym < 620: out['teile']['glas_links' if xm < cK[0] else 'glas_rechts'] = geschlossen(fx, fy)
    elif cnt > 300 and fy.max() < 470: out['teile']['auge_links' if xm < cK[0] else 'auge_rechts'] = bogen(fx, fy)
    elif cnt < 100 and fy.max() < 470: out['teile']['pupille_links' if xm < cK[0] else 'pupille_rechts'] = {'x': round(xm), 'oben': round(fy.min()), 'unten': round(fy.max()), 'breite': round(fx.max() - fx.min())}
    elif fy.min() > 600:
        zeilen = []
        for y in range(int(fy.min()), int(fy.max()) + 1, 8):
            s = (fy >= y) & (fy < y + 8)
            if not s.sum(): continue
            xs_ = np.sort(fx[s]); gaps = np.nonzero(np.diff(xs_) > 6)[0]; segs = []; st = 0
            for gidx in list(gaps) + [len(xs_) - 1]: segs.append([round(xs_[st]), round(xs_[gidx])]); st = gidx + 1
            zeilen.append([y, segs])
        out['teile']['nase_mund_zeilen'] = zeilen
    else: out['teile'].setdefault('sonst', []).append([round(fx.min()), round(fx.max()), round(fy.min()), round(fy.max()), int(cnt)])
json.dump(out, open(dst, 'w'), indent=1)
print(json.dumps({k: (v if not isinstance(v, list) or len(v) < 20 else '%d Zeilen' % len(v)) for k, v in out['teile'].items()}, indent=0)[:1500])
