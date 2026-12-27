"""Render both paths into the same live backbuffer, holding the simulation fixed."""
from coast_run import Run
import math,random

def opts(p):
    p.add_argument('--count',type=int,default=30)
    p.add_argument('--time',action='store_true')
    p.add_argument('--traffic',type=int,default=2)
with Run('实心墙与可视区域',opts) as r:
    r.k.press('Enter')
    r.js('(d)=>apex.density(d)',r.a.traffic)
    r.wait(460)
    def spot(s,x,yaw,view,h,rain):
        r.js("""v=>{apex.climate(v[4],v[5]);apex.street(v[0],v[1],v[2],v[3])}""",[s,x,yaw,view,h,rain])
    rows=[]
    def check(name):
        a=r.js('apex.sight()')
        rows.append(dict(name=name,**a))
        print(name,a['gross'],a['net'],a['frustum'],a['door'],a['blocked'],'changed',a['count'],'peak',a['peak'],flush=True)
        r.save('visibility.json',rows)
    for name,s,x,a,v,h,rain in [
        ('door',428.41,-206,90,5,15,0),('room',430,-205,90,0,16,0),
        ('ramp',331.65,-172,-90,5,15,0),('floor',330,-205,-90,0,15,0),('centre',428.18,-170.4,90,5,15,0),
        ('street',428.18,-170.4,90,5,20.37,1),('market',408,-73,0,0,18.3,.38),('row',373,-74,0,5,16.4,0),
        ('pump',484,-68,90,5,18,0),('tower',428.11,-20,90,5,15,0),('night',431,-110,-90,0,22,1)]:
        spot(s,x,math.radians(a),v,h,rain)
        r.wait(940)
        check(name)
        if r.a.time and name in ['door','centre','street']:
            r.time(name,4700)
        if name in ('door','market','row','centre'):r.shot(name)
    rng=random.Random(1241)
    for i in range(r.a.count):
        v=rng.randrange(6)
        if v==4:v=5
        if i%4==1:
            x=-206+rng.uniform(-4,7)
            s=430+rng.uniform(-2.2,2.2)
            spot(s,x,math.pi/2+rng.uniform(-1.51,1.51),v,17.22,0)
        elif i%4==2:
            spot(rng.choice([330,430,530]),rng.uniform(-155,-4),rng.choice([-1,1])*math.pi/2,v,17.85,0)
        elif i%4==3:
            spot(rng.uniform(328,530),rng.choice([-156,-76]),rng.choice([0,math.pi]),v,17.85,0)
        else:
            r.pose(rng.choice([1,4]),rng.uniform(218,705),v,2.36,17.65,0,rng.choice([1,-1]),settle=0)
        r.wait(175)
        check(i)
    assert all(a['windows']>10 for a in rows)
    assert all(a['peak']<=1 for a in rows),[a for a in rows if a['peak']>1][:2]
    assert sum(a['blocked'] for a in rows)>0
    assert sum(a['door'] for a in rows)>0
    assert not r.js('apex.depth().error')
