#!/usr/bin/env python3
"""
Baut die App-Icons von KiezCoins und der Kalender-App aus Marias Figma-Zeichnungen
(Datei „Kiez Coins“, Seite „App Icons“, Rahmen 582:338 Kater und 584:1836 Kalender, 28.12.2026).

Quellen in design/app-icon/ (1024er-Exporte aus Figma, unverändert):
  kiezcoins.png, kalender.png: das App-Icon mit Herzen (Startbildschirm, Store, Web-App).
  kiezcoins-ohne-herzen.png, kalender-ohne-herzen.png: dieselbe Zeichnung, Herzen ausgeblendet.
  *-monochrom.png, *-mitteilung.png: einfarbige Fassungen fürs Android-Monochrom und die Mitteilung, siehe monochrom().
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

from PIL import Image, ImageDraw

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


def android_vorn(app, bild, versatz, grund=GRUND_RGB + (255,)):
    """Bild (Rahmen bei versatz) so auf 108 dp setzen, dass der 1024er-Rahmen ANDROID_DP breit ist."""
    px = 1024  # 108 dp
    skala = ANDROID_DP[app] / 108 * px / 1024
    klein = bild.resize((round(bild.width * skala), round(bild.height * skala)), Image.LANCZOS)
    leinwand = Image.new('RGBA', (px, px), grund or (0, 0, 0, 0))
    mitte = px / 2 - (versatz + 512) * skala
    leinwand.alpha_composite(klein, (round(mitte), round(mitte)))
    return leinwand


def monochrom(app, versatz, fassung='monochrom'):
    """Aus *-monochrom.png (Startbildschirm, 48 dp) bzw. *-mitteilung.png (Mitteilung, 24 dp): einfarbige Fassungen,
    nach Marias Farbfassung von Hand gezeichnet (scripts/app-icon-einfarbig/, 29.12.2026), weiß auf schwarz.
    Helligkeit wird Deckkraft."""
    name = f'kiezcoins-erweitert-{fassung}.png' if app == 'kiezcoins' else f'kalender-{fassung}.png'
    hell = laden(name).convert('L')
    weiss = Image.new('RGBA', hell.size, (255, 255, 255, 0))
    weiss.putalpha(hell)
    rand = android_vorn(app, weiss, versatz, grund=None)
    return rand


def eng(mono):
    """Mitteilungs-Icon: Monochrom eng beschnitten. Android setzt die ganze Datei in 24 dp, mit dem
    108-dp-Rand wäre der Kater dort nur halb so groß."""
    c = mono.crop(mono.getchannel('A').getbbox())
    s = max(c.size)
    q = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    q.paste(c, ((s - c.width) // 2, (s - c.height) // 2))
    return q.resize((192, 192), Image.LANCZOS)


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
        'assets/android-icon-monochrome.png': monochrom(app, versatz),
        'assets/notification-icon.png': eng(monochrom(app, versatz, 'mitteilung')),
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
    for plugin in conf['expo']['plugins']:
        if isinstance(plugin, list) and plugin[0] == 'expo-notifications':
            plugin[1]['icon'] = './assets/notification-icon.png'
    with open('app.json', 'w', encoding='utf-8') as f:
        json.dump(conf, f, ensure_ascii=False, indent=2)
        f.write('\n')
    if os.path.isdir('../store-grafiken'):
        shutil.copy(os.path.join(FERTIG, 'kiezcoins/public/icon-512.png'), '../store-grafiken/app-icon-512.png')
    print('Eingesetzt. Native Icons wirken erst mit dem nächsten Store-Build.')
else:
    print(f'Fertig in {FERTIG}/. Einsetzen mit --einsetzen, zusammen mit dem nächsten Store-Build.')
