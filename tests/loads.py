"""Measure cost at the same city pose. Reduced/suppressed passes are diagnostics, never player FPS."""
from coast_run import Run
def config(p):p.add_argument('--short',action='store_true')
with Run('驱动诊断',config) as r:
    r.k.press('Enter')
    r.wait(590)
    r.js("""()=>{
      apex.climate(20.37,1)
      apex.street(428.18,-170.4,Math.PI/2,5)
      const gl=document.getElementById('game').getContext('webgl2')
      const modes=['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']
      const old={}
      for(const key of modes)old[key]=gl[key]
      // Use the actual Chrome WebGL context without modifying the application.
      window.maskDraw=(state)=>{
        for(const key of modes)gl[key]=state===1?()=>{}:state===2?function(...args){
          if(args[key.startsWith('drawElements')?1:2]<4200)old[key].apply(this,args)
        }:old[key]
      }
    }""")
    print('WebGL',r.js("""()=>{let g=document.getElementById('game').getContext('webgl2');return [g.getParameter(g.SAMPLES),g.getContextAttributes()]}"""),flush=True)
    def take(tag):
        r.wait(760)
        r.time(tag,3300 if r.a.short else 5600)
    r.wait(1480)
    take('player')
    r.js('apex.meters({mirror:false,wetMirror:false})')
    take('primary')
    r.js('maskDraw(1)')
    take('cpu')
    r.js('maskDraw(0)')
    r.p.set_viewport_size(dict(width=640,height=360))
    take('quarterPixels')
    r.p.set_viewport_size(dict(width=1280,height=720))
    r.js('maskDraw(2)')
    take('smallBatches')
    r.js('maskDraw(0)')
    r.js('apex.climate(20.37,0)')
    take('dry')
    r.js('apex.climate(20.37,1)')
    r.k.press('1')
    take('chase')
    r.k.press('1')
    r.js('apex.meters({mirror:true,wetMirror:true})')
    take('repeat')
    r.shot('restored',360)
