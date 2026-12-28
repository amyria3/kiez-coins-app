#!/usr/bin/env python3
"""Prüft die Startbildschirm-Vorschau auf einem Blatt: Innerhalb jeder 72-dp-Kreiszelle darf am Rand des Kreises keine Tinte liegen.
Aufruf: python3 vorschau-pruefen.py blatt.png   (liest blatt.png.zellen.json, das blatt-b.mjs schreibt)
Ein Strich, der den Kreisrand berührt, wird vom Launcher abgeschnitten; der gezeichnete Kreis muss frei im sichtbaren Kreis liegen."""
import json, sys
import numpy as np
from PIL import Image

def main(png):
    meta = json.load(open(png + '.zellen.json'))
    sc = meta['scale']
    im = np.array(Image.open(png).convert('RGB')).astype(int)
    schlecht = 0
    for k, z in enumerate(meta['zellen']):
        x0, y0 = int(round(z['x'] * sc)), int(round(z['y'] * sc))
        d = int(round(z['w'] * sc))
        cell = im[y0:y0 + d, x0:x0 + d]
        if cell.shape[0] != d or cell.shape[1] != d:
            print(f'Zelle {k}: liegt nicht ganz im Bild'); schlecht += 1; continue
        r = d / 2
        yy, xx = np.mgrid[0:d, 0:d]
        dist = np.hypot(xx + 0.5 - r, yy + 0.5 - r)
        innen = dist < r - 0.5
        # Grundfarbe = häufigste Farbe innerhalb des Kreises
        px = cell[innen].reshape(-1, 3)
        farben, n = np.unique(px, axis=0, return_counts=True)
        grund = farben[n.argmax()]
        hexf = z.get('tinte') or '#000'
        tf = np.array([int(hexf[i:i + 2], 16) for i in (1, 3, 5)])
        # Tinte = Pixel, die der Strichfarbe näher sind als der Grundfarbe; der weiche Kreisrand selbst (äußerste 1,5 px) zählt nicht
        tinte = (np.abs(cell - tf).sum(2) < np.abs(cell - grund).sum(2)) & (dist < r - 1.5)
        rand = tinte & (dist >= r - 2.5 * sc)       # Tinte näher als 2,5 dp am Kreisrand
        if rand.any():
            ys, xs = np.where(rand)
            print(f'Zelle {k} bei x {x0} y {y0}: Tinte am Kreisrand ({rand.sum()} Pixel, z. B. x {x0 + xs[0]} y {y0 + ys[0]})'); schlecht += 1
        else:
            # Abstand der Tinte zum Rand in dp
            frei = (r - dist[tinte].max()) / sc if tinte.any() else r / sc
            print(f'Zelle {k}: ok, Tinte endet {frei:.1f} dp vor dem Kreisrand')
    print('Vorschau:', 'FEHLER, Tinte am Kreisrand' if schlecht else 'kein Strich berührt den Kreisrand')
    return 1 if schlecht else 0

if __name__ == '__main__':
    sys.exit(main(sys.argv[1]))
