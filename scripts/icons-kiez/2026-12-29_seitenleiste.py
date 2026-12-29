# Seitenleiste (Fenster mit linker Leiste) für Kiez und Klartext, gezeichnet nach design/Icons_zeichnen.md
# („So entsteht ein neues Icon“, Raster aus Icon_Regelwerk.md). Maria, 2026-12-29: „dieses Zeichen als Icon
# nachzeichnen. Bitte die Anweisungen für das Zeichnen korrekt wählen! Dieses Icon zeigen, wenn die linke Leiste
# zugeklappt ist, sonst x zeigen“. Vorlage der Bedeutung: Phosphor `sidebar-simple` (bleibt in Mono).
#
# Darias Vektoren zuerst: Der Rahmen ist der Umriss ihres Briefs (`message` in svgs.ts, assets/icons/message.svg):
# linke Kante, Boden und rechte Kante des Briefkörpers, als Oberkante die Oberkante der Klappe. Nur in der Breite
# auf das Fenster umgerechnet, die Höhe ist schon 34 von 35. Keine hand() darüber: ihre Kante trägt die Unruhe.
# Fenster und Leiste sind Aussparungen; der Rahmen und der Steg zwischen Leiste und Fenster sind Bänder in Federbreite
# (2,8). Der Steg ist von Hand gesetzt: oben etwas weiter rechts als unten, leicht gebogen, kein Knick (kleines Teil).
# Klartext aus derselben Form: Rahmen als Mittellinie des Bands (ihre Kante 1,4 nach innen), Steg als ein Strich, der
# an der Rahmenlinie ansetzt (Ende einen halben Strich vor der Mittellinie, Kappe reicht bis dorthin).
# Aufruf: python3 scripts/icons-kiez/2026-12-29_seitenleiste.py <repo> <aus.json>
import re, math, json, sys, os
REPO = sys.argv[1]; OUT = sys.argv[2]
sys.path.insert(0, os.path.join(REPO, 'scripts/app-icon-linie')); import linie as L

src = open(os.path.join(REPO, 'packages/ui/components/icons/svgs.ts')).read()
msg = re.search(r"'?message'?: \{\s*width: ([\d.]+),\s*height: ([\d.]+),\s*svg: \(c\) =>\s*`([^`]+)`", src).group(3)
subs = L.parse(re.search(r' d="([^"]+)"', msg).group(1))
body, flap = subs[0], subs[6]            # Teilpfad 0: Körper (Segmente 9–23 sind rechte Kante, Boden, linke Kante), 6: Klappe

W, H = 40.0, 35.0                        # Zeichenfläche: 35 hoch, Breite frei (Fenster etwas breiter als hoch)
FEDER, LUECKE = 2.8, 1.4
X = lambda x: 0.5 + (x - 0.9) * (39.0 / 46.2)   # ihre Breite 0,9…47,1 → 0,5…39,5; y bleibt (0,5…34,5 = Tinte 34)
Y = lambda y: y
m = lambda p: (X(p[0]), Y(p[1]))

def seg_map(s): return (s[0],) + tuple(m(p) for p in s[1:])
# Umriss im Uhrzeigersinn: Oberkante der Klappe (ihr Segment 8, eine fast gerade Linie), ihr Haken oben rechts
# (Segmente 0 und 1), Anschluss an die rechte Kante (Segment 9 beginnt bei 46,8/5,1), dann ihre rechte Kante, Boden,
# linke Kante (Segmente 9–23), Anschluss zur Klappe (ihre Ecke 1,9/3,3 → 4,6/1,3).
oben = [('L', m((4.6, 1.3)), m((43.5, 0.6)))]
oben += [seg_map(flap[0]), seg_map(flap[1])]
oben += [('L', m((47.1, 1.6)), m(body[9][1]))]
rest = [seg_map(s) for s in body[9:]]
schluss = [('L', m(body[23][-1]), m((4.6, 1.3)))]
aussen = oben + rest + schluss

# Punkte der Außenkante dicht abtasten (für Band-Innenkanten und Mittellinie)
def punkte(sub, n=24):
    return [p for _, _, p in L.flatten(sub, n)]
A = punkte(aussen)

def innen_kante(P, d):
    """Kante um d nach innen (Umlauf im Uhrzeigersinn, Innenseite rechts der Laufrichtung) – trägt ihre Unruhe mit."""
    out = []; n = len(P)
    for i in range(n):
        p0, p1 = P[i - 1], P[(i + 1) % n]; tx, ty = p1[0] - p0[0], p1[1] - p0[1]; l = math.hypot(tx, ty) or 1
        out.append((P[i][0] - ty / l * d, P[i][1] + tx / l * d))
    return out

def schleifen_weg(P, fenster=24):
    """Kleine Schleifen der nach innen versetzten Kante (an engen Ecken, etwa ihrem Haken oben rechts) herausschneiden:
    kreuzen sich zwei nahe Stücke, fällt das Stück dazwischen weg. Nur Geometrie, keine Glättung."""
    def kreuzt(a, b, c, d):
        def ori(p, q, r): return (q[0]-p[0])*(r[1]-p[1]) - (q[1]-p[1])*(r[0]-p[0])
        return (ori(a, b, c) > 0) != (ori(a, b, d) > 0) and (ori(c, d, a) > 0) != (ori(c, d, b) > 0)
    P = list(P); i = 0
    while i < len(P):
        n = len(P); getroffen = False
        for j in range(i + 2, min(i + fenster, i + n - 2)):
            if j < n - 1 and kreuzt(P[i], P[i + 1], P[j], P[j + 1]):
                del P[i + 1:j + 1]; getroffen = True; break
        if not getroffen: i += 1
    return P

def abstand_halten(P, A, d):
    """Punkte der versetzten Kante, die näher als d an der Außenkante liegen (Spitzen an engen Stellen), fallen weg."""
    def dist(q):
        best = 1e9
        for i in range(len(A)):
            a, b = A[i - 1], A[i]; vx, vy = b[0] - a[0], b[1] - a[1]; l2 = vx * vx + vy * vy or 1e-9
            t = max(0, min(1, ((q[0] - a[0]) * vx + (q[1] - a[1]) * vy) / l2))
            best = min(best, math.hypot(q[0] - a[0] - vx * t, q[1] - a[1] - vy * t))
        return best
    return [q for q in P if dist(q) >= d * 0.93]

def ausduennen(P, schritt):
    out = [P[0]]
    for p in P[1:]:
        if math.hypot(p[0] - out[-1][0], p[1] - out[-1][1]) >= schritt: out.append(p)
    return out

MITTE = ausduennen(abstand_halten(schleifen_weg(innen_kante(A, FEDER / 2)), A, FEDER / 2), 0.6)      # Klartext: Mittellinie des Rahmenbands
INNEN = abstand_halten(schleifen_weg(innen_kante(A, FEDER)), A, FEDER)            # Innenkante des Rahmenbands (Kiez)

# Steg: Lage von Hand gesetzt (Mitte oben 12,9, unten 12,4, Leiste ≈ 30 % des Fensters). Seine Hand kommt aus Darias
# Brief: die Mittellinie eines ihrer kurzen Striche unten rechts (Teilpfad 4, der mit dem Knick oben), auf die Steghöhe
# gestreckt, seitliche Abweichung dreifach, damit sie bei der Länge sichtbar bleibt (wie „Mit den Strichen aus Darias
# Brief“ bei Herz und Feed). Kein Zufall, keine Welle.
STEG_OBEN, STEG_UNTEN = 12.9, 12.4
def strich_profil(sub, n=11):
    P = punkte(sub, 8); y0, y1 = min(p[1] for p in P), max(p[1] for p in P); xs = []
    for i in range(n):
        y = y0 + (y1 - y0) * (i + 0.5) / n; c = sorted(p[0] for _, _, p in L.crossings(sub, y))
        xs.append((c[0] + c[-1]) / 2 if len(c) >= 2 else xs[-1])
    a, b = xs[0], xs[-1]
    return [x - (a + (b - a) * i / (n - 1)) for i, x in enumerate(xs)]      # Abweichung von der Geraden durch die Enden
PROFIL = strich_profil(subs[4])
def steg_x(t):
    i = min(len(PROFIL) - 2, max(0, int(t * (len(PROFIL) - 1)))); f_ = t * (len(PROFIL) - 1) - i
    dev = PROFIL[i] * (1 - f_) + PROFIL[i + 1] * f_
    return STEG_OBEN + (STEG_UNTEN - STEG_OBEN) * t + dev * 3.0

def loch(seite):
    """Aussparung links oder rechts des Stegs: der Teil der Innenkante des Rahmens auf dieser Seite (zusammenhängender
    Lauf der geschlossenen Kante, trägt ihre Ecken und Unruhe), geschlossen durch die Kante des Stegs."""
    ys = [p[1] for p in INNEN]; y0, y1 = min(ys), max(ys)
    grenze = lambda y: steg_x((y - y0) / (y1 - y0)) + (-FEDER / 2 if seite == 'links' else FEDER / 2)
    drin = [(p[0] < grenze(p[1]) - 0.05) if seite == 'links' else (p[0] > grenze(p[1]) + 0.05) for p in INNEN]
    n = len(INNEN); i0 = next(i for i in range(n) if drin[i] and not drin[i - 1])      # Anfang des Laufs
    lauf = []; i = i0
    while drin[i % n] and len(lauf) < n: lauf.append(INNEN[i % n]); i += 1
    # Steg-Kante vom Ende des Laufs zurück zum Anfang (Höhe aus den Enden)
    ya, yb = lauf[-1][1], lauf[0][1]
    ts = [k / 10 for k in range(1, 10)]
    kante = [(grenze(ya + (yb - ya) * t), ya + (yb - ya) * t) for t in ts]
    return ausduennen(lauf + kante, 0.8)

links_loch = loch('links')
rechts_loch = loch('rechts')

def ecken_runden(P, r=1.1):
    """Ecken der Löcher leicht runden: Knoten, an denen die Richtung um mehr als 50° springt, durch zwei Punkte ersetzen."""
    out = []; n = len(P)
    for i in range(n):
        a, b, c = P[i - 1], P[i], P[(i + 1) % n]
        v1 = (b[0] - a[0], b[1] - a[1]); v2 = (c[0] - b[0], c[1] - b[1]); l1 = math.hypot(*v1) or 1; l2 = math.hypot(*v2) or 1
        cosw = (v1[0] * v2[0] + v1[1] * v2[1]) / (l1 * l2)
        if cosw < math.cos(math.radians(50)):
            k1 = min(r, l1 * 0.5) / l1; k2 = min(r, l2 * 0.5) / l2
            out.append((b[0] - v1[0] * k1, b[1] - v1[1] * k1)); out.append((b[0] + v2[0] * k2, b[1] + v2[1] * k2))
        else: out.append(b)
    return out
links_loch = ecken_runden(links_loch); rechts_loch = ecken_runden(rechts_loch)

f = lambda v: ('%.2f' % v).rstrip('0').rstrip('.')
poly = lambda P: 'M' + 'L'.join('%s %s' % (f(x), f(y)) for x, y in P) + 'Z'
d_aussen = L.d_of(aussen, True)
kiez_path = d_aussen + poly(links_loch) + poly(rechts_loch)

# Klartext: Mittellinie geschlossen (Catmull-Rom einmal herum, Tangenten über den Anfang), Steg als Strich
mitte_d = L.smooth_closed(MITTE) if hasattr(L, 'smooth_closed') else poly(MITTE)
ST = 1.5 * (H / 36)     # Strich in Einheiten bei 36 pt Zeile
y_mitte_oben = min(p[1] for p in MITTE if abs(p[0] - STEG_OBEN) < 3) ; y_mitte_unten = max(p[1] for p in MITTE if abs(p[0] - STEG_UNTEN) < 3)
steg_pts = [(steg_x(t), (y_mitte_oben + ST / 2) + ((y_mitte_unten - ST / 2) - (y_mitte_oben + ST / 2)) * t) for t in [i / 10 for i in range(11)]]
steg_d = L.smooth_d(steg_pts) if hasattr(L, 'smooth_d') else 'M' + 'L'.join('%s %s' % (f(x), f(y)) for x, y in steg_pts)

kiez_svg = '<svg width="%s" height="%s" viewBox="0 0 %s %s" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="%s" fill="${c}" fill-rule="evenodd"/></svg>' % (f(W), f(H), f(W), f(H), kiez_path)
kt_paths = '<path d="%s"/><path d="%s"/>' % (mitte_d, steg_d)
json.dump({'W': W, 'H': H, 'kiez': kiez_svg, 'kt_vb': '0 0 %s %s' % (f(W), f(H)), 'kt': kt_paths, 'steg': steg_pts}, open(OUT, 'w'), indent=1)
# Vorschau nebeneinander (Kiez, Klartext) für den eigenen Blick
prev = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 92 39"><rect x="-2" y="-2" width="92" height="39" fill="#F4F1EA"/>' \
    + '<g><path d="%s" fill="#0D0E19" fill-rule="evenodd"/></g>' % kiez_path \
    + '<g transform="translate(48 0)" stroke="#0D0E19" stroke-width="%s" fill="none" stroke-linecap="round" stroke-linejoin="round">%s</g></svg>' % (f(ST), kt_paths)
open(OUT.replace('.json', '-vorschau.svg'), 'w').write(prev)
print('Außen', len(aussen), 'Segmente; Mittellinie', len(MITTE), 'Punkte; Löcher', len(links_loch), len(rechts_loch))
