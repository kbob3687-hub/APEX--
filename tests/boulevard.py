"""Main road performance probes. FPS comes from unmodified player passes only."""
from coast_run import Run
def config(p):
    p.add_argument('--short',action='store_true')
    p.add_argument('--traffic',type=int,default=0)
with Run('老城区与金融街',config) as r:
    r.k.press('Enter')
    r.js('(d)=>apex.density(d)',r.a.traffic)
    r.wait(600)
    for tag,road,s,h,wet,v in [
        ('shore',1,398,15.27,0,0),('store',4,177,14.3,0,5),
        ('belvedere',4,177,20.65,1,0),('old',1,714,21.7,1,5),
        ('street',4,428,20.37,1,5),('sun',4,428,14.5,0,5),('end',1,398,15.27,0,0)]:
        if tag in ('street','sun'):
            r.js("([h,d])=>{apex.climate(h,d);apex.street(428.18,-170.4,Math.PI/2,5)}",[h,wet])
        else:r.pose(road,s,v,2.21,h,wet,settle=360)
        r.shot(tag,1130)
        if not r.a.short:r.time(tag,5200)
        rows=[]
        for _ in range(9):rows.append(r.js("apex.census()"))
        r.save(tag+'_max.json',max(rows,key=lambda c:sum(k for v,n,k,j in c)))
        r.save(tag+'_aux.json',max(rows,key=lambda c:sum(k for v,n,k,j in c if v=='aux')))
    assert not r.errors
