# Kater einfarbig (Android-Monochrom), gezeichnet nach Marias Farbfassung
# (design/app-icon/kiezcoins-erweitert-ohne-herzen.png). Koordinaten im 1024er-Rahmen ihres Figma-Icons.
# Jeder Punkt von Hand gesetzt, ihrer Kontur nach; Ecken ('*') und Schiefe behalten, nichts geglättet.
# Fläche = Kater. Aussparungen (Linie wird Fläche): Lidbogen und Pupille über dem Glas, denn er schaut über die
# heruntergerutschte Brille; beide Gläser mit Steg; Nase und Mund. Bügel weg (krümeln klein).
# Bänder (Lid, Steg, Nase, Mund) laufen als Mittellinie, die ich setze; ihre Breite hängt an der Zielgröße:
# g = Startbildschirm 48 dp (Motiv ~25 dp), k = Mitteilung 24 dp (eng auf den Kopf).
import math, sys
E='*'
def path(pts, closed=True, t=1/6):
    P=[(p[0],p[1]) for p in pts]; C=[len(p)>2 for p in pts]; n=len(P); d='M%.1f %.1f'%P[0]
    for i in (range(n) if closed else range(n-1)):
        p0=P[i-1] if (closed or i>0) else P[i]; p1=P[i]; j=(i+1)%n; p2=P[j]; p3=P[(i+2)%n] if (closed or i+2<n) else p2
        a=(p1[0]+(p2[0]-p0[0])*t, p1[1]+(p2[1]-p0[1])*t) if not C[i] else (p1[0]+(p2[0]-p1[0])*.3, p1[1]+(p2[1]-p1[1])*.3)
        b=(p2[0]-(p3[0]-p1[0])*t, p2[1]-(p3[1]-p1[1])*t) if not C[j] else (p2[0]-(p2[0]-p1[0])*.3, p2[1]-(p2[1]-p1[1])*.3)
        d+=' C%.1f %.1f %.1f %.1f %.1f %.1f'%(a+b+p2)
    return d+(' Z' if closed else '')
def band(mid, w):
    """Mittellinie mit je Punkt eigener Breite (Faktor auf w) -> geschlossene Fläche. Enden rund."""
    L=[];R=[]
    for i,p in enumerate(mid):
        a=mid[max(i-1,0)]; b=mid[min(i+1,len(mid)-1)]; tx,ty=b[0]-a[0],b[1]-a[1]; l=math.hypot(tx,ty) or 1
        h=w*p[2]/2; L.append((p[0]-ty/l*h,p[1]+tx/l*h)); R.append((p[0]+ty/l*h,p[1]-tx/l*h))
    L[0]+= (E,); L[-1]+=(E,); R[0]+=(E,); R[-1]+=(E,)
    return L+R[::-1]
KOPF_UNTEN=None
koerper=[(118,74,E),(160,96),(205,126),(252,156),(272,176),(288,204),(304,222,E),(330,212),(400,200),(480,196),(560,200),(604,208),(630,220,E),
 (656,210),(700,160),(752,110),(808,80),(852,66),(864,78,E),(860,130),(850,205),(835,285),(820,360),(810,420),(808,465),(818,492),(828,535),(828,600),(829,636),(836,648,E),
 (818,668),(800,712),(788,775),(790,830,E),(812,846),(852,856),(884,880),(902,940),(908,1010),(916,1100),(930,1180),(950,1280),(962,1340),(962,1360,E),
 (-90,1360,E),(-75,1320),(-48,1220),(-18,1140),(10,1082),(28,1040),(38,960),(50,860),(64,792),(96,718),(122,672),(136,640),(140,604),(130,540),(128,470),(136,420),(152,388),(148,360),(140,320),(132,240),(124,160)]
# Lid: Mittellinie ihres Lidbogens, (x, y, Breitenfaktor); links außen kräftiger, rechts zum Glas hin dünner; beide Enden im Glas
lid_l=[(236,500,1.15),(236,440,1.2),(262,396,1.05),(304,368,1.0),(346,360,.95),(396,365,.95),(436,388,1.0),(458,428,1.05),(460,466,1.1),(452,500,1.1)]
lid_r=[(538,500,1.1),(534,450,1.15),(556,400,1.05),(596,372,1.0),(646,361,.95),(696,368,.95),(728,392,1.0),(742,425,1.0),(736,458,1.05),(722,492,1.05)]
# Pupille: ihr Schlitz, oben spitz, die untere Hälfte steckt hinterm Glas
def pup(x,y0,w): return [(x-1,y0,E),(x+w*0.35,y0+28),(x+w*0.5,y0+62),(x+w*0.5,y0+96,E),(x-w*0.5,y0+96,E),(x-w*0.52,y0+60),(x-w*0.32,y0+26)]
glas_l=[(208,520),(226,482),(268,462),(320,456),(382,461),(430,468),(458,490),(472,530),(466,572),(448,600),(410,614),(345,616),(282,604),(236,584),(212,556)]
glas_r=[(546,508),(560,470),(598,447),(650,440),(712,448),(768,474),(800,505),(808,548),(790,582),(740,600),(694,612),(646,600),(600,584),(566,566),(548,540)]
steg=[(462,530,1),(490,524,.95),(525,518,.9),(552,513,1)]
nase=[(514,512,1),(513,560,1),(512,620,.95),(510,690,1)]   # oben im Steg, unten im Mund
def mund(w):  # ihr Mund: links ein kleiner Haken nach oben, rechts läuft er flach aus; runde Enden
    h=w/2
    return [(424,668),(434,664),(446,676-h*.2),(484,686-h),(528,680-h),(566,668-h*.8),(576,672),(570,680+h*.6),(528,692+h),(486,702+h),(448,700+h*.9),(424,690+h*.3),(416,678)]
W=dict(g=dict(lid=32,pup=26,steg=32),k=dict(lid=46,pup=34,steg=46))
nase_l=[(514,520),(513,580),(511,640),(509,686)]
mund_l=[(430,674),(446,688),(484,692),(526,686),(566,674)]
# Mitteilung: nur Kopf und Schulteransatz, unten gerade abgeschnitten (eng geschnitten wird später)
i1=koerper.index((788,775)); i2=koerper.index((64,792))
# unten ihrer Schulter folgen (rechts über die Kerbe auf die Schulter, links die Flanke hinab), dann ein flacher Bogen als Brust
i3=koerper.index((902,940)); i4=koerper.index((50,860))
koerper_k=koerper[:i3+1]+[(904,968,E),(760,982),(560,990),(340,988),(140,980),(44,972,E)]+koerper[i4:]
def masken(f):
    w=W[f]
    cut=[band(lid_l,w['lid']),band(lid_r,w['lid']),pup(376,404,w['pup']),pup(646,392,w['pup']),glas_l,glas_r,band(steg,w['steg'])]
    # Nase und Mund als gezogene Linie in der Stärke der Lider, runde Enden (ihr Mund ist eine leichte Linie)
    linien=''.join('<path d="%s" fill="none" stroke="#000" stroke-width="%d" stroke-linecap="round" stroke-linejoin="round"/>'%(path(l,closed=False),w['lid']) for l in (nase_l,mund_l))
    return ''.join('<path d="%s"/>'%path(c) for c in cut)+linien
def svg(f, vb, bg='#000', fg='#fff'):
    x,y,ww,hh=vb
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="%d %d %d %d" width="%d" height="%d">'%(x,y,ww,hh,ww,hh)+
      '<rect x="%d" y="%d" width="%d" height="%d" fill="%s"/>'%(x,y,ww,hh,bg)+
      '<mask id="m" maskUnits="userSpaceOnUse" x="%d" y="%d" width="%d" height="%d"><path d="%s" fill="#fff"/><g fill="#000">%s</g></mask>'%(x,y,ww,hh,path(koerper if f=='g' else koerper_k),masken(f))+
      '<rect x="%d" y="%d" width="%d" height="%d" fill="%s" mask="url(#m)"/></svg>'%(x,y,ww,hh,fg))
if __name__=='__main__':
    open('kater-g.svg','w').write(svg('g',[-300,-300,1624,1624]))
    open('kater-k.svg','w').write(svg('k',[-300,-300,1624,1624]))
