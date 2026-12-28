# Prüfung vor dem Zeigen (Maria, 2026-12-23: Maßstab vor dem Werkzeug): Tintenhöhe, Federbreite, Spiegelasymmetrie und
# Kantenunruhe von Icons messen, gegen Marias Icons (Doku: design/Icons_zeichnen.md, „So entsteht ein neues Icon“).
# Liest die Icon-Quellen aus dem App-Repo, rastert mit Playwright (20×), misst mit scikit-image.
# Aufruf: python3 scripts/icons-kiez/icon-mass.py <app-repo> [--klartext] [icon …]
#   ohne Icons: Marias Vergleichssatz und die gelobten Outline-Icons. --klartext misst die Linie aus klartextSvgs.ts
#   (1,5 pt wie in Icon.tsx); dort zählen nur Asymmetrie und Höhe, Feder und Unruhe sind für eine Linie ohne Aussage.
# Pakete: numpy, pillow, scikit-image, scipy (pip install numpy pillow scikit-image scipy), Node mit Playwright.
# Maßstab Kiez (Marias Icons): Unruhe 0,08–0,15 Einheiten, Asymmetrie 14–45 % (Kamera 30, Haus 41, Herz 34).
import sys, re, json, os, subprocess, tempfile
try:
    import numpy as np
    from PIL import Image
    from skimage import measure
    from skimage.morphology import skeletonize
    from scipy import ndimage as ndi
except ImportError as e:
    sys.exit(f'Fehlendes Paket ({e.name}). Installieren: pip install numpy pillow scikit-image scipy')
args=sys.argv[1:]; KT='--klartext' in args; args=[a for a in args if a!='--klartext']
REPO=args[0]; ICONS=args[1:] or ['camera','behausung','heart','gift','comment','hallo','bell','submit','attach','search']
D=os.path.join(REPO,'packages/ui/components/icons'); S=20
src=open(os.path.join(D,'svgs.ts')).read(); kt=open(os.path.join(D,'klartextSvgs.ts')).read()

def kiez(n):
    m=re.search(r"'?%s'?: \{\s*width: ([\d.]+),\s*height: ([\d.]+),\s*svg: \(c\) =>\s*`([^`]+)`"%re.escape(n),src)
    if not m: sys.exit(f'{n}: nicht in svgs.ts gefunden')
    return {'w':float(m.group(1)),'h':float(m.group(2)),'svg':m.group(3).replace('${c}','#000')}

def klartext(n):
    e=re.escape(n)
    m=(re.search(r"(?:^|\n)\s*'?%s'?: make\('([^']+)', '([^']+)'\)"%e,kt) or re.search(r"klartextSvgs\.%s = make\('([^']+)', '([^']+)'\)"%e,kt)
       or re.search(r"klartextSvgs\['%s'\] = make\('([^']+)', '([^']+)'\)"%e,kt))
    if not m: sys.exit(f'{n}: nicht in klartextSvgs.ts gefunden')
    x,y,w,h=map(float,m.group(1).split()); sw=1.5*h/36  # Icon.tsx: 1,5 pt bei Höhe size×1,5 ≈ 36 pt
    svg=(f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="{x} {y} {w} {h}" fill="none" stroke="#000" '
         f'stroke-width="{sw:.3f}" stroke-linecap="round" stroke-linejoin="round">{m.group(2)}</svg>')
    return {'w':w,'h':h,'svg':svg}

tmp=tempfile.mkdtemp(); svgs={n:(klartext(n) if KT else kiez(n)) for n in ICONS}
json.dump(svgs,open(os.path.join(tmp,'svgs.json'),'w'))
mjs=os.path.join(tmp,'r.mjs'); open(mjs,'w').write('''
import fs from 'fs'; const pw = await import('playwright').catch(() => import('/opt/node-tools/node_modules/playwright/index.js')); const { chromium } = pw.default ?? pw;
const K = JSON.parse(fs.readFileSync(process.argv[2],'utf8')); const S = %d; const out = process.argv[3];
const b = await chromium.launch(); const p = await b.newPage({ deviceScaleFactor: 1 });
for (const [n,k] of Object.entries(K)) { const W = Math.ceil(k.w*S), H = Math.ceil(k.h*S); await p.setViewportSize({ width: W, height: H });
  await p.setContent(`<body style="margin:0;background:#fff">${k.svg.replace(/width="[\\d.]+" height="[\\d.]+"/, `width="${k.w*S}" height="${k.h*S}"`)}</body>`);
  await p.screenshot({ path: `${out}/${n}.png`, clip: { x: 0, y: 0, width: W, height: H } }); }
await b.close();'''%S)
subprocess.run(['node',mjs,os.path.join(tmp,'svgs.json'),tmp],check=True)

def metrics(n):
    ink=np.pad(np.array(Image.open(os.path.join(tmp,n+'.png')).convert('L'))<128,2)
    num=0; tot=0
    for c in measure.find_contours(ink.astype(float),0.5):
        P=c/S; L=np.hypot(*np.diff(P,axis=0).T).sum()
        if L<6: continue
        d=np.r_[0,np.cumsum(np.hypot(*np.diff(P,axis=0).T))]; t=np.arange(0,d[-1],0.1)
        Q=np.c_[np.interp(t,d,P[:,0]),np.interp(t,d,P[:,1])]
        sm=lambda s: np.c_[ndi.gaussian_filter1d(Q[:,0],s/0.1,mode='wrap'),ndi.gaussian_filter1d(Q[:,1],s/0.1,mode='wrap')]
        num+=(np.linalg.norm(sm(0.3)-sm(1.0),axis=1)**2).sum(); tot+=len(Q)
    fein=np.sqrt(num/tot)
    ys,xs=np.where(ink); sub=ink[ys.min():ys.max()+1,xs.min():xs.max()+1]
    if KT: sub=ndi.binary_fill_holes(sub)  # Linie: Asymmetrie der umschlossenen Form, nicht des dünnen Strichs
    asym=1-(sub&sub[:,::-1]).sum()/(sub|sub[:,::-1]).sum()
    hoehe=(ys.max()-ys.min()+1)/S
    sk=skeletonize(sub); feder=np.percentile(2*ndi.distance_transform_edt(sub)[sk]/S,25)
    return hoehe,feder,fein,asym
print('Klartext (Linie)' if KT else 'Kiez (Fläche)')
print('%-16s %6s %6s %13s %18s'%('Icon','Höhe','Feder','Kantenunruhe','Spiegelasymmetrie'))
for n in ICONS:
    h,fd,f,a=metrics(n)
    print('%-16s %6.1f %6s %13s %17.0f %%'%(n,h,'–' if KT else '%.2f'%fd,'–' if KT else '%.3f'%f,a*100))
if KT: print('Maßstab Klartext: Asymmetrie der umschlossenen Form wie bei den gelobten Outline-Icons (Liste in Icons_zeichnen.md, Abschnitt „Messen“). Höhe in Einheiten der viewBox, ohne Strich.')
else: print('Maßstab: Höhe 34 von 35, Feder 2,8 (Marias Icons 2,3–3,0), Unruhe 0,08–0,15, Asymmetrie 14–45 %. Die Feder ist das dünnste Viertel der Skelettbreite; bei Icons mit großem Körper (Kamera 4,1) und bei Sichelspitzen sagt sie nichts, dann das Band selbst nachmessen. Schräge Motive (Klammer, Lupe) sind von Natur aus asymmetrisch, dort zählt nur das Blatt.')
