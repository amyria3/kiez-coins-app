# hand(): Handanmutung für einen Umriss (Maria, 2026-12-01: „viele kleine ‚Fehler‘ in unregelmäßigen Abständen … manchmal eine
# gerade Linie, andere Male eben nicht“). Zerlegt den Pfad in Stücke der Länge step; an jedem Stück springt der seitliche
# Versatz mit Wahrscheinlichkeit rate um bis zu ±amp (begrenzt auf 1,4·amp), sonst klingt er um 4 % je Stück ab.
# Regeln: design/Icons_zeichnen.md. Eingabe: Liste von Bezier-Segmenten [(p0,p1,p2,p3), …], Ausgabe: Pfad als Polylinie
# und die Punkte. Beispiel: scripts/icons-kiez/beispiel-lupe.py. JavaScript-Fassung: kiez_hand.mjs.
import math
f=lambda v: ('%.2f'%v)
def bez(s,t):
    u=1-t; return tuple(u**3*s[0][k]+3*u*u*t*s[1][k]+3*u*t*t*s[2][k]+t**3*s[3][k] for k in (0,1))
def rng(seed):
    t=[seed&0xffffffff]
    def r():
        t[0]=(t[0]*1664525+1013904223)&0xffffffff; return t[0]/4294967296
    return r
def hand(segs,seed,amp=0.5,step=1.4,rate=0.12):
    r=rng(seed); pts=[]
    for s in segs:
        Lg=sum(math.dist(bez(s,k/8),bez(s,(k+1)/8)) for k in range(8)); N=max(1,round(Lg/step))
        pts+= [bez(s,k/N) for k in range(N)]
    off=0; res=[]
    for k in range(len(pts)):
        if r()<rate: off=max(-amp*1.4,min(amp*1.4,off+(r()-0.5)*2*amp))
        else: off*=0.96
        a=pts[k-1]; b=pts[(k+1)%len(pts)]; tx,ty=b[0]-a[0],b[1]-a[1]; l=math.hypot(tx,ty) or 1
        res.append((pts[k][0]-ty/l*off, pts[k][1]+tx/l*off))
    return 'M'+'L'.join('%s %s'%(f(x),f(y)) for x,y in res)+'Z', res
