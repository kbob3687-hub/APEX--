"""Compare the same live colour buffer with and without view culling."""
from coast_run import Run
from random import Random

def opts(p):
    p.add_argument('--sweep',type=int,default=72)
    p.add_argument('--traffic',type=int,default=2)
    p.add_argument('--quick',action='store_true')
with Run('主画面地形遮挡验证',opts) as r:
    assert r.a.quality in (0,1)
    r.k.press('Enter')
    r.js('n=>apex.density(n)',r.a.traffic)
    r.wait(650)
    rng=Random(7147214)
    cases=[
        (0,1588,5,2.51,18,0,1),(0,1930,5,2.51,18,0,1),(0,1588,5,2.51,22,1,1),
        (4,360,5,2.51,22,1,1),(2,111,5,2.51,18,0,1),
        (0,21,0,2.31,17.89,0,1),(2,434,0,-9.53,17.94,.44,1),
        (0,1740,5,2.1,16.1,0,-1),(3,640,0,3.2,15,0,-1),
        (1,231,3,2.1,6,.52,1),(1,1112,2,2.49,18,0,-1),(0,5450,5,2.19,15,0,1),
        (2,936,1,2.19,13,.1,1),(0,4095,5,2.3,15,0,1),(1,679,5,2.33,15.1,0,1)]
    for i in range(r.a.sweep):
        route=rng.choice((0,0,0,0,1,2,2,3,4))
        end=[5883,1343,1789,941,773][route]
        s=rng.uniform(17,end-15)
        cases.append((route,s,rng.choice([5,5,5,3,0,1,2]),rng.uniform(-3.2,3.2),
                      rng.uniform(4.61,22.84),rng.choice((0,0,.3,1)),rng.choice((1,-1))))
    rows=[]
    for i,c in enumerate(cases):
        r.pose(*c,settle=915 if i<5 and not r.a.quick else 196)
        if i<5:r.shot(['pines','forestExit','spray','city','uphill'][i])
        info=r.js('apex.sight()')
        assert info is not None
        rows.append(dict(pose=c,**info))
        if i<5 or info['peak']>0 or (i+1)%20==0:
            print(i,info['gross'],info['net'],info['fields'],info['blades'],info['peak'],info['count'],flush=True)
            r.save('view.json',rows)
    r.save('view.json',rows)
    pre,post=[sum(a[k][1] for a in rows) for k in ('gross','net')]
    print(len(cases),'views',pre,post,'reduction %',round(100*(1-post/pre),3),flush=True)
    assert sum(a['fields'] for a in rows)>0 and post<pre
    assert all(a['peak']<=1 for a in rows)
    assert not r.js('apex.depth().error')
