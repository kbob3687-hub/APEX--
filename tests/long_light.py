"""Measure A/B/B/A short exposures in a single warmed browser scene."""
from coast_run import Run

def opts(p):
    p.add_argument('--short',action='store_true')
    p.add_argument('--preview',action='store_true')
with Run('日照缓存切换',opts) as r:
    r.k.press("Enter")
    r.js('apex.density(0)')
    r.wait(510)
    supports=r.js("""()=>!!document.getElementById('game').getContext('webgl2').getExtension('EXT_disjoint_timer_query_webgl2')""")
    print('Timer extension',supports,flush=True)
    if r.a.preview:r.js('apex.meters({multiSample:false})')
    for key,n,s,h,v in [('street',4,425,17.96,5),('forest',0,1586,17.91,0),('sign',2,366,16.1,0),('coast',0,21,17.96,0)]:
        r.pose(n,s,v,2.21,h,0,settle=1700)
        for index,on in enumerate([True,False,False,True]):
            r.js('(x)=>apex.meters({horizon:x})',on)
            r.wait(640)
            if index<2:r.shot(key+str(int(on)))
            r.time(key+('_full' if on else '_local')+str(index),3080 if r.a.short else 4900)
        if r.a.short and key=='forest':break
    assert not r.js('apex.depth().error')
