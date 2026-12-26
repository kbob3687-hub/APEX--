"""Direct game captures, including optional audit of the GPU material bindings."""
import argparse, json, hashlib, time
from pathlib import Path
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parent.parent
ap=argparse.ArgumentParser()
ap.add_argument('dest',type=Path)
ap.add_argument('--build',type=Path,default=root/'APEX.html')
ap.add_argument('--only',default='')
ap.add_argument('--height',type=int,default=720)
ap.add_argument('--q',type=int,default=1)
ap.add_argument('--audit',action='store_true')
ap.add_argument('--channels',action='store_true')
ap.add_argument('--plates',action='store_true',help='Save a small set of fixed 720p material comparisons')
ap.add_argument('--browser',default='chrome')
a=ap.parse_args()
if a.channels:
 a.audit=True
 from ablate import check
if a.plates:
 import plates
 a.audit=True
 if not a.only:a.only=','.join(plates.scenes)
 if a.height!=720 or a.q!=1:ap.error('Material comparisons require --height 720 --q 1')
out=a.dest
out.mkdir(exist_ok=True,parents=True)
# s, hour, rain, headlights, camera, lateral offset, azimuth, height, radius, field
shots={
 'cape':[55,18,0,0,0,1.8],
 'beam':[87,16.5,0,0,3,4.92],
 'bolt':[53.15,16.25,0,0,3,5.32],
 'cut':[126.5,17.6,0,0,0,4.82],
 'basalt':[96,16,0,0,3,4.61],
 'road':[56,17.75,0,0,3,1.2],
 'rain':[132,17,1,0,3,1.45],
 'woods':[1360,16,0,0,0,1.8],
 'mist':[1450,14.5,1,0,0,1.8],
 'body':[104,18,0,0,4,1.62,.73,1.13,6.52,39],
 'brake':[104,15,0,0,4,1.62,.674,.24,2.24,50],
 'rim':[192,17.8,0,0,4,1.46,1.011,.47,3.22,44],
 'lamp':[5458,18,0,0,0,1.8],
 'bay':[5472,12,0,2,3,1.35],
 'night':[5472,22,1,1,3,1.35],
 'exit':[5716,18,0,0,0,1.8],
 'town':[616,22,1,0,0,1.8],
 'steel':[100.18,16.2,0,0,4,4.3,1.475,.638,2.25,46],
 'hardware':[100.02,15.4,0,0,4,7.94,-1.57,.596,2.62,38],
 'fitting':[100.71,16.75,0,0,4,8.14,-1.281,.558,2.954,34],
 'inlet':[113.5,16.6,0,0,4,3.25,-1.04,.71,4.84,42],
 'rotorL':[104,13,0,0,4,1.35,-.75,.42,2.354,45],
 'flank':[122,16.75,0,0,4,3.97,-1.03,1.33,4.35,51],
 'rock':[112,15,0,0,4,4.41,-1.24,.96,4.45,47],
 'quarry':[97,16,0,0,4,3.87,-1.52,2.65,5.5,46],
 'shoal':[173,16,0,0,4,4.25,-1.52,3.16,5.46,46],
 'ledge':[4867,15,0,0,4,4.32,-1.52,2.16,5.38,44],
 'bank':[30,16.25,0,0,4,4.1,-1.56,2.25,6.2,45],
 'bluff':[165,15,0,0,4,4.25,-1.5,1.9,5.3,48],
 'stone-bed':[5845,15.25,0,0,4,4.25,-1.49,2.5,5.21,50],
 'rear':[93,15.25,0,0,4,-1.7,-.733,.42,2.61,59],
 'arc':[5477,18,0,0,4,1.3,-.825,.91,5.59,39],
 'deck':[5379,14,0,0,4,1.43,.644,1.326,6.294,36],
 'nosun':[5472,22,0,2,3,1.35],
 'headlamp':[5472,22,0,1,3,1.35],
 'cedar':[1350,16,0,0,3,-4.88],
 'dusk':[548,18,0,0,0,1.67],
 'squall':[1374,16,1,0,3,-4.67],
}
# Group dry scenes together to prevent residual raindrops from the previous wet pose.
shots=dict(sorted(shots.items(),key=lambda pair:pair[1][2]))
if a.only:
 shots={key:shots[key] for key in a.only.split(',')}
errors=[]
size=[round(a.height*16/9),a.height]
def error(e):
 errors.append(str(e)[:2300])
 print('ERROR',errors[-1],flush=True)
with sync_playwright() as pw:
 browser=pw.chromium.launch(channel=a.browser,headless=True,args=['--enable-gpu','--disable-renderer-backgrounding','--disable-background-timer-throttling'])
 page=browser.new_page(viewport=dict(width=size[0],height=size[1]),device_scale_factor=1)
 page.on('pageerror',error)
 page.on('console',lambda m:error(m.text) if m.type=='error' else None)
 # Advance exactly 56 real rendered animation frames at a deterministic 30 Hz
 # clock. It is only used by this capture harness, never by the performance test.
 page.add_init_script("""(()=>{
  let raf=requestAnimationFrame.bind(window), pumping=false, waiting=[],time=0;
  window.requestAnimationFrame=(f)=>{waiting.push(f); return waiting.length};
  window.tick=async(n)=>{
   for(let i=0;i<n;i++)await new Promise(res=>raf(t=>{
    let arr=waiting;waiting=[];time+=1000/30;for(let f of arr)f(time);res()
   }))
  }
  window.boot=()=>{if(window.apex?.ready)return;window.tick(1).then(window.boot)}
  window.addEventListener('DOMContentLoaded',window.boot)
 })()""")
 page.goto(a.build.resolve().as_uri()+'?qa=1&q='+str(a.q)+('&inspectMaps=1' if a.audit else ''),wait_until='domcontentloaded',timeout=150000)
 page.wait_for_function('window.apex?.ready===true',polling=100,timeout=150000)
 page.add_style_tag(content='#ui,#sun,#vignette,#film{display:none!important}')
 page.evaluate('tick(19)')
 if a.audit:
  (out/'bindings.json').write_text(json.dumps(page.evaluate('({texels:apex.texels(),meshes:apex.meshes(),maps:apex.bakes()})'),indent=1),encoding='utf8')
 result={'gpu':page.evaluate('apex.gpu'),'browser':browser.version,'q':a.q,'size':size,'build':a.build.name,
        'sha256':hashlib.sha256(a.build.read_bytes()).hexdigest(),'shots':{},'errors':errors}
 for label,p in shots.items():
  s,h,r,light,v,x,*orbit=p
  args=[int(label=='town'),s,v,x,1,*orbit]
  page.evaluate('([h,r,l,p])=>{apex.climate(h,r,l);apex.nav(...p)}',[h,r,light,args])
  page.evaluate('tick(56)')
  wh=page.evaluate('()=>{let c=document.querySelector("#game");return [c.width,c.height]}')
  assert wh==size,wh
  if errors:raise RuntimeError(errors)
  info=page.evaluate('apex.info()')
  snap=page.screenshot(path=out/(label+'.png'),timeout=30000)
  d={'pose':p,'args':args,'state':info,'sha256':hashlib.sha256(snap).hexdigest()}
  if a.audit:d['audit']=page.evaluate('apex.bakes()')
  if a.channels:check(page,out,label)
  if a.plates:plates.capture(page,out,label,p,info,result)
  print(label,wh,info['tris'],info['x'],info['hour'],info['wet'],flush=True)
  result['shots'][label]=d
  (out/'shots.json').write_text(json.dumps(result,indent=2),encoding='utf8')
 assert not errors
 if a.audit:
  from texels import validate
  validate(out,'4K' in a.build.name)
 browser.close()


