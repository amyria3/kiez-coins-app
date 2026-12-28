# Kalender einfarbig (Android-Monochrom), gezeichnet nach Marias Farbfassung (design/app-icon/kalender-ohne-herzen.png),
# 1024er-Rahmen. Jeder Punkt von Hand gesetzt, ihrer Kontur nach (Außenkante): linke Lasche gerade, rechte schräg und höher,
# Oberkante steigt nach rechts, rechte Seite läuft nach unten leicht nach innen. Fläche = Kalender, Aussparungen = ihre
# sieben Punkte, jeder anders. g = 48 dp (Punkte bis zur Außenkante ihres Rings), k = 24 dp (Punkte etwas kleiner,
# damit die Stege zwischen ihnen nicht zulaufen).
import math
from kater import path, E
koerper=[(94,340),(97,310),(112,295),(130,291),(200,284),(300,278,E),(300,138,E),(372,138,E),(366,274,E),(374,270),(520,267),(690,269,E),(678,128,E),(746,117,E),(766,266,E),
 (860,269),(930,273),(955,286),(962,316),(960,420),(955,600),(950,760),(946,848),(936,870),(912,876),(800,879),(620,883),(480,884),(320,881),(180,878),(124,876),(102,866),(95,846),(96,700),(95,520)]
punkte=[
 [(222,405),(250,380),(290,377),(328,394),(337,432),(326,462),(298,484),(260,491),(238,470),(225,440)],
 [(367,410),(379,371),(410,351),(442,361),(476,385),(487,410),(476,442),(450,463),(418,466),(384,450)],
 [(556,400),(574,369),(608,351),(646,357),(668,384),(677,410),(660,439),(628,465),(598,462),(571,440)],
 [(745,398),(764,368),(800,351),(840,360),(860,391),(867,408),(849,441),(812,466),(787,460),(757,432)],
 [(219,585),(236,559),(280,547),(316,554),(336,584),(339,606),(320,639),(282,661),(253,656),(233,628)],
 [(381,590),(394,557),(422,539),(453,547),(490,574),(501,595),(485,631),(452,653),(419,648),(391,628)],
 [(537,594),(552,554),(580,527),(612,525),(641,541),(653,575),(647,611),(628,633),(598,639),(555,621)]]
def kleiner(p, um):
    cx=sum(x for x,y in p)/len(p); cy=sum(y for x,y in p)/len(p)
    return [(cx+(x-cx)*(1-um/math.hypot(x-cx,y-cy)), cy+(y-cy)*(1-um/math.hypot(x-cx,y-cy))) for x,y in p]
def svg(f, vb=(0,0,1024,1024), bg='#000', fg='#fff'):
    x,y,w,h=vb; um=0 if f=="g" else 10
    m=''.join('<path d="%s"/>'%path(kleiner(p,um) if um else p) for p in punkte)
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="%d %d %d %d" width="%d" height="%d">'%(x,y,w,h,w,h)+
      '<rect x="%d" y="%d" width="%d" height="%d" fill="%s"/>'%(x,y,w,h,bg)+
      '<mask id="m" maskUnits="userSpaceOnUse" x="%d" y="%d" width="%d" height="%d"><path d="%s" fill="#fff"/><g fill="#000">%s</g></mask>'%(x,y,w,h,path(koerper),m)+
      '<rect x="%d" y="%d" width="%d" height="%d" fill="%s" mask="url(#m)"/></svg>'%(x,y,w,h,fg))
if __name__=='__main__':
    open('kalender-g.svg','w').write(svg('g')); open('kalender-k.svg','w').write(svg('k'))
