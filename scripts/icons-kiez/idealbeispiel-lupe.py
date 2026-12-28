# Idealbeispiel für ein Outline-Icon: die Lupe aus dem dritten Doku-Test (2026-12-23), seit PR #1182 das Icon `search`.
# Maria Arkadieff, 2026-12-23, 22:07: „klasse“. 2026-12-28: „als ein Idealbeispiel für das Verfahren nehmen“.
# Ein frischer Chat hat sie allein nach der Doku gezeichnet (Doku-Repo kiez-coins/design/Icons_zeichnen.md,
# Abschnitt „Idealbeispiel: die Lupe“). Ring aus Marias Kamera-Ring (svgs.ts camera, Teilpfade 3/4),
# Hals, Griff und Glanz von Hand gesetzt (lokale Achse u entlang des Griffs, v quer), dann 45° gelegt. Kein hand().
# Aufruf: python3 scripts/icons-kiez/idealbeispiel-lupe.py <app-repo> <aus.json> ['{"so":0.96,"si":0.99,"ang":45,"k":1.015}']
# Das JSON hält w (Breite der Zeichenfläche), kiez (SVG für svgs.ts) und kt (Pfade für klartextSvgs.ts).
# Mit den Standardwerten gibt es zeichengleich die Pfade, die in der App stehen (geprüft 2026-12-28).
import re, math, json, sys
REPO=sys.argv[1]; OUTFILE=sys.argv[2]
src=open(REPO+'/packages/ui/components/icons/svgs.ts').read()
cam=re.search(r"'?camera'?: \{\s*width: (\d+),\s*height: (\d+),\s*svg: \(c\) =>\s*`([^`]+)`",src).group(3)
d0=re.findall(r' d="([^"]+)"',cam)[0]
subs=[s for s in re.split(r'(?=M)',d0) if s.strip()]
outer,inner=subs[2],subs[3]
kt=open(REPO+'/packages/ui/components/icons/klartextSvgs.ts').read()
ktcam=re.search(r"'camera': make\('[^']+', '([^']+)'\)",kt).group(1)
ktring=re.findall(r' d="([^"]+)"',ktcam)[1]
def pts(d): return [float(x) for x in re.findall(r'-?\d+\.?\d*',d)]
def bbox(d):
    n=pts(d); xs=n[0::2]; ys=n[1::2]; return min(xs),min(ys),max(xs),max(ys)
def mapd(d,f):
    toks=re.findall(r'[A-Za-z]|-?\d+\.?\d*',d); out=[]; buf=[]
    for t in toks:
        if t.isalpha():
            out.append(t)
        else:
            buf.append(float(t))
            if len(buf)==2: x,y=f(*buf); out.append('%.2f %.2f'%(x,y)); buf=[]
    s=''; 
    for t in out: s+=t if len(t)==1 else (t if s[-1:].isalpha() else ' '+t)
    return s
C=(12.3,11.8)
ob=bbox(outer); oc=((ob[0]+ob[2])/2,(ob[1]+ob[3])/2)
ib=bbox(inner); ic=((ib[0]+ib[2])/2,(ib[1]+ib[3])/2)
SO=0.96  # innen getrennt skaliert (si), damit das Band 2,8 wird
P=json.loads(sys.argv[3]) if len(sys.argv)>3 else {}
# Standardwerte = Einbau in die App (si 0,99, k 1,015; am 2026-12-28 aus den eingebauten Pfaden zurückgerechnet)
SO=P.get('so',SO); SI=P.get('si',0.99)
ring_o=mapd(outer,lambda x,y:(C[0]+(x-oc[0])*SO,C[1]+(y-oc[1])*SO))
ring_i=mapd(inner,lambda x,y:(C[0]+(ic[0]-oc[0])*SO+(x-ic[0])*SI,C[1]+(ic[1]-oc[1])*SO+(y-ic[1])*SI))
kb=bbox(ktring); kc=((kb[0]+kb[2])/2,(kb[1]+kb[3])/2)
KS=P.get('ks',(SO*22.3+SI*16.4)/2/(kb[3]-kb[1]))
# Klartext-Ring: dieselbe Kiez-Außenkante, auf die Mitte des Bands gezogen (ein Kreis, keine zwei Kanten)
KM=SO-2.65/1.085/23.0
ring_kt=mapd(outer,lambda x,y:(C[0]+(x-oc[0])*KM,C[1]+(y-oc[1])*KM))
A=math.radians(P.get('ang',45))
def rot(u,v): return (C[0]+u*math.cos(A)-v*math.sin(A), C[1]+u*math.sin(A)+v*math.cos(A))
# Griff von Hand: Hals in Federbreite, Schulter, Griff gedrungen, unten etwas bauchiger als oben, eine Delle oben
griff_lokal=('M9.30 -1.45 C11.20 -1.35 12.60 -1.52 14.00 -1.42 C14.35 -1.45 14.50 -2.20 14.90 -2.45 '
 'C17.80 -2.75 18.90 -2.70 19.60 -2.58 C20.40 -2.90 22.60 -3.05 24.60 -2.95 C26.60 -2.90 27.90 -1.90 28.00 -0.20 '
 'C28.10 1.60 26.90 2.95 24.90 3.10 C23.10 3.22 22.15 3.32 21.30 3.02 C20.30 3.30 17.90 2.95 15.10 2.55 C14.60 2.45 14.45 1.75 14.10 1.45 '
 'C12.50 1.38 11.00 1.50 9.30 1.38 Z')
griff=mapd(griff_lokal,rot)
# Klartext: Hals als Strich vom Ring bis an den Griff, Griff als Außenkante
hals_kt=mapd('M9.75 0.05 C11.40 0.00 12.90 0.08 14.55 0.02',rot)
griff_kt=mapd('M14.90 -2.45 C17.80 -2.75 18.90 -2.70 19.60 -2.58 C20.40 -2.90 22.60 -3.05 24.60 -2.95 C26.60 -2.90 27.90 -1.90 28.00 -0.20 '
 'C28.10 1.60 26.90 2.95 24.90 3.10 C23.10 3.22 22.15 3.32 21.30 3.02 C20.30 3.30 17.90 2.95 15.10 2.55 C14.60 2.45 14.45 1.75 14.55 0.02 C14.62 -1.30 14.55 -2.10 14.90 -2.45 Z',rot)
# Glanz: dunkle Sichel oben links in der hellen Öffnung, von Hand
sichel=mapd('M-6.40 -1.20 C-6.95 -3.70 -5.15 -6.10 -2.55 -6.70 C-1.75 -6.88 -0.85 -6.82 -0.40 -6.72 '
 'C-1.15 -6.40 -2.95 -5.45 -3.85 -4.55 C-4.80 -3.55 -5.30 -2.45 -5.55 -1.05 C-5.75 -0.55 -6.20 -0.60 -6.40 -1.20 Z',lambda x,y:(C[0]+x,C[1]+y))
allp=[]
for d in (ring_o,griff): n=pts(d); allp+=list(zip(n[0::2],n[1::2]))
xs=[p[0] for p in allp]; ys=[p[1] for p in allp]
# Tinte auf 34 von 35: Kurven-Kontrollpunkte überschätzen die Tinte leicht, Feinabgleich per Messung (Faktor k)
k=P.get('k',1.015); x0,y0=min(xs),min(ys); s=34/(max(ys)-y0)*k
fit=lambda d: mapd(d,lambda x,y:(0.5+(x-x0)*s,0.5+(y-y0)*s))
W=math.ceil(1+(max(xs)-x0)*s)
kiez=f'<svg width="{W}" height="35" viewBox="0 0 {W} 35" fill="none" xmlns="http://www.w3.org/2000/svg"><path fill-rule="evenodd" clip-rule="evenodd" fill="${{c}}" d="{fit(ring_o)}{fit(ring_i)}{fit(sichel)}"/><path fill="${{c}}" d="{fit(griff)}"/></svg>'
ktx=f'<path d="{fit(ring_kt)}"/><path d="{fit(hals_kt)}"/><path d="{fit(griff_kt)}"/>'
json.dump({'w':W,'kiez':kiez,'kt':ktx,'scale':s},open(OUTFILE,'w'))
print(W,s, (SO*23.4-SI*17.3)/2*s, (SO*22.3-SI*16.4)/2*s)
