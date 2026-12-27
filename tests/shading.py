"""Fixed drive cameras. Audit car geometry and real shadow work separately."""
from coast_run import Run
def opts(p):
    p.add_argument('--time',action='store_true')
    p.add_argument('--proxy',action='store_true')
with Run('行驶车影',opts) as r:
    r.k.press('Enter')
    r.js('apex.density(0)')
    r.wait(970)
    for title,road,s,hour,v,car in [
        ('dusk',0,28,17.42,0,0), ('branch',1,398,15.27,0,0),
        ('forest',0,1597,14.75,1,1),('trunk',0,372,8.09,0,2),
        ('lane',3,542,15.58,0,3),('seat',4,177,14.3,5,0),
        ('photo',0,28,17.42,4,0)]:
        r.js('(n)=>apex.model(n,0)',car)
        r.pose(road,s,v,2.21,hour,0,settle=1470)
        r.shot(title)
        if r.js("!!apex.depth"):
            depth=r.js("apex.depth()")
            assert not depth["error"],depth
            assert depth["compare"]==(r.a.quality==1 and not r.a.packed_sun),depth
        if v==4:continue
        if r.a.time and title in ['dusk','branch','lane']:r.time(title,4300)
        counts=[r.js('apex.census()') for _ in range(8)]
        rows=max(counts,key=lambda a:sum(k for p,o,k,i in a if p=='shadow'))
        r.save(title+'_max.json',rows)
        figure=lambda p:sum(k for layer,o,k,i in rows if p==layer and o.startswith('Body shade'))
        print(title,'proxy main',figure('main'),'shadow',figure('shadow'),flush=True)
        assert not figure('main')
        if r.a.proxy and v in [0,1]:assert 6850<figure('shadow')<7030
    assert not r.errors
