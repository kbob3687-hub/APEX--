"""On/off WebGL query pairs on adjacent frames of the same offline scene.
The 16-frame sequence balances phase for passes at half and quarter rate.
Draw, GPU and JS callback measurements are diagnostics, never player FPS.
"""
from coast_run import Run
from statistics import median
def opts(p):
    p.add_argument('--switch',default='cells')
    p.add_argument('--cycles',default=14,type=int)
    p.add_argument('--short',action='store_true')

class PairedRun(Run):
    preload="""(()=>{
      const raf=window.requestAnimationFrame.bind(window)
      let active=false,e,gl,d,seq,queue,rows,cursor,key
      function poll(){
        if(gl.getParameter(e.GPU_DISJOINT_EXT))d=true
        while(queue.length&&gl.getQueryParameter(queue[0][0],gl.QUERY_RESULT_AVAILABLE)){
          const [q,row]=queue.shift()
          row[1]=gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6
          rows.push(row)
          gl.deleteQuery(q)
        }
      }
      window.requestAnimationFrame=cb=>raf(t=>{
        if(!active||cursor>=seq.length)return cb(t)
        const mode=seq[cursor]
        apex.meters({[key]:!!mode})
        const q=gl.createQuery()
        gl.beginQuery(e.TIME_ELAPSED_EXT,q)
        const start=performance.now()
        try{return cb(t)}
        finally {
          const cost=performance.now()-start
          gl.endQuery(e.TIME_ELAPSED_EXT)
          if(cost<.05)gl.deleteQuery(q)
          else{
            const a=apex.info()
            queue.push([q,[mode,0,cost,a.tris,a.draws]])
            cursor++
          }
        }
      })
      window.pairs=([k,count])=>new Promise((resolve,reject)=>{
        gl=document.getElementById('game').getContext('webgl2')
        e=gl.getExtension('EXT_disjoint_timer_query_webgl2')
        if(!e)return reject('This browser has no GPU timers')
        key=k
        seq=Array.from({length:count},()=>[1,0,0,1,0,1,1,0,0,1,1,0,1,0,0,1]).flat()
        if(k==='schedule')seq=Array.from({length:count},(_,i)=>i%2===0?[...Array(8).fill(1),...Array(8).fill(0)]:[...Array(8).fill(0),...Array(8).fill(1)]).flat()
        queue=[];rows=[];cursor=0;d=false;active=true
        gl.getParameter(e.GPU_DISJOINT_EXT)
        const begin=performance.now()
        function check(){
          poll()
          if(d||performance.now()-begin>46000){
            active=false
            return reject('Disjoint or stalled GPU timer')
          }
          if(cursor<seq.length||queue.length)raf(check)
          else{
            active=false
            apex.meters({[key]:true})
            resolve(rows)
          }
        }
        raf(check)
      })
    })()"""

with PairedRun('GPU 相邻帧比较',opts) as r:
    key=r.a.switch
    assert r.js('k=>k in apex.meters({})',key),key
    r.k.press('Enter')
    r.js('apex.density(0)')
    r.wait(440)
    for name,road,s,t,rain in [('pines',0,1588,18,0),('forestExit',0,1930,18,0),
                   ('spray',0,1588,22,1),('city',4,360,22,1),('uphill',2,111,18,0),
                   ('coast',0,175,18,0)]:
        r.pose(road,s,5,2.51,t,rain,settle=1210)
        table=r.js('args=>pairs(args)',[key,r.a.cycles])
        assert len(table)==16*r.a.cycles and all(q[1]>0 for q in table)
        def values(x,col,mode):
            return [row[col] for row in x if row[0]==mode]
        stats={}
        for col,title in enumerate(['gpu','callback','triangles','draws'],1):
            off,on=[round(median(values(table,col,m)),3) for m in [0,1]]
            blocks=[table[i:i+16] for i in range(0,len(table),16)]
            ratio=[100*(sum(values(b,col,1))/sum(values(b,col,0))-1) for b in blocks]
            stats[title]=[off,on,round(median(ratio),2)]
        print(name,stats,flush=True)
        r.save(name+'.json',dict(columns=[key,'gpu_ms','callback_ms','triangles','draws'],rows=table))
        r.results.setdefault('paired',{})[name]=stats
        if key=='schedule':r.results['updates']=r.js('apex.sunUpdates()')
        r.report()
        if r.a.short and name=='forestExit':break
    assert not r.js('apex.depth().error')
