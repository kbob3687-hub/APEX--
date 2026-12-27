"""Isolate GPU load while retaining normal render list traversal.
The synchronous diagnostic cost must never be presented as player FPS.
"""
from coast_run import Run
import statistics,random,json
def opts(p):
    p.add_argument('--traffic',type=int,choices=range(4),default=0)
    p.add_argument('--cycles',type=int,default=5)
    p.add_argument('--count',type=int,default=4)
    p.add_argument('--scenes',default='forest gorge coast city')
    p.add_argument('--layers',default='all submission woods canopy ground shadows mirror distant terrain stone glass')

places=dict(pines=(0,1588,5,2.51,18),forestExit=(0,1930,5,2.51,18),
            uphill=(2,111,5,2.51,18),bend=(0,2834,5,2.51,18),spray=(0,1588,5,2.51,22,1),
            forest=(0,1540,5,2.2,14.84),gorge=(0,1881,0,2.2,16.42),coast=(0,27,5,2.2,17.82),
            city=(4,360,5,2.2,22,1),bypass=(3,320,5,2.2,14.8),ridge=(2,121,0,2.2,16.3))
with Run('Renderer cost diagnostics',opts) as r:
    r.k.press('Enter')
    r.js('d=>apex.density(d)',r.a.traffic)
    r.wait(720)
    order=random.Random(44152)
    for name in r.a.scenes.split():
        r.pose(*places[name],settle=2100)
        r.shot(name)
        rows=[r.js('apex.census()') for _ in range(8)]
        r.save(name+'-census.json',rows)
        labels=r.a.layers.split()
        result={k:[] for k in labels}
        for i in range(r.a.cycles):
            if i%2==0:order.shuffle(labels)
            else:labels.reverse()
            for k in labels:
                result[k].append(r.js('([tag,n])=>apex.batch(tag,n)',[k,r.a.count]))
            r.save(name+'-cost.json',result)
            print(name,i+1,'/',r.a.cycles,round(result['all'][-1]['millis'],1),'ms')
        tab={k:round(statistics.median(x['millis'] for x in v),2) for k,v in result.items()}
        print(name,tab)
        r.results.setdefault('batch',{})[name]=tab
        r.report()
