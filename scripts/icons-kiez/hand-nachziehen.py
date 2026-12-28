# Hand für neue Icons nachziehen (Maria, 2026-12-23: „Die neuen Icons sind übelst clean“): dieselbe langwellige
# Verformung (Neigung, Biegung, Kippen) für Kiez und Klartext eines Icons, dazu mittlere Wellen quer zur Linie,
# Tintenhöhe bleibt. Liest die Pfade aus svgs.ts/klartextSvgs.ts und schreibt sie als Polylinien zurück.
# Aufruf: python3 scripts/icons-kiez/hand-nachziehen.py <repo> [--write] [--params seed,neigung,biegung,kippen,ausrutscher] [icon …]
# Ohne --write wird nur gerechnet und gezählt. Ohne --params gelten die Werte aus PARAMS (Glocke, Anhang, Abschicken vom
# 2026-12-23, Maria: „ja deutlich besser“); für ein neues Icon --params setzen, Startwert etwa 7,0.8,0.4,0.5,0.4.
# Regeln: design/Icons_zeichnen.md, Abschnitt „Die Grundform ist schief, bevor die Linie unruhig wird“. Pakete: numpy.
import re, sys, numpy as np
REPO=sys.argv[1]; WRITE='--write' in sys.argv; ONLY=[a for a in sys.argv[2:] if not a.startswith('--') and not a.replace(',','').replace('.','').replace('-','').isdigit()]
# seed, Neigung (Einheiten oben↔unten), Biegung, Kippen, Ausrutscher quer zur Linie (Höhe)
PARAMS={'bell':(7,0.9,0.4,0.5,0.4),'attach':(11,0.5,0.45,0.4,0.35),'submit':(5,0.7,0.4,0.4,0.35)}
if '--params' in sys.argv:
    v=sys.argv[sys.argv.index('--params')+1].split(','); given=(int(v[0]),)+tuple(map(float,v[1:5]))
    for icon in ONLY: PARAMS[icon]=given
def parse(d):
    toks=re.findall(r'[MLCQZmlcqz]|-?\d*\.?\d+(?:e-?\d+)?',d); i=0; subs=[]; cur=None; start=None; seg=[]
    def num():
        nonlocal i; v=float(toks[i]); i+=1; return v
    while i<len(toks):
        c=toks[i]; i+=1
        if c=='M':
            if seg: subs.append((seg,False)); 
            cur=np.array([num(),num()]); start=cur; seg=[cur]
        elif c=='L': cur=np.array([num(),num()]); seg.append(cur)
        elif c=='C':
            a=np.array([num(),num()]); b=np.array([num(),num()]); p=np.array([num(),num()])
            for t in np.linspace(0,1,9)[1:]:
                u=1-t; seg.append(u**3*cur+3*u*u*t*a+3*u*t*t*b+t**3*p)
            cur=p
        elif c=='Q':
            a=np.array([num(),num()]); p=np.array([num(),num()])
            for t in np.linspace(0,1,7)[1:]:
                u=1-t; seg.append(u*u*cur+2*u*t*a+t*t*p)
            cur=p
        elif c=='Z':
            subs.append((seg,True)); seg=[]; cur=start
        else: raise SystemExit('Befehl '+c)
    if seg: subs.append((seg,False))
    return [(np.array(s),cl) for s,cl in subs if len(s)>1]
def resample(P,closed,step=0.4):
    if closed: P=np.vstack([P,P[:1]])
    d=np.r_[0,np.cumsum(np.hypot(*np.diff(P,axis=0).T))]
    if d[-1]<step: return P,d[-1]
    n=max(4,int(round(d[-1]/step))); t=np.linspace(0,d[-1],n,endpoint=not closed)
    return np.c_[np.interp(t,d,P[:,0]),np.interp(t,d,P[:,1])],d[-1]
def wobble(P,closed,L,amp,rng):
    # „Manchmal gerade geschafft, manchmal nicht“ (Maria, 2026-12-01): wenige örtliche Ausrutscher statt Dauerwelle
    if L<6 or amp<=0: return P
    d=np.r_[0,np.cumsum(np.hypot(*np.diff(P,axis=0).T))]; off=np.zeros(len(P))
    for _ in range(int(round(L/22))+1):
        s0=rng.uniform(0,L); sig=rng.uniform(1.5,2.8); h=rng.uniform(0.55,1.0)*amp*rng.choice([-1,1])
        dd=np.abs(d-s0)
        if closed: dd=np.minimum(dd,L-dd)
        off+=h*np.exp(-0.5*(dd/sig)**2)
    if not closed: off*=np.minimum(1,np.minimum(d,d[-1]-d)/1.5)   # Enden bleiben
    T=np.gradient(P,axis=0); N=np.c_[-T[:,1],T[:,0]]; N/=np.linalg.norm(N,axis=1)[:,None]+1e-9
    return P+N*off[:,None]
def field(params,bbox):
    seed,lean,bend,tilt,_=params; rng=np.random.default_rng(seed)
    x0,y0,x1,y1=bbox; W,H=x1-x0,y1-y0; xc,yc=(x0+x1)/2,(y0+y1)/2
    sgn=rng.choice([-1,1]); l1=rng.uniform(0.6,1.1)*H; l2=rng.uniform(0.6,1.1)*W; p1,p2=rng.uniform(0,2*np.pi,2); sgn2=rng.choice([-1,1])
    def F(P):
        x,y=P[:,0],P[:,1]
        nx=x+sgn*lean*(yc-y)/H + bend*np.sin(2*np.pi*(y-y0)/l1+p1)
        ny=y+sgn2*tilt*(x-xc)/W + 0.5*bend*np.sin(2*np.pi*(x-x0)/l2+p2)
        return np.c_[nx,ny]
    return F,rng
def fmt(P,closed):
    s='M'+'L'.join('%.2f %.2f'%tuple(p) for p in P)
    return s+('Z' if closed else '')
def transform(ds,params):
    subs=[(parse(d)) for d in ds]
    allp=np.vstack([P for sub in subs for P,_ in sub]); bbox=(allp[:,0].min(),allp[:,1].min(),allp[:,0].max(),allp[:,1].max())
    F,rng=field(params,bbox); out=[]; pts=[]
    for sub in subs:
        new=[]
        for P,cl in sub:
            Q,L=resample(P,cl); Q=F(Q); Q=wobble(Q,cl,L,params[4],rng); new.append((Q,cl)); pts.append(Q)
        out.append(new)
    allq=np.vstack(pts); nb=(allq[:,0].min(),allq[:,1].min(),allq[:,0].max(),allq[:,1].max())
    s=(bbox[3]-bbox[1])/(nb[3]-nb[1]); cx=(bbox[0]+bbox[2])/2; ncx=(nb[0]+nb[2])/2
    fix=lambda Q: np.c_[(Q[:,0]-ncx)*s+cx,(Q[:,1]-nb[1])*s+bbox[1]]
    return [''.join(fmt(fix(Q),cl) for Q,cl in new) for new in out]
def run(icon):
    if icon not in PARAMS: sys.exit('Für %s fehlen die Parameter: --params seed,neigung,biegung,kippen,ausrutscher'%icon)
    params=PARAMS[icon]
    ks=open(REPO+'/packages/ui/components/icons/svgs.ts').read(); kt=open(REPO+'/packages/ui/components/icons/klartextSvgs.ts').read()
    m=re.search(r"\n  '?%s'?: \{.*?\n  \},"%re.escape(icon),ks,re.S); blk=m.group(0)
    ds=re.findall(r' d="([^"]+)"',blk); nd=transform(ds,params); nblk=blk
    for o,n in zip(ds,nd): nblk=nblk.replace(' d="%s"'%o,' d="%s"'%n,1)
    ks=ks[:m.start()]+nblk+ks[m.end():]
    mm=re.search(r"(?:'?%s'?\s*(?::|=)\s*make|klartextSvgs\.%s = make)\('([^']+)', '([^']*)'\)"%(re.escape(icon),re.escape(icon)),kt); body=mm.group(2)
    ds2=re.findall(r' d="([^"]+)"',body); nd2=transform(ds2,params); nbody=body
    for o,n in zip(ds2,nd2): nbody=nbody.replace(' d="%s"'%o,' d="%s"'%n,1)
    kt=kt[:mm.start(2)]+nbody+kt[mm.end(2):]
    if WRITE:
        open(REPO+'/packages/ui/components/icons/svgs.ts','w').write(ks); open(REPO+'/packages/ui/components/icons/klartextSvgs.ts','w').write(kt)
    print(icon,'Kiez',len(ds),'Pfade',sum(map(len,nd)),'Zeichen; Klartext',len(ds2),'Pfade',sum(map(len,nd2)),'Zeichen','geschrieben' if WRITE else '')
for icon in (ONLY or PARAMS): run(icon)
