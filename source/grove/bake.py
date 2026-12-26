from pathlib import Path
import base64, json, sys, tempfile, threading, math
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright
from PIL import Image
import numpy as np
ROOT=Path(__file__).resolve().parent
GAME=ROOT.parent.parent
MODELS=ROOT/'models'
OUT=GAME/'assets/grove'
OUT.mkdir(parents=True,exist_ok=True)
CACHE=Path(sys.argv[1]).resolve() if len(sys.argv)>1 else Path(tempfile.mkdtemp(prefix='apex-foliage'))
CACHE.mkdir(parents=True,exist_ok=True)
JOBS=[
 ('scots-pine',0,0,0,448,896),
 ('scots-pine',1,448,0,448,896),
 ('plane-tree',0,896,0,752,896),
 ('norway-spruce',0,1648,0,400,896),
 ('italian-cypress-mature',0,0,896,208,1152),
 ('silver-birch',0,208,896,576,960),
 ('olive-tree',0,784,896,640,520),
 ('hazel-shrub',0,784,1416,576,424),
 ('juniper-shrub',0,1424,896,320,512),
 ('young-spruce',0,1744,896,304,512),
 ('meadow-grass-patch',0,1360,1416,688,304),
 ('lavender-clump',0,1360,1720,384,328),
 ('red-oat-grass-clump',0,1744,1720,304,328),
 ('wildflower-patch',0,208,1856,576,192),
 ('umbrella-acacia',0,784,1840,576,208),
]
class Files(SimpleHTTPRequestHandler):
 def log_message(self,*args): pass
 def translate_path(self,p):
  if p=='/':return str(ROOT/'bake.html')
  for prefix,root in [('/three/',GAME/'node_modules/three'),('/data/',MODELS)]:
   if p.startswith(prefix):
    src=(root/p[len(prefix):]).resolve()
    if root.resolve() in src.parents:return str(src)
  return str(CACHE/'missing')
def draw(page):
 for name,i,x,y,w,h in JOBS:
  dim=int(min(max(w,h)*1.8,1792))
  png=CACHE/(name+str(i)+'-'+str(dim)+'.png')
  if png.is_file():continue
  result=page.evaluate('([n,a,d])=>window.bake(n,a,d)',[name,i*math.pi/2,dim])
  png.write_bytes(base64.b64decode(result.pop('img')))
  png.with_suffix('.json').write_text(json.dumps(result))
  print(name,i,dim,flush=True)
def render(fn):
 server=ThreadingHTTPServer(('127.0.0.1',0),Files)
 threading.Thread(target=server.serve_forever,daemon=True).start()
 try:
  with sync_playwright() as p:
   browser=p.chromium.launch(headless=True,channel='chrome')
   page=browser.new_page(viewport={'width':64,'height':64})
   page.on('pageerror',lambda e:print('page error:',e,flush=True))
   page.on('console',lambda m:print(m.type,m.text,flush=True) if m.type in ['error'] else None)
   page.goto('http://127.0.0.1:%d/'%server.server_port)
   page.wait_for_function('!!window.bake')
   fn(page)
   browser.close()
 finally:
  server.shutdown()
def bleed(img,leaf=True):
 a=np.asarray(img.getchannel('A')).astype(float)
 # Keep fine tips and fill texels adjacent to leaves, for the low mip levels at speed.
 if leaf:
  a=255*np.power(a/255,.78)

 from scipy.ndimage import distance_transform_edt
 raw=np.asarray(img.convert('RGB')).copy()
 gap=a<72
 dist,idx=distance_transform_edt(gap,return_indices=True)
 raw[gap]=raw[idx[0][gap],idx[1][gap]]
 raw[dist>4]=0
 rgb=Image.fromarray(raw)
 rgb.putalpha(Image.fromarray(np.where((a<12)&(dist<=4),12,a).astype('uint8')))
 return rgb
def compose():
 atlas=Image.new('RGBA',(2048,2048))
 dims={}
 for name,i,x,y,w,h in JOBS:
  dim=int(min(max(w,h)*1.8,1792))
  png=CACHE/(name+str(i)+'-'+str(dim)+'.png')
  meta=json.loads(png.with_suffix('.json').read_text())
  img=Image.open(png).convert('RGBA').resize((w-16,h-16),Image.Resampling.LANCZOS)
  img=bleed(img)
  atlas.paste(img,(x+8,y+8))
  dims[name+(str(i) if i else '')]=[x+8,y+8,w-16,h-16]+[round(meta[k],4) for k in ['w','h','cx','cy']]
 atlas.save(OUT/'canopy.webp',quality=92,method=5,alpha_quality=85)
 (OUT/'tiles.json').write_text(json.dumps(dims,indent=1))
if __name__=='__main__':
 render(draw)
 compose()
