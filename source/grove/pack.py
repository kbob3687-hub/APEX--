import base64, json
import numpy as np
from PIL import Image
from bake import CACHE, OUT, bleed, render
def extract(page):
 for n in ['scots-pine','plane-tree','silver-birch','italian-cypress-mature']:
  data=page.evaluate('n=>window.extract(n)',n)
  for i,p in enumerate(data):
   fn=CACHE/(n+str(i)+'-m.png')
   fn.write_bytes(base64.b64decode(p.pop('img')))
   m=np.asarray(p['data'])
   print(i,p['name'],p['leaves'],len(p['idx']),m.min(0).round(2),m.max(0).round(2),flush=True)
  (CACHE/(n+'-geo.json')).write_text(json.dumps(data))
def pack():
 palette=Image.new('RGBA',(1024,1024))
 trees={}
 for n,t in enumerate(['scots-pine','plane-tree','silver-birch','italian-cypress-mature']):
  source=json.loads((CACHE/(t+'-geo.json')).read_text())
  vertices=[];tri=[]
  for i,p in enumerate(source):
   m=np.asarray(p['data'])
   leaves=p['leaves']
   if leaves:
    x,y,d=(n%2)*512,(n//2)*512,512
    if n==3:x,y,d=768,768,256
   else:
    x,y,d=512+(n%2)*256,512+(n//2)*256,256
    if n==3:x,y,d=512,512,256
    # The bark uses wrapped UVs in the original. Fit them to a single atlas cell.
    uv=m[:,6:8]
    uv-=uv.min(axis=0)
    uv/=np.maximum(uv.max(axis=0),1e-5)
   tex=Image.open(CACHE/(t+str(i)+'-m.png')).convert('RGBA')
   if leaves:tex=bleed(tex)
   # Cypress and pine share a bark tile.
   if n!=3 or leaves:palette.paste(tex.resize((d,d),Image.Resampling.LANCZOS),(x,y))
   m[:,6]=(x+1+m[:,6]*(d-2))/1024
   m[:,7]=1-(y+1+m[:,7]*(d-2))/1024
   m[:,:3]*=1024
   m[:,3:]*=30000
   tri.extend(np.asarray(p['idx'])+len(vertices))
   vertices.extend(m)
  def pack64(a,ty):return base64.b64encode(np.rint(np.array(a)).astype(ty).tobytes()).decode('ascii')
  trees[t]=[pack64(vertices,'<i2'),pack64(tri,'<u2')]
 palette.save(OUT/'branches.webp',quality=92,method=4)
 (OUT/'trees.json').write_text(json.dumps(trees))
if __name__=='__main__':
 if not (CACHE/'italian-cypress-mature-geo.json').exists():render(extract)
 pack()

