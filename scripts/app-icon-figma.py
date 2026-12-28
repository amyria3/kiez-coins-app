#!/usr/bin/env python3
"""
Baut die App-Icons von KiezCoins und der Kalender-App aus Marias Figma-Zeichnungen
(Datei „Kiez Coins“, Seite „App Icons“, Rahmen 582:338 Kater und 584:1836 Kalender, 28.12.2026).

Quellen in design/app-icon/ (1024er-Exporte aus Figma, unverändert):
  kiezcoins.png, kalender.png: das App-Icon mit Herzen (Startbildschirm, Store, Web-App).
  kiezcoins-ohne-herzen.png, kalender-ohne-herzen.png: dieselbe Zeichnung, Herzen ausgeblendet.
  kiezcoins-erweitert*.png: 1624 groß, der 1024er-Rahmen sitzt bei 300/300. Marias Körperumriss läuft im
  Rahmen nach unten und zur Seite weiter, Figma schneidet ihn nur ab. Android braucht diesen Rand, weil
  das Bild dort kleiner sitzt, damit Ohrspitzen im Kreis bleiben.

Kleine Fassungen ohne Herzen (Maria, 28.12.2026: „Auf den kleinen Icons bitte ohne Herzen“, Startbildschirm
mit Herzen): Favicon und Android-Monochrom (Mitteilungen, eingefärbte Icons).

Aufruf im Repo-Ordner: python3 scripts/app-icon-figma.py [--einsetzen]   (braucht Pillow)
  ohne Schalter: schreibt alles nach design/app-icon/fertig/ zum Ansehen.
  --einsetzen: schreibt die KiezCoins-Dateien an ihre Plätze in assets/, public/, website/ und setzt den
  Android-Grund in app.json. Native Icons zählen zum Fingerprint von expo-updates, also nur zusammen mit
  dem nächsten Store-Build (Maria, 28.12.2026: wirksam mit dem nächsten geplanten Build).
"""
import json
import os
import shutil
import sys

from PIL import Image, ImageDraw, ImageFilter

QUELLE = 'design/app-icon'
FERTIG = 'design/app-icon/fertig'
GRUND = '#D7F151'   # Grund in Marias Figma-Rahmen
GRUND_RGB = (215, 241, 81)

# Android: Fläche 108 dp, die Maske zeigt höchstens die Mitte (72 dp), sicher ist ein Kreis von 66 dp.
# Bildbreite in dp, damit Ohrspitzen bzw. Kalenderecken im 66er-Kreis bleiben (gemessen am Umriss).
ANDROID_DP = {'kiezcoins': 56, 'kalender': 60}


def laden(name):
    return Image.open(os.path.join(QUELLE, name)).convert('RGBA')


def rgb(im):
    grund = Image.new('RGBA', im.size, GRUND_RGB + (255,))
    grund.alpha_composite(im)
    return grund.convert('RGB')


def speichern(im, ziel):
    os.makedirs(os.path.dirname(ziel) or '.', exist_ok=True)
    im.save(ziel)


def android_vorn(app, bild, versatz):
    """Bild (Rahmen bei versatz) so auf 108 dp setzen, dass der 1024er-Rahmen ANDROID_DP breit ist."""
    px = 1024  # 108 dp
    skala = ANDROID_DP[app] / 108 * px / 1024
    klein = bild.resize((round(bild.width * skala), round(bild.height * skala)), Image.LANCZOS)
    leinwand = Image.new('RGBA', (px, px), GRUND_RGB + (255,))
    mitte = px / 2 - (versatz + 512) * skala
    leinwand.alpha_composite(klein, (round(mitte), round(mitte)))
    return leinwand


def monochrom(vorn):
    """Weiß, wo die Figur ist, durchsichtig auf dem Grund und auf den dunklen Linien (wie bisher)."""
    aus = Image.new('RGBA', vorn.size, (0, 0, 0, 0))
    q = vorn.convert('RGB').load()
    z = aus.load()
    for y in range(vorn.height):
        for x in range(vorn.width):
            r, g, b = q[x, y]
            grund = abs(r - GRUND_RGB[0]) + abs(g - GRUND_RGB[1]) + abs(b - GRUND_RGB[2]) < 60
            linie = 0.3 * r + 0.59 * g + 0.11 * b < 40
            if not grund and not linie:
                z[x, y] = (255, 255, 255, 255)
    # Kantenpixel zwischen Umriss und Grund sind Mischfarben; Öffnen (3 px) nimmt diese Krümel weg.
    alpha = aus.getchannel('A').filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(3))
    weiss = Image.new('RGBA', aus.size, (255, 255, 255, 0))
    weiss.putalpha(alpha)
    return weiss


def rund(vorn, groesse):
    """Favicon: sichtbare Mitte der Android-Fassung ohne Herzen im Kreis, so bleiben die Ohrspitzen drin."""
    rand = vorn.width * 18 // 108
    im = vorn.crop((rand, rand, vorn.width - rand, vorn.height - rand)).resize((groesse * 4, groesse * 4), Image.LANCZOS)
    maske = Image.new('L', im.size, 0)
    ImageDraw.Draw(maske).ellipse([0, 0, im.width - 1, im.height - 1], fill=255)
    aus = Image.new('RGBA', im.size, (0, 0, 0, 0))
    aus.paste(im, (0, 0), maske)
    return aus.resize((groesse, groesse), Image.LANCZOS)


def bauen(app):
    gross = laden(f'{app}.png')
    ohne = laden(f'{app}-ohne-herzen.png')
    if app == 'kiezcoins':
        breit, breit_ohne, versatz = laden('kiezcoins-erweitert.png'), laden('kiezcoins-erweitert-ohne-herzen.png'), 300
    else:  # Kalender: Grund ringsum ist flach, Rand einfach mit Grund auffüllen
        breit, breit_ohne, versatz = gross, ohne, 0
    vorn = android_vorn(app, breit, versatz)
    vorn_ohne = android_vorn(app, breit_ohne, versatz)
    dateien = {
        'assets/icon.png': rgb(gross),
        'assets/android-icon-foreground.png': vorn,
        'assets/android-icon-background.png': Image.new('RGB', (1024, 1024), GRUND_RGB),
        'assets/android-icon-monochrome.png': monochrom(vorn_ohne),
        'public/apple-touch-icon.png': rgb(gross).resize((180, 180), Image.LANCZOS),
        'public/icon-192.png': rgb(gross).resize((192, 192), Image.LANCZOS),
        'public/icon-512.png': rgb(gross).resize((512, 512), Image.LANCZOS),
        'assets/favicon.png': rund(vorn_ohne, 48),
    }
    if app == 'kiezcoins':
        dateien['website/favicon.png'] = dateien['assets/favicon.png']
    return dateien


einsetzen = '--einsetzen' in sys.argv
for app in ['kiezcoins', 'kalender']:
    for ziel, im in bauen(app).items():
        speichern(im, os.path.join(FERTIG, app, ziel))
        if einsetzen and app == 'kiezcoins':
            speichern(im, ziel)

if einsetzen:
    with open('app.json', encoding='utf-8') as f:
        conf = json.load(f)
    conf['expo']['android']['adaptiveIcon']['backgroundColor'] = GRUND
    with open('app.json', 'w', encoding='utf-8') as f:
        json.dump(conf, f, ensure_ascii=False, indent=2)
        f.write('\n')
    if os.path.isdir('../store-grafiken'):
        shutil.copy(os.path.join(FERTIG, 'kiezcoins/public/icon-512.png'), '../store-grafiken/app-icon-512.png')
    print('Eingesetzt. Native Icons wirken erst mit dem nächsten Store-Build.')
else:
    print(f'Fertig in {FERTIG}/. Einsetzen mit --einsetzen, zusammen mit dem nächsten Store-Build.')
