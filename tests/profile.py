"""Offline WebGL drawing cost probe. Synchronised timings include the readback stall."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json,sys,statistics
root=Path(__file__).resolve().parent.parent
path=Path(sys.argv[1]).resolve() if len(sys.argv)>1 else root/'APEX.html'
dest=Path(sys.argv[2]) if len(sys.argv)>2 else Path('probe')
dest.mkdir(exist_ok=True,parents=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome',headless=True,args=['--enable-gpu'])
 g=b.new_page(viewport={'width':1280,'height':720})
 g.on('pageerror',lambda e: print(e,flush=True))
 g.add_init_script("""(()=>{
 const raf=window.requestAnimationFrame, glp=WebGL2RenderingContext.prototype;
 let off=false,gl,count=0,ins=0,sh=0,main=0;
 const bind=glp.bindFramebuffer; glp.bindFramebuffer=function(t,f){if(t!==this.READ_FRAMEBUFFER)off=!!f;return bind.call(this,t,f)};
 for(const k of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){
 const fn=glp[k],instance=k.includes('Instanced');
 glp[k]=function(...a){gl=this;if(window.probe){
 const n=(k.includes('Elements')?a[1]:a[2])*(instance?a[a.length-1]:1)/3;
 if(off) sh+=n;else main+=n;if(instance)ins+=n;
 if((off&&probe.mode==='shadow')||(instance&&probe.mode==='instances')||(probe.mode==='all'))return;
 count++;
 }return fn.apply(this,a)}
 }
 const buf=new Uint8Array(4)
 window.requestAnimationFrame=cb=>raf.call(window,t=>{
 if(!window.probe||!gl||cb.name===''&&false)return cb(t)
 count=ins=sh=main=0
 let a=performance.now();cb(t);let cpu=performance.now()-a;
 if(!main)return;
 gl.readPixels(20,20,1,1,gl.RGBA,gl.UNSIGNED_BYTE,buf);
 let dt=performance.now()-a;
 probe.rows.push([dt,cpu,count,ins,sh,main])
 })
 })()""")
 g.goto(path.as_uri()+'?qa=1&q=1',wait_until='domcontentloaded')
 g.wait_for_function('window.apex?.ready',timeout=70000)
 result={'gpu':g.evaluate('apex.gpu')}
 for s in [55,1360,3430]:
  g.evaluate('s=>apex.pose(s)',s);g.wait_for_timeout(1500)
  g.screenshot(path=dest/f'{s}.jpg',quality=91)
  for mode in ['full','shadow','instances','all','full2']:
   g.evaluate('mode=>window.probe={mode,rows:[]}',mode)
   g.wait_for_function('probe.rows.length>=58',polling=80)
   rows=g.evaluate('probe.rows.slice(12)');g.evaluate('window.probe=null')
   result[f'{s}_{mode}']=[round(statistics.median(x),3) for x in zip(*rows)]
   print(s,mode,result[f'{s}_{mode}'],flush=True)
  (dest/'profile.json').write_text(json.dumps(result,indent=2))
 b.close()
