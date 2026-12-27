"""Find road cuts and distant mountain triangles in the actual renderer."""
from coast_run import Run

def opts(p):
    p.add_argument('--time',action='store_true')
    p.add_argument('--short',action='store_true')

with Run('路堑',opts) as r:
    r.k.press('Enter')
    r.js('apex.density(0)')
    r.wait(600)
    def probe(name,s,sky,points,road=0,view=5):
        r.pose(road,s,view,2.2,sky,0,settle=910)
        r.shot(name)
        samples=r.js('p=>apex.geology(p)',[(x/1280,y/720) for x,y in points])
        r.results.setdefault('samples',{})[name]=samples
        for pt,q in zip(points,samples):
            if q:print(' ',pt,q['name'],*[round(q[k],1) for k in ('distance','s','x','y')])
        if r.a.time and name in ('sand','pines','gorge','isles'):r.time(name,4440)

    probe('sand',27,17.82,[(1186,194),(1146,227),(1076,271),(1135,300)])
    probe('flank',86,16.,[(1185,80),(1116,169),(1024,184),(1071,255)],view=0)
    probe('pines',1540,14.84,[(650,58),(615,96),(554,141),(495,210)])
    probe('gorge',1881,16.42,[(173,160),(561,270),(950,103),(1168,208)],view=0)
    probe('isles',320,14.8,[(270,255),(375,260),(524,265),(625,292)],road=3)
    if not r.a.short:
        for i,(way,s,h,v) in enumerate([(0,0,16.7,0),(0,121,17.26,5),(0,269,15.77,2),
                (0,845,15.67,0),(0,1043,16.68,5),(0,1420,13.1,0),
                (0,1665,13.91,2),(0,2480,16.8,0),(0,3980,14.95,0),(0,5250,16.41,2),
                (0,5780,17.11,2),(2,121,16.3,0),(2,415,14.21,2),(1,831,16,2)]):
            probe('ridge'+str(i),s,h,[],way,v)
