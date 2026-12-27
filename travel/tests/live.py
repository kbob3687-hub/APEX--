"""Measure the live game loop, including car, traffic, weather, HUD, sound and streaming.
Run each test from a named POI using the in-game guide, with a fresh browser profile.
Keep frame intervals and start/end states to permit independent analysis.
"""
from pathlib import Path
import argparse,math,statistics,time,json
from views import browser,save
routes={
    'city': ('honcho','rail',0,8.36,0,4.95),
    'cabin': ('honcho','gate',5,9.2,0,4.95),
    'lake': ('nagaike','panorama',0,10.7,0,4.95),
    'forest': ('forest','nagaike',0,8.6,0,4.95),
    'rain': ('honcho','rail',0,18.28,2,4.95),
    'rainIn': ('mart','honcho',5,16.65,2,24.9),
    'mist': ('oishi','station',0,8.63,1,4.95),
    'hill': ('panorama','nagaike',0,15.7,0,4.95),
}
test=r"""async ([preset,seconds,warm,skip])=>{
  const {ctx:w,app}=window.fuji,{renderer:r,state:s,trav:t}=w
  const [a,b,mode,hour,weather,time]=preset
  if(app.screen!=='drive')throw Error('Not driving')
  Object.assign(app.p,{view:mode,weather,hour,auto:false});app.settings()
  Object.assign(s,{mode,hour,weather});t.seconds=time
  const before=fuji.navigate(a,b)
  if(before.error)throw Error(before.error)
  const restore=[]
  function replace(obj,k,next){
    if(!obj)throw Error('Missing pass '+k)
    const old=obj[k];obj[k]=next;restore.push(()=>obj[k]=old)
  }
  if(skip==='probe')replace(w.coach,'draw',()=>0)
  if(skip==='shadow')replace(w.renderer.shadowMap,'enabled',false)
  if(skip==='water')replace(w.water,'draw',()=>false)
  if(skip==='rain'&&w.glaze)replace(w.glaze,'draw',()=>false)
  if(skip==='mirror')replace(s,'mirror',false)
  if(skip==='hud')replace(app.hud,'update',()=>{})
  if(skip==='pixels'){w.resize(innerWidth,innerHeight,.667);restore.push(()=>w.resize(innerWidth,innerHeight,app.p.scale))}
  const raf=()=>new Promise(resolve=>requestAnimationFrame(()=>resolve(performance.now())))
  const gl=r.getContext(),frame=[],counters=[]
  let mark=await raf()
  while(performance.now()-mark<warm*1000||Math.abs(t.drive.speed)<1.4&&performance.now()-mark<(warm+7)*1000)await raf()
  if(!t.guided)throw Error('Lost guidance on '+a)
  const start=fuji.status()
  const first=await raf()
  let last=first
  while(last-first<seconds*1000){
    const now=await raf()
    const i=w.stats
    frame.push(Math.round((now-last)*100)/100);last=now
    counters.push([i.frame,i.calls,i.tris,i.shadow,i.probe||0,i.lake,i.mirrors,w.stream.created,
      +t.drive.speed.toFixed(3),t.traffic.cars.length,i.wetFrames||0])
  }
  const end=fuji.status()
  const audio=app.audio.m.ctx?.state
  const errors=gl.getError()
  const live=app.screen==='drive'&&app.playing
  for(const op of restore)op()
  return {preset,skip,seconds,warm,before,start,end,elapsed:last-first,frame,counters,errors,live,audio}
}"""
def summary(run):
    f=sorted(run['frame'])
    cnt=len(f)
    pct=lambda n:f[min(cnt-1,math.ceil(n*cnt)-1)]
    start,end=run['start'],run['end']
    mean=lambda col:round(statistics.fmean([row[col]for row in run['counters']]),2)
    return dict(fps=round(1000*cnt/run['elapsed'],2),n=cnt,p50=pct(.5),p95=pct(.95),p99=pct(.99),worst=max(f),
                over50=sum(t>50 for t in f),metres=round(end['odo']-start['odo'],1),hits=end['hits']-start['hits'],
                calls=mean(1),tris=mean(2),moving_cars=mean(9),tiles=end['tiles']['created']-start['tiles']['created'],
                probe=end.get('probe',0)-start.get('probe',0),water=end['lake']-start['lake'],mirror=end['mirrors']-start['mirrors'],
                size=end['size'])
def main():
    p=argparse.ArgumentParser()
    p.add_argument('dest',type=Path)
    p.add_argument('sections',nargs='*')
    p.add_argument('--build',type=Path)
    p.add_argument('-q',type=int,default=1)
    p.add_argument('--width',type=int,default=1280)
    p.add_argument('--height',type=int,default=720)
    p.add_argument('--warm',type=float,default=3.8)
    p.add_argument('--seconds',type=float,default=14)
    p.add_argument('--omit',default='all',help='all means full game, or all,probe,... for comparison')
    p.add_argument('--shots',action='store_true')
    p.add_argument('--repeat',type=int,default=1)
    args=p.parse_args()
    args.dest.mkdir(exist_ok=True,parents=True)
    with browser(args.build,args.q,(args.width,args.height),query='&ui=1') as (page,record):
        page.wait_for_function('window.fuji&&fuji.app?.screen==="home"')
        page.click('#start')
        page.wait_for_function('fuji.app.screen==="drive"&&fuji.app.audio.m.ctx?.state==="running"')
        record['counters']=['frame','draws','tris','shadows','probeFaces','lake','mirrors','builtTiles','m/s','traffic','roadReflections']
        history=record['runs']=[]
        for repeat in range(args.repeat):
            for key in args.sections or routes:
                for omit in args.omit.split(','):
                    run=page.evaluate(test,[routes[key],args.seconds,args.warm,omit])
                    stats=summary(run)
                    print(key,omit,stats,flush=True)
                    history.append(dict(key=key,summary=stats,**run))
                    save(args.dest/'drive.json',record)
                    if args.shots:page.screenshot(path=str(args.dest/f'{key}-{omit}-{repeat}.png'))
                    bad=not run['live']or run['audio']!='running'or run['errors']or record['errors']or stats['hits']
                    if bad:raise RuntimeError('Drive validation failed, inspect drive.json')
                    if stats['metres']<=.2:print('WARNING the car never moved during sampling',flush=True)
if __name__=='__main__':main()
