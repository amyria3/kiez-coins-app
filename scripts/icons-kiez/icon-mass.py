# Prüfung vor dem Zeigen (Maria, 2026-12-23: Maßstab vor dem Werkzeug): Kantenunruhe und Spiegelasymmetrie von
# Kiez-Icons messen, gegen Marias Icons (Doku: design/Icons_zeichnen.md, „So entsteht ein neues Icon“). Liest svgs.ts aus dem
# App-Repo, rastert mit Playwright (20×), misst mit skimage: Tintenhöhe, Federbreite (dünnstes Viertel), Spiegelasymmetrie,
# Kantenunruhe. Aufruf: python3 scripts/icons-kiez/icon-mass.py <repo> [icon …]   Pakete: numpy, pillow, scikit-image, scipy.
# Aufruf: python3 2026-12-23_icon-mass.py <app-repo> <icon …>   (ohne Icons: Marias Vergleichssatz + die drei neuen)
# Maßstab (Marias Icons): Kantenunruhe 0,08–0,15 Einheiten, Spiegelasymmetrie 14–45 % (Kamera 30, Haus 41, Herz 34).
import sys, re, json, os, subprocess, tempfile, numpy as np
from PIL import Image
from skimage import measure
from scipy import ndimage as ndi
from skimage.morphology import skeletonize
REPO=sys.argv[1]; ICONS=sys.argv[2:] or ['camera','behausung','heart','gift','comment','hallo','bell','submit','attach']
S=20; src=open(os.path.join(REPO,'packages/ui/components/icons/svgs.ts')).read()
tmp=tempfile.mkdtemp(); svgs={}
for n in ICONS:
    m=re.search(r"'?%s'?: \{\s*width: (\d+),\s*height: (\d+),\s*svg: \(c\) =>\s*`([^`]+)`"%re.escape(n),src)
    svgs[n]={'w':int(m.group(1)),'h':int(m.group(2)),'svg':m.group(3).replace('${c}','#000')}
json.dump(svgs,open(os.path.join(tmp,'svgs.json'),'w'))
mjs=os.path.join(tmp,'r.mjs'); open(mjs,'w').write('''
import fs from 'fs'; const pw = await import('playwright').catch(() => import('/opt/node-tools/node_modules/playwright/index.js')); const { chromium } = pw.default ?? pw;
const K = JSON.parse(fs.readFileSync(process.argv[2],'utf8')); const S = %d; const out = process.argv[3];
const b = await chromium.launch(); const p = await b.newPage({ deviceScaleFactor: 1 });
for (const [n,k] of Object.entries(K)) { await p.setViewportSize({ width: Math.round(k.w*S), height: Math.round(k.h*S) });
  await p.setContent(`<body style="margin:0;background:#fff">${k.svg.replace(/width="[\\d.]+" height="[\\d.]+"/, `width="${k.w*S}" height="${k.h*S}"`)}</body>`);
  await p.screenshot({ path: `${out}/${n}.png` }); }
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
    ys,xs=np.where(ink); sub=ink[:,xs.min():xs.max()+1]; asym=1-(sub&sub[:,::-1]).sum()/(sub|sub[:,::-1]).sum()
    hoehe=(ys.max()-ys.min()+1)/S
    sk=skeletonize(sub); feder=np.percentile(2*ndi.distance_transform_edt(sub)[sk]/S,25)
    return hoehe,feder,fein,asym
print('%-16s %6s %6s %13s %18s'%('Icon','Höhe','Feder','Kantenunruhe','Spiegelasymmetrie'))
for n in ICONS:
    h,fd,f,a=metrics(n); print('%-16s %6.1f %6.2f %13.3f %17.0f %%'%(n,h,fd,f,a*100))
print('Maßstab: Höhe 34 von 35 (Kamera 29 pt in der Zeile, eigener Faktor), Feder 2,8 (Marias Icons 2,3–3,0), Unruhe 0,08–0,15, Asymmetrie 14–45 %. Kantenunruhe = Abstand der Kontur zur geglätteten Kontur (0,3 gegen 1,0 Einheiten), Asymmetrie = Flächenanteil ohne Deckung mit dem Spiegelbild. Schräge Motive (Klammer, Link) sind von Natur aus asymmetrisch, dort zählt nur die Unruhe und das Blatt.')
