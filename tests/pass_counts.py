"""Inspect actual submitted work by framebuffer. Counts only; do not use timings here."""
import json, argparse
from pathlib import Path
from playwright.sync_api import sync_playwright
p=argparse.ArgumentParser()
root=Path(__file__).resolve().parent.parent
p.add_argument('out',type=Path)
p.add_argument('--a',type=Path,default=root.parent/'APEX3/APEX.html')
p.add_argument('--b',type=Path,default=root/'APEX.html')
args=p.parse_args()
args.out.mkdir(exist_ok=True,parents=True)
hook="""(()=>{
 const glp=WebGL2RenderingContext.prototype
 let w=0,h=0,off=false,rows=[],count=0
 const bind=glp.bindFramebuffer, vp=glp.viewport, raf=window.requestAnimationFrame
 glp.bindFramebuffer=function(t,f){if(t!==this.READ_FRAMEBUFFER)off=!!f;return bind.call(this,t,f)}
 glp.viewport=function(x,y,a,b){w=a;h=b;return vp.call(this,x,y,a,b)}
 for(const k of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){
   const fn=glp[k],instance=k.includes('Instanced')
   glp[k]=function(...a){
     if(window.tally){
       const n=(k.includes('Elements')?a[1]:a[2])*(instance?a[a.length-1]:1)/3
       const tag=off?w+'x'+h:'screen'
       let row=window.tally[tag]??(window.tally[tag]=[0,0,0,0])
       row[0]++;row[1]+=n;if(instance)row[2]+=n
       if(row[3]!==count){row[3]=count}
     }
     return fn.apply(this,a)
   }
 }
 window.requestAnimationFrame=cb=>raf.call(window,t=>{
   if(!window.tally)return cb(t)
   count++
   window.tally={};cb(t)
   if(window.tally.screen)rows.push(window.tally)
 })
 window.startPassTest=()=>{rows=[];window.tally={}}
 window.stopPassTest=()=>{window.tally=null;return rows}
})()"""
out={}
with sync_playwright() as pw:
 browser=pw.chromium.launch(channel='chrome',headless=True,args=['--enable-gpu','--autoplay-policy=no-user-gesture-required'])
 for name,f in [('A',args.a),('B',args.b)]:
    page=browser.new_page(viewport=dict(width=1280,height=720))
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.add_init_script(hook)
    page.goto(f.resolve().as_uri()+'?qa=1&q=1',wait_until='domcontentloaded',timeout=150000)
    page.wait_for_function('window.apex?.ready===true',timeout=150000)
    page.mouse.click(15,20)
    for case,h,r,s in [('flood',15,1,1350),('coast',18,0,50),('vault',18,0,5440)]:
        page.evaluate('([hr,r,s])=>{apex.climate(hr,r,0);apex.nav(0,s,0,0)}',[h,r,s])
        page.wait_for_timeout(800)
        rows=page.evaluate('async s=>{startPassTest();await apex.benchmark(3400,s,false,0);return stopPassTest()}',s)
        rows=rows[6:]
        assert rows and not errors,errors
        summary={}
        for key in sorted({k for row in rows for k in row}):
            batch=[row.get(key,[0,0,0]) for row in rows]
            avg=[round(sum(x[i] for x in batch)/len(batch),2) for i in range(3)]
            summary[key]=dict(draws=avg[0],triangles=avg[1],instanced=avg[2],
              active=sum(1 for x in batch if x[0]),frame_count=len(rows))
        out[name+'_'+case]=summary
        print(name,case,{k:round(v['triangles']) for k,v in summary.items()},flush=True)
        (args.out/'passes.json').write_text(json.dumps(out,indent=2),encoding='utf8')
    page.close()
 browser.close()

