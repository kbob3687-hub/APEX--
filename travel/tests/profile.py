"""Short real-time renderer microbenchmark. Full game measurements are separate.
Warm cache per scene; render using requestAnimationFrame. Optional hide-one-pass
series for diagnostics. Output includes raw CPU and frame-time series."""
from views import browser,save,root
import argparse,statistics,math,json,time
from pathlib import Path
spots={
 'honcho':dict(place='honcho',mode=0,hour=9.25),
 'drive':dict(place='honcho',mode=5,hour=9.25),
 'rail':dict(place='rail',mode=0,time=54.7,hour=10),
 'lake':dict(place='oishi',lot=True,lens={}),
 'forest':dict(edge=19,s=3950,dir=1,mode=0,hour=10.7),
 'deck':dict(place='panorama',mode=0),
 'dusk':dict(place='mart',mode=5,hour=16.8,weather=2),
}
bench=r"""async ([opts,n,duration,omit])=>{
  const A=window.fuji,{ctx:w}=A,{renderer,scene,trav,car,state}=w
  A.set(opts)
  const restore=[]
  const skip=(obj,key,val)=>{const old=obj[key];obj[key]=val;restore.push(()=>obj[key]=old)}
  scene.traverse(o=>{
    if(omit==='car'&&o===car.root)skip(o.layers,'mask',0)
    if((omit==='car'&&o.isMesh&&car.root.getObjectById(o.id))||
       (omit==='land'&&/Fuji|近地形/.test(o.name))||
       (omit==='plants'&&/里山|近景|下草|花|芒|薄と/.test(o.name))||
       (omit==='town'&&/街並み|街角|配電線/.test(o.name))){
      skip(o.layers,'mask',0);skip(o,'castShadow',false)
    }
  })
  if(omit==='reflections')skip(w.water,'draw',()=>false)
  if(omit==='probe')skip(w.coach,'draw',()=>0)
  if(omit==='shadow')skip(renderer.shadowMap,'enabled',false)
  if(omit==='pixels'){w.resize(innerWidth,innerHeight,.6);restore.push(()=>w.resize(innerWidth,innerHeight,1))}
  const raf=()=>new Promise(r=>requestAnimationFrame(()=>r(performance.now())))
  const gl=renderer.getContext()
  let last=await raf()
  const frame=[],cpu=[],details=[]
  let start,dt=1/60,frames=0
  // Warm shaders after each option change, then keep physics time equal
  // to wall time, with a safety catch for system stalls.
  for(let i=-n;;i++){
    const now=await raf()
    if(i===0)start=now
    const elapsed=now-last;last=now
    dt=Math.min(.1,elapsed*.001)
    if(i>0)frame.push(elapsed)
    if(i>0&&now-start>=duration&&i>=24)break
    trav.seconds+=dt
    w.draw(dt)
    const stop=performance.now()
    if(i>=0){
      cpu.push(stop-now)
      details.push([w.stats.calls,w.stats.tris,w.stats.shadow,w.stats.mirrors,w.stats.lake])
    }
  }
  const after=w.status()
  const errors=gl.getError()
  for(const op of restore)op()
  return {frame,cpu,details,after,errors}
}"""
def summary(row):
    frame=sorted(row["frame"])
    quant=lambda f:round(frame[min(len(frame)-1,math.ceil(f*len(frame))-1)],2)
    avg=lambda s,k=1:round(statistics.fmean(s),k)
    return dict(n=len(frame),fps=round(1000/statistics.fmean(frame),2),median=quant(.50),p95=quant(.95),p99=quant(.99),
                cpu=avg(row['cpu'],2),calls=avg(v[0] for v in row['details']),triangles=avg(v[1] for v in row['details']))
def run():
    parser=argparse.ArgumentParser()
    parser.add_argument('out',type=Path)
    parser.add_argument('scenes',nargs='*')
    parser.add_argument('--q','-q',type=int,default=1)
    parser.add_argument('--width',type=int,default=1280)
    parser.add_argument('--height',type=int,default=720)
    parser.add_argument('--warm',type=int,default=16)
    parser.add_argument('--seconds',type=float,default=4.5)
    parser.add_argument('--omit',default='all')
    parser.add_argument('--build',type=Path)
    a=parser.parse_args()
    a.out.mkdir(exist_ok=True,parents=True)
    with browser(a.build,a.q,(a.width,a.height))as (page,record):
        report=record['runs']=[]
        for name in a.scenes or list(spots):
            for omit in a.omit.split(','):
                row=page.evaluate(bench,[spots[name],a.warm,int(a.seconds*1000),omit])
                result=summary(row)
                print(name,omit,result,flush=True)
                report.append(dict(spot=name,omit=omit,summary=result,**row))
                save(a.out/'samples.json',record)
                if row['errors']or record['errors']:raise SystemExit(1)
if __name__=='__main__':run()
