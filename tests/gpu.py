"""Profile WebGL work with disjoint timers inside Chrome. Not frame-rate data.

The application still uses the real file: build and shaders. Optional ranges
can be suppressed for paired diagnostic shots. No GPU work in the UI window
outside the measured callback (including compositing) is included.
"""
from coast_run import Run
import math,statistics
class Meter(Run):
    preload="""
    (()=>{
        const frame=window.requestAnimationFrame.bind(window)
        let ext,gl,queue=[],records=[],active=false,end=0
        const collect=()=>{
            while(queue.length){
                const [probe,cpu]=queue[0]
                if(!gl.getQueryParameter(probe,gl.QUERY_RESULT_AVAILABLE))break
                const elapsed=gl.getQueryParameter(probe,gl.QUERY_RESULT)/1e6
                if(gl.getParameter(ext.GPU_DISJOINT_EXT))records.length=0
                else if(elapsed>0&&isFinite(elapsed))records.push([elapsed,cpu])
                gl.deleteQuery(probe)
                queue.shift()
            }
        }
        window.requestAnimationFrame=fn=>frame(now=>{
            if(!active)return fn(now)
            const timer=gl.createQuery()
            gl.beginQuery(ext.TIME_ELAPSED_EXT,timer)
            const t=performance.now()
            try{return fn(now)}
            finally{
                const cost=performance.now()-t
                gl.endQuery(ext.TIME_ELAPSED_EXT)
                if(cost<.05)gl.deleteQuery(timer)
                else queue.push([timer,cost])
            }
        })
        window.gpuMeasure=n=>new Promise((resolve,reject)=>{
            gl=document.getElementById('game').getContext('webgl2')
            ext=gl.getExtension('EXT_disjoint_timer_query_webgl2')
            if(!ext)return reject('GPU timer extension unavailable')
            records=[]
            const begin=performance.now()
            active=true
            function check(){
                collect()
                if(records.length>=n)active=false
                if(performance.now()-begin>18000){
                    active=false
                    reject('No coherent timer series')
                    return
                }
                if(active||queue.length)frame(check)
                else resolve(records)
            }
            frame(check)
        })
    })()
    """
def opts(p):
    p.add_argument('--short',action='store_true')
    p.add_argument('--paired',action='store_true')
    p.add_argument('--occlusion',action='store_true')
    p.add_argument('--mapping',action='store_true')
    p.add_argument('--woods',action='store_true')
    p.add_argument('--fields',action='store_true')
    p.add_argument('--lenses',action='store_true')
    p.add_argument('--count',type=int,default=56)
with Meter('GPU 时间取样',opts) as r:
    assert sum((r.a.occlusion,r.a.fields,r.a.lenses))<=1
    assert not (r.a.mapping and r.a.paired)
    r.k.press("Enter")
    r.js('apex.density(0)')
    r.wait(600)
    results={}
    shots=[
        ('street',4,425,17.96,5,0),('forest',0,1586,17.91,0,0),
        ('coast',0,21,17.96,0,0),('valley',0,1584,15.5,5,.8),
        ('shower',4,349,20.3,5,1)]
    if r.a.woods:
        shots=[('pines',0,1588,18,5,0),('forestExit',0,1930,18,5,0),
               ('spray',0,1588,22,5,1),('city',4,360,22,5,1),('uphill',2,111,18,5,0)]
    if r.a.occlusion:
        shots=[('door',-206,428.42,15.9,5,0),('centre',-170.4,428.18,15.9,5,0),
               ('crossing',-20,428.11,18.1,5,0),('forecourt',-68,484,20.5,5,1)]
    if r.a.lenses:
        assert not (r.a.occlusion or r.a.mapping)
        shots=[('tail',0,148.6,21.5,5,1),('dusk',4,403,18.39,5,1),('incoming',1,372.3,21.5,5,1)]
    for name,n,s,h,v,rain in shots:
        if r.a.lenses:
            r.js("""([i,s,t,w,v])=>{
              apex.climate(t,w);apex.density(i===4?0:3);apex.nav(i,s,v,2.51);apex.wheelLock(0)
            }""",[n,s,h,rain,v])
            r.wait(1845)
        elif r.a.occlusion:
            r.js('a=>{apex.climate(a[3],a[4]);apex.street(a[0],a[1],Math.PI/2,a[2])}',[s,n,v,h,rain])
            r.wait(1550)
        else:
            r.pose(n,s,v,2.51 if r.a.woods else 2.21,h,rain,settle=1570)
        rows=[]
        sequence=['full','local','local','full']
        if r.a.paired:sequence*=6
        if r.a.mapping:sequence=['full','noMirrors','noShadows','onlyMain','onlyMain','full']
        for i,mode in enumerate(sequence):
            r.js("""([m,cull,lens,fields])=>apex.meters({
             cells:!fields||m!=='local',
             microLights:!lens||m!==\'local\',
             mirror:m!=='noMirrors'&&m!=='onlyMain',
             wetMirror:m!=='noMirrors'&&m!=='onlyMain',
             reflections:m!=='onlyMain',
             shadows:m!=='noShadows'&&m!=='onlyMain',
             horizon:lens||cull||fields||m!=='local',
             streetView:!cull||m!=='local'
            })""",[mode,r.a.occlusion,r.a.lenses,r.a.fields])
            r.wait(84 if r.a.paired else 515)
            if r.a.lenses:
                value=r.js("apex.traffic().lights")
                assert bool(value['mirror'])==(mode=='full'),value
            samples=r.js("n=>gpuMeasure(n)",9 if r.a.paired else r.a.count)
            times=sorted(x[0] for x in samples)
            cpu=sorted(x[1] for x in samples)
            metrics=[round(x,3) for x in [statistics.median(times),times[math.ceil(.95*len(times))-1],statistics.median(cpu)]]
            rows.append(dict(mode=mode,gpu=metrics[0],gpu95=metrics[1],cpu=metrics[2],samples=samples))
            if not r.a.paired:print(name,mode,len(times),'GPU,p95,CPU (ms)',metrics,flush=True) # excludes browser compositing
            results[name]=rows
            r.save('timer.json',results)
        if r.a.paired:
            m={key:[x['gpu'] for x in rows if x['mode']==key] for key in ('full','local')}
            paired=[round(100*(sum(m['full'][i:i+2])/sum(m['local'][i:i+2])-1),2) for i in range(0,12,2)]
            print(name,'medians',*[round(statistics.median(x),3) for x in m.values()],'paired %',paired,round(statistics.median(paired),3),flush=True)
        if name=='forest' and r.a.short:break
    assert not r.js('apex.depth().error')
