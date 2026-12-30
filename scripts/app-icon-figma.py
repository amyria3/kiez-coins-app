#!/usr/bin/env python3
"""
Baut die App-Icons von KiezCoins und der Kalender-App aus Marias Figma-Zeichnungen
(Datei „Kiez Coins“, Seite „App Icons“, Rahmen 582:338 Kater und 584:1836 Kalender, 28.12.2026).

Quellen in design/app-icon/ (1024er-Exporte aus Figma, durchsichtig: der Grund-Vektor ist beim Export ausgeblendet,
den Grund setzt dieses Skript, siehe GRUENDE. Zusammengesetzt auf Marias Grün ergeben sie ihre Figma-Rahmen
bis auf Rundungsreste; geprüft 2026-12-29):
  kiezcoins.png, kalender.png: das App-Icon mit Herzen (Startbildschirm, Store, Web-App).
  kiezcoins-ohne-herzen.png, kalender-ohne-herzen.png: dieselbe Zeichnung, Herzen ausgeblendet.
  linie/*-B-themen.png, linie/*-B-mitteilung.png: einfarbige Fassungen als Linie (Weg B, Maria 28.12.2026, 23:10),
  gerendert aus den SVGs daneben mit scripts/app-icon-linie/png.mjs, siehe linie().
  kiezcoins-erweitert*.png: 1624 groß, der 1024er-Rahmen sitzt bei 300/300. Marias Körperumriss läuft im
  Rahmen nach unten und zur Seite weiter, Figma schneidet ihn nur ab. Android braucht diesen Rand, weil
  das Bild dort kleiner sitzt, damit Ohrspitzen im Kreis bleiben.

Kleine Fassungen ohne Herzen (Maria, 28.12.2026: „Auf den kleinen Icons bitte ohne Herzen“, Startbildschirm
mit Herzen): Favicon und Android-Monochrom (Mitteilungen, eingefärbte Icons).

Aufruf im Repo-Ordner: python3 scripts/app-icon-figma.py [--einsetzen]   (braucht Pillow)
  ohne Schalter: schreibt alles nach design/app-icon/fertig/ zum Ansehen.
  --kalender: schreibt die Kalender-Dateien nach apps/kalender/assets/app-icon/ und trägt sie in
  apps/kalender/app.json ein (Icon, Android adaptiv mit Monochrom, Mitteilungssymbol, Favicon). Zählt zum
  Fingerprint der Kalender-App, also vor deren erstem Store-Build.
  --kalender-web: nur das Browser-Symbol des Kalenders (favicon.png, apple-touch-icon.png, icon-192/512.png in apps/kalender/public/,
  verlinkt in dessen index.html). Ändert den Fingerprint nicht, darf also jederzeit laufen.
  --einsetzen: schreibt die KiezCoins-Dateien an ihre Plätze in assets/, public/, website/ und setzt den
  Android-Grund in app.json. Native Icons zählen zum Fingerprint von expo-updates, also nur zusammen mit
  dem nächsten Store-Build (Maria, 28.12.2026: wirksam mit dem nächsten geplanten Build).
"""
import json
import math
import os
import shutil
import sys

from PIL import Image, ImageDraw

QUELLE = 'design/app-icon'
FERTIG = 'design/app-icon/fertig'
# Grund je App. Marias Figma-Rahmen haben Grün #D7F151. Maria, 2026-12-29: „ich möchte wieder das Gelb aus dem
# letzten Build statt des quietsch-grün“, also Senf #ECCF55 wie in Build 1.0.1 (assets/icon.png). Für den Kalender
# ist das noch offen, er bleibt bis zu ihrem Wort grün.
GRUENDE = {'kiezcoins': '#ECCF55', 'kalender': '#ECCF55'}


def grund_rgb(app):
    h = GRUENDE[app].lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))

# Android: Fläche 108 dp, die Maske zeigt höchstens die Mitte (72 dp), sicher ist ein Kreis von 66 dp.
# Bildbreite in dp, damit Ohrspitzen bzw. Kalenderecken im 66er-Kreis bleiben (gemessen am Umriss).
ANDROID_DP = {'kiezcoins': 56, 'kalender': 60}


def laden(name):
    return Image.open(os.path.join(QUELLE, name)).convert('RGBA')


def rgb(im, app):
    grund = Image.new('RGBA', im.size, grund_rgb(app) + (255,))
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
    leinwand = Image.new('RGBA', (px, px), grund_rgb(app) + (255,))
    mitte = px / 2 - (versatz + 512) * skala
    leinwand.alpha_composite(klein, (round(mitte), round(mitte)))
    return leinwand


def linie(app, fassung):
    """Einfarbige Fassung als Linie, weiß auf durchsichtig. Die PNG ist schon so hoch gerendert wie das Motiv
    (mal 4), hier wird sie nur verkleinert und mittig gesetzt.
    themen: Android-Monochrom-Ebene, 108 dp (1024 px). mitteilung: Mitteilungssymbol, die ganze Datei sind 24 dp (192 px).
    Wie groß das Motiv ist, steht als data-hoehe-dp im SVG."""
    motiv = 'kater' if app == 'kiezcoins' else 'kalender'
    bild = laden(f'linie/{motiv}-B-{fassung}.png')
    px = 1024 if fassung == 'themen' else 192
    klein = bild.resize((round(bild.width / 4), round(bild.height / 4)), Image.LANCZOS)
    leinwand = Image.new('RGBA', (px, px), (0, 0, 0, 0))
    leinwand.alpha_composite(klein, ((px - klein.width) // 2, (px - klein.height) // 2))
    return leinwand


def rund(vorn, groesse):
    """Favicon: sichtbare Mitte der Android-Fassung ohne Herzen im Kreis, so bleiben die Ohrspitzen drin."""
    rand = vorn.width * 18 // 108
    im = vorn.crop((rand, rand, vorn.width - rand, vorn.height - rand)).resize((groesse * 4, groesse * 4), Image.LANCZOS)
    maske = Image.new('L', im.size, 0)
    ImageDraw.Draw(maske).ellipse([0, 0, im.width - 1, im.height - 1], fill=255)
    aus = Image.new('RGBA', im.size, (0, 0, 0, 0))
    aus.paste(im, (0, 0), maske)
    return aus.resize((groesse, groesse), Image.LANCZOS)


# Schwarzer Rand ums iPhone-Icon (Maria, 2026-12-30: „Schwarze Linie außen um das Icon herum, im Schwarzton den
# wir eh nutzen“, abgenommen „Natürlich für alle drei“). Tinte der Icon-Kontur #0D0E19, 14 px bei 1024 (Kontur des
# Kalenders). Innenkante folgt Apples Eckenform (Superellipse n=5 als Annäherung), außen ist alles bis zum Bildrand
# Tinte, damit die Maske immer im Schwarz schneidet. Nur iOS-Icon und apple-touch-icon: Android und Favicon schneiden
# je Hersteller anders zu, dort ohne Rand.
RAND_TINTE = (13, 14, 25)
RAND_PX = 14


def rand(im, w=RAND_PX, s=4):
    im = im.convert('RGB').resize((1024, 1024))
    gross_ = im.resize((1024 * s, 1024 * s), Image.LANCZOS)
    r, n, k = 512 - w / 2, 5.0, 2880
    p = []
    for i in range(k):
        t = 2 * math.pi * i / k
        ct, st = math.cos(t), math.sin(t)
        p.append((512 + r * math.copysign(abs(ct) ** (2 / n), ct), 512 + r * math.copysign(abs(st) ** (2 / n), st)))
    innen = []
    for i in range(k):
        (ax, ay), (bx, by) = p[i - 1], p[(i + 1) % k]
        L = math.hypot(bx - ax, by - ay)
        nx, ny = (by - ay) / L, -(bx - ax) / L
        if nx * (p[i][0] - 512) + ny * (p[i][1] - 512) < 0:
            nx, ny = -nx, -ny
        innen.append(((p[i][0] - nx * w / 2) * s, (p[i][1] - ny * w / 2) * s))
    m = Image.new('L', gross_.size, 255)
    ImageDraw.Draw(m).polygon(innen, fill=0)
    gross_.paste(Image.new('RGB', gross_.size, RAND_TINTE), (0, 0), m)
    return gross_.resize((1024, 1024), Image.LANCZOS)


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
        'assets/icon.png': rand(rgb(gross, app)),
        'assets/android-icon-foreground.png': vorn,
        'assets/android-icon-background.png': Image.new('RGB', (1024, 1024), grund_rgb(app)),
        'assets/android-icon-monochrome.png': linie(app, 'themen'),
        'assets/notification-icon.png': linie(app, 'mitteilung'),
        'public/apple-touch-icon.png': rand(rgb(gross, app)).resize((180, 180), Image.LANCZOS),
        'public/icon-192.png': rgb(gross, app).resize((192, 192), Image.LANCZOS),
        'public/icon-512.png': rgb(gross, app).resize((512, 512), Image.LANCZOS),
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
    conf['expo']['android']['adaptiveIcon']['backgroundColor'] = GRUENDE['kiezcoins']
    for plugin in conf['expo']['plugins']:
        if isinstance(plugin, list) and plugin[0] == 'expo-notifications':
            plugin[1]['icon'] = './assets/notification-icon.png'
    with open('app.json', 'w', encoding='utf-8') as f:
        json.dump(conf, f, ensure_ascii=False, indent=2)
        f.write('\n')
    if os.path.isdir('../store-grafiken'):
        shutil.copy(os.path.join(FERTIG, 'kiezcoins/public/icon-512.png'), '../store-grafiken/app-icon-512.png')
    print('Eingesetzt. Native Icons wirken erst mit dem nächsten Store-Build.')

if '--kalender' in sys.argv:
    KAL = 'apps/kalender'
    for ziel, im in bauen('kalender').items():
        if ziel.startswith('assets/') or ziel.startswith('public/'):
            speichern(im, os.path.join(KAL, 'assets/app-icon', os.path.basename(ziel)))
    with open(os.path.join(KAL, 'app.json'), encoding='utf-8') as f:
        conf = json.load(f)
    e = conf['expo']
    e['icon'] = './assets/app-icon/icon.png'
    e['android']['adaptiveIcon'] = {
        'foregroundImage': './assets/app-icon/android-icon-foreground.png',
        'backgroundColor': GRUENDE['kalender'],
        'monochromeImage': './assets/app-icon/android-icon-monochrome.png',
    }
    e['web']['favicon'] = './assets/app-icon/favicon.png'
    for plugin in e['plugins']:
        if isinstance(plugin, list) and plugin[0] == 'expo-notifications':
            plugin[1]['icon'] = './assets/app-icon/notification-icon.png'
    with open(os.path.join(KAL, 'app.json'), 'w', encoding='utf-8') as f:
        json.dump(conf, f, ensure_ascii=False, indent=2)
        f.write('\n')
    print('Kalender eingesetzt. Wirkt mit dem nächsten Store-Build der Kalender-App.')

if '--kalender-web' in sys.argv:
    dateien = bauen('kalender')
    speichern(dateien['assets/favicon.png'], 'apps/kalender/public/favicon.png')
    speichern(dateien['public/apple-touch-icon.png'], 'apps/kalender/public/apple-touch-icon.png')
    # Für das Web-Manifest (Installieren am Android, Teilen-Menü „Aus einer Nachricht“, 2026-12-29)
    speichern(dateien['public/icon-192.png'], 'apps/kalender/public/icon-192.png')
    speichern(dateien['public/icon-512.png'], 'apps/kalender/public/icon-512.png')
    print('Browser-Symbol des Kalenders eingesetzt.')

if not einsetzen and not any(a.startswith('--kalender') for a in sys.argv):
    print(f'Fertig in {FERTIG}/. Einsetzen mit --einsetzen, zusammen mit dem nächsten Store-Build.')
