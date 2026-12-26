"""Identical poses, quality tier, waiting times, clear UI and lossless captures."""
import argparse,json,pathlib,time,hashlib
from playwright.sync_api import sync_playwright
P=pathlib.Path
p=argparse.ArgumentParser()
p.add_argument('folder',type=P)
p.add_argument('--source',type=P,default=P(__file__).resolve().parent.parent/'APEX.html')
p.add_argument('--quality',type=int,default=1)
p.add_argument('--height',type=int,default=720)
p.add_argument('--only',default='')
a=p.parse_args()
out=a.folder
out.mkdir(exist_ok=True,parents=True)
poses={
'cape':[0,55,18,0,0],
'coast':[0,104,18,0,4,1.62,1,.73,1.13,6.52,39],
'bonnet':[0,220,17.1,0,4,.45,1,2.41,1.04,6.42,40],
'sea':[0,820,17,0,0],
'pines':[0,1360,16,0,0],
'grove':[0,3430,18,0,0],
'woods':[0,3426,16,0,4,.75,1,.47,1.32,7,42],
'ridge':[2,254,14.8,0,0],
'wet':[0,132,17,1,0],
'rain':[0,1450,14.5,1,0],
'city':[1,616,22,1,0],
'marina':[1,633,22,1,4,1.65,1,.59,.97,6.22,40],
}
errors=[]
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome',headless=True,args=['--enable-gpu','--disable-renderer-backgrounding','--disable-background-timer-throttling'])
 g=b.new_page(viewport={'width':round(a.height*16/9),'height':a.height})
 def err(m):errors.append(str(m)[:1800]);print('ERROR',errors[-1],flush=True)
 g.on('pageerror',err)
 g.on('console',lambda m:err(m.text) if m.type=='error' else None)
 g.goto(a.source.resolve().as_uri()+'?qa=1&q='+str(a.quality),wait_until='domcontentloaded',timeout=125000)
 g.wait_for_function('window.apex?.ready',timeout=110000)
 g.add_style_tag(content='#ui,#film,#vignette,#sun{display:none!important}')
 result={'source':a.source.name,'sha256':hashlib.sha256(a.source.read_bytes()).hexdigest(),'gpu':g.evaluate('apex.gpu'),'quality':a.quality,'browser':b.version,'errors':errors,'poses':{}}
 for label,settings in poses.items():
  if a.only and label not in a.only.split(','):continue
  road,s,hour,rain,*camera=settings
  g.evaluate('([h,r,p])=>{apex.climate(h,r);apex.nav(...p)}',[hour,rain,[road,s,*camera]])
  g.wait_for_timeout(1370)
  g.evaluate('()=>new Promise(resolve=>{let n=0;function go(){if(++n>22)resolve();else requestAnimationFrame(go)}go()})')
  info=g.evaluate('apex.info()')
  wh=g.evaluate("()=>{let c=document.querySelector('#game');return [c.width,c.height]}")
  assert wh==[round(a.height*16/9),a.height]
  result['poses'][label]={'args':settings,'info':info,'size':wh}
  g.screenshot(path=out/(label+'.png'),timeout=30000)
  g.screenshot(path=out/(label+'.jpg'),quality=92,timeout=30000)
  print(label,wh,info['tris'],flush=True)
 (out/'poses.json').write_text(json.dumps(result,indent=2))
 assert not errors
 b.close()

