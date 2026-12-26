"""Check precomputed samples and original real-time generation are byte-identical."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json, argparse
root=Path(__file__).resolve().parent.parent
p=argparse.ArgumentParser()
p.add_argument('out',type=Path)
p.add_argument('--reference',type=Path,default=root.parent/'APEX3/src/audio.js')
args=p.parse_args()
args.out.mkdir(exist_ok=True,parents=True)
result=[]
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chrome',headless=True,args=['--autoplay-policy=no-user-gesture-required'])
    page=browser.new_page()
    page.goto((root/'src/index.html').as_uri())
    for name,path in [('A',args.reference),('B',root/'src/audio.js')]:
        js=path.read_text(encoding='utf8').replace('export class','class')
        data=page.evaluate("""async()=>{"""+js+"""
        const checks=[]
        for(const sr of [48000,44100]){
          const t0=performance.now()
          const engine=new MotorAudio()
          const c=new OfflineAudioContext(2,sr,sr),bufs=[]
          if(engine.prepare)engine.prepare(c)
          const t1=performance.now()
          const f=c.createBufferSource
          c.createBufferSource=function(){const o=f.call(this);bufs.push(o);return o}
          engine._init(c)
          const t2=performance.now()
          const buffers=bufs.map(o=>o.buffer).concat([engine._shiftSound,engine._crashSound])
          const sig=[]
          for (const b of buffers){
             for(let ch=0;ch<b.numberOfChannels;ch++){
              const h=await crypto.subtle.digest('SHA-256',b.getChannelData(ch))
              sig.push(Array.from(new Uint8Array(h),x=>x.toString(16).padStart(2,'0')).join(''))
             }
          }
          checks.push({sr,sig,preloadMs:t1-t0,startMs:t2-t1})
        }
        return checks}""")
        print(name,[(s['sr'],s['preloadMs'],s['startMs'],len(s['sig'])) for s in data],flush=True)
        result.append(data)
    browser.close()
for a,b in zip(*result):
    assert len(a['sig'])==10 and a['sig']==b['sig']
(args.out/'parity.json').write_text(json.dumps(result,indent=1),encoding='utf8')

