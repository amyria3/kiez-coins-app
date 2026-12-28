# Beispiel: Lupe für den Kiez-Look, gezeichnet nach design/Icons_zeichnen.md (zweiter Doku-Test, 2026-12-23).
# Glas = Ring aus Marias Kamera (svgs.ts), Hals, Griff und Glanz Punkt für Punkt von Hand gesetzt, hand() zuletzt nur
# am Griff, Klartext aus derselben Form (Ring als Mittellinie, Hals als Strich am Ring, Griff als Außenkante).
# Vorbild dafür, wie ein neues Icon entsteht: zeichnen, nicht erzeugen. Nicht in der App eingebaut.
# Aufruf: python3 scripts/icons-kiez/beispiel-lupe.py <repo> <aus.json> [params.json]   (ro, fed, ang, seed, amp)
# Das JSON hält W (Breite der Zeichenfläche), kiez (Pfade für svgs.ts) und kt (Pfade für klartextSvgs.ts).
import re, math, json, sys
REPO=sys.argv[1]; OUTFILE=sys.argv[2]
src=open(REPO+'/packages/ui/components/icons/svgs.ts').read()
cam=re.search(r"camera: \{\s*width: (\d+),\s*height: (\d+),\s*svg: \(c\) =>\s*`([^`]+)`",src).group(3)
subs=[s for s in re.split(r'(?=M)',re.search(r' d="([^"]+)"',cam).group(1)) if s]
OUT,INN=subs[2],subs[3]
def parse(d):
    toks=re.findall(r'[MCLZ]|-?\d*\.?\d+',d); i=0; segs=[]; cur=None; st=None
    def num():
        nonlocal i; v=float(toks[i]); i+=1; return v
    while i<len(toks):
        c=toks[i]; i+=1
        if c=='M': cur=(num(),num()); st=cur
        elif c=='L': p=(num(),num()); segs.append([cur,cur,p,p]); cur=p
        elif c=='C': a=(num(),num()); b=(num(),num()); p=(num(),num()); segs.append([cur,a,b,p]); cur=p
        elif c=='Z':
            if cur!=st: segs.append([cur,cur,st,st])
            cur=st
    return segs
def bez(s,t):
    u=1-t; return tuple(u**3*s[0][k]+3*u*u*t*s[1][k]+3*u*t*t*s[2][k]+t**3*s[3][k] for k in (0,1))
def sample(segs,n=12): return [bez(s,k/n) for s in segs for k in range(n)]
def ctr(pts): return (sum(p[0] for p in pts)/len(pts), sum(p[1] for p in pts)/len(pts))
f=lambda v: ('%.2f'%v)
def fmt(segs):
    d='M%s %s'%(f(segs[0][0][0]),f(segs[0][0][1]))
    for s in segs:
        if s[0]==s[1] and s[2]==s[3]: d+='L%s %s'%(f(s[3][0]),f(s[3][1]))
        else: d+='C'+' '.join('%s %s'%(f(p[0]),f(p[1])) for p in s[1:])
    return d+'Z'
def tf(segs,fn): return [[fn(p) for p in s] for s in segs]
so,si=parse(OUT),parse(INN)
c0=ctr(sample(so))
ro=sum(math.dist(p,c0) for p in sample(so))/len(sample(so)); ri=sum(math.dist(p,c0) for p in sample(si))/len(sample(si))
P=json.load(open(sys.argv[3])) if len(sys.argv)>3 else {}
RO=P.get('ro',12.0); FED=P.get('fed',2.8); ANG=math.radians(P.get('ang',47))
ko=RO/ro; ki=(RO-FED)/ri
ring_o=tf(so,lambda p:((p[0]-c0[0])*ko,(p[1]-c0[1])*ko)); ring_i=tf(si,lambda p:((p[0]-c0[0])*ki,(p[1]-c0[1])*ki))
# Hals und Griff im eigenen Rahmen (x entlang des Griffs), Punkte von Hand gesetzt
L=lambda a,b:[a,a,b,b]
hals=[L((10.4,-1.55),(15.05,-1.38)),[(15.05,-1.38),(15.33,-1.33),(15.46,-1.08),(15.47,-0.7)],L((15.47,-0.7),(15.52,0.85)),
      [(15.52,0.85),(15.52,1.22),(15.31,1.44),(14.98,1.45)],L((14.98,1.45),(10.4,1.62)),L((10.4,1.62),(10.4,-1.55))]
griff=[[(17.4,-2.35),(20.5,-2.52),(23.6,-2.88),(26.4,-2.76)],[(26.4,-2.76),(27.95,-2.7),(28.5,-1.4),(28.45,-0.1)],
       [(28.45,-0.1),(28.4,1.45),(27.6,2.78),(26.1,2.82)],[(26.1,2.82),(24.4,2.86),(23.2,2.5),(22.2,2.46)],
       [(22.2,2.46),(21.4,2.45),(20.6,2.72),(19.4,2.62)],L((19.4,2.62),(17.5,2.47)),[(17.5,2.47),(17.07,2.42),(16.9,2.12),(16.9,1.72)],
       L((16.9,1.72),(16.92,-1.68)),[(16.92,-1.68),(16.93,-2.1),(17.08,-2.33),(17.4,-2.35)]]
# Glanz als Sichel oben links auf dem Glas (Licht von oben links), Punkte als (Winkel, Abstand) von Hand gesetzt
GL=[(197,7.3),(213,7.8),(234,7.95),(254,7.6),(267,6.9),(256,6.75),(236,6.2),(215,6.2),(201,6.55)]
gp=[(r*math.cos(math.radians(a)),r*math.sin(math.radians(a))) for a,r in GL]
def cr(pts):
    n=len(pts); segs=[]
    for k in range(n):
        p0,p1,p2,p3=pts[k-1],pts[k],pts[(k+1)%n],pts[(k+2)%n]
        segs.append([p1,(p1[0]+(p2[0]-p0[0])/6,p1[1]+(p2[1]-p0[1])/6),(p2[0]-(p3[0]-p1[0])/6,p2[1]-(p3[1]-p1[1])/6),p2])
    return segs
glanz=cr(gp)
rot=lambda p:(p[0]*math.cos(ANG)-p[1]*math.sin(ANG), p[0]*math.sin(ANG)+p[1]*math.cos(ANG))
griff_lokal=griff; hals=tf(hals,rot); griff=tf(griff,rot)
# hand(): wie im Getraenke-Generator (2026-12-01), Kantenunruhe zuletzt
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
griff_d,griff_pts=hand(griff,P.get('seed',5),P.get('amp',0.3))
# Bounding box -> Raster: Tinte 0,5 .. 34,5 hoch, links 0,5
allp=sample(ring_o)+sample(hals)+griff_pts
minx=min(p[0] for p in allp); miny=min(p[1] for p in allp); maxx=max(p[0] for p in allp); maxy=max(p[1] for p in allp)
s=34/(maxy-miny); dx=0.5-minx*s; dy=0.5-miny*s
W=math.ceil((maxx-minx)*s+1)
T=lambda p:(p[0]*s+dx,p[1]*s+dy)
def tpath(d): return re.sub(r'(-?\d+\.\d+) (-?\d+\.\d+)',lambda m:'%s %s'%tuple(map(f,T((float(m.group(1)),float(m.group(2)))))),d)
kiez='<path fill-rule="evenodd" clip-rule="evenodd" d="%s%s" fill="${c}"/><path d="%s" fill="${c}"/><path d="%s" fill="${c}"/>'%(fmt(tf(ring_o,T)),fmt(tf(ring_i,T))+fmt(tf(glanz,T)),fmt(tf(hals,T)),tpath(griff_d))
# Klartext: Mittellinie des Rings, Strich fuer den Hals, Aussenkante des Griffs
po,pi=sample(ring_o,16),sample(ring_i,16)
def rad(pts,a):
    best=min(pts,key=lambda p:abs(math.remainder(math.atan2(p[1],p[0])-a,2*math.pi))); return math.hypot(*best)
mid=[]
for k in range(64):
    a=-math.pi+2*math.pi*k/64; r=(rad(po,a)+rad(pi,a))/2; mid.append(T((r*math.cos(a),r*math.sin(a))))
kt_ring='M'+'L'.join('%s %s'%(f(x),f(y)) for x,y in mid)+'Z'
rm=RO-FED/2
a=T(rot((rm-0.4,0))); b=T(rot((15.2,0)))
kt_hals='M%s %sL%s %s'%(f(a[0]),f(a[1]),f(b[0]),f(b[1]))
kt_griff=tpath(griff_d)
kt='<path d="%s"/><path d="%s"/><path d="%s"/>'%(kt_ring,kt_hals,kt_griff)
json.dump({'W':W,'kiez':kiez,'kt':kt},open(OUTFILE,'w'))
print('W',W,'scale',round(s,3))
