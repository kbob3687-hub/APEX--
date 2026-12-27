"""Recreate chases and orbits near buildings. Compare with earlier builds too."""
from coast_run import Run
import math,random
def opts(p):
    p.add_argument('--sweep',type=int,default=0)
    p.add_argument('--time',action='store_true')
with Run('城市外部镜头',opts) as r:
    r.k.press('Enter')
    r.js('apex.density(0)')
    r.wait(580)
    rows=[]
    def pose(tag,s,x,yaw,view,h=15,orbit=.9,z=1.38,l=6.3,f=40,save=True):
        r.js("""a=>{apex.climate(a[4],0,0);apex.nav(4,a[0],a[3],a[1],1,a[5],a[6],a[7],a[8]);apex.heading(a[2])}""",
             [s,x,math.radians(yaw),view,h,orbit,z,l,f])
        r.wait(697 if save else 141)
        if save:r.shot(tag)
        stats=r.js('apex.lens?.()')
        if stats:
            rows.append(dict(tag=tag,s=s,x=x,yaw=yaw,view=view,**stats))
            if save:print(tag,stats)
        r.save('survey.json',rows)
    poses=[
        ('bay',428.41,-206,90,1),('service',425.66,-207,0,0),
        ('bench',431.22,-211,90,1),('door',430,-193,127,0),
        ('pillar',335,-205,66,1),('ceiling',331,-213,90,1),('side',326,-207,0,1),
        ('approach',331.2,-183,90,1),('gate',331,-198,-90,0),
        ('wall',478,-48,-90,1),('pump',472.3,-61,-90,1),('valet',496,-61,-90,0),
        ('prow',473,-61.2,180,4,17.7,1.18),
        ('orbit',426,-205,10,4,13,1.48),('deck',331,-205,90,4,15,2.35,3.2)]
    for p in poses:pose(*p)
    rng=random.Random(8143)
    for j in range(r.a.sweep):
        k,s,x,_,v,*tail=rng.choice(poses)
        pose(j,s,x,rng.choice([0,180,90,-90])+rng.uniform(-35,35),rng.choice([0,1,4]),17.9,
            rng.random()*6.28,rng.uniform(.35,5.17),rng.uniform(4.8,7.6),42,False)
    bad=[a for a in rows if a.get('hit',0)>.001]
    print('tested',len(rows),'bad',len(bad),bad[:2])
    assert not r.js('apex.depth().error')
    assert not bad
