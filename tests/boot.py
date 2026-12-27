"""Offline Chrome traces for cold game startup. Only observes clock and DOM."""
from pathlib import Path
import argparse,json,time,hashlib
from playwright.sync_api import sync_playwright
p=argparse.ArgumentParser()
p.add_argument('out',type=Path)
p.add_argument('--build',type=Path,default=Path('APEX.html'))
p.add_argument('--browser',default='chrome')
p.add_argument('--capture',action='store_true')
a=p.parse_args()
a.out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
    b=pw.chromium.launch(channel=a.browser,headless=True,args=['--enable-gpu','--disable-renderer-backgrounding'])
    try:
        g=b.new_page(viewport={'width':1280,'height':720},offline=True)
        errors=[]
        g.on('pageerror',lambda e:errors.append(str(e)))
        g.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
        g.on('request',lambda request:errors.append(request.url) if request.url.startswith(('http:','https:')) else None)
        g.add_init_script("""(()=>{
          const t=()=>Math.round(performance.now()),state=window.stat={stages:[],blocking:[]}
          new PerformanceObserver(list=>{for(const item of list.getEntries()){
            if(item.duration>105)state.blocking.push([Math.round(item.startTime),Math.round(item.duration)])
          }}).observe({entryTypes:['longtask']})
          const stages=new MutationObserver(()=>{
            const label=document.getElementById('progress')?.textContent
            if(label&&label!==state.last){state.stages.push([t(),label]);state.last=label}
            if(!state.end&&document.getElementById('load')?.style.display==='none'){state.end=t();stages.disconnect()}
          })
          stages.observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['style']})
        })()""")
        start=time.monotonic()
        g.goto(a.build.absolute().as_uri(),wait_until='commit',timeout=165000)
        if a.capture:
            g.wait_for_selector('#progress',timeout=90000)
            g.wait_for_timeout(1500)
            g.screenshot(path=a.out/'boot.png',timeout=85000)
        g.wait_for_function("window.stat?.end||document.getElementById('progress')?.textContent.includes('失败')",timeout=165000)
        elapsed=time.monotonic()-start
        g.wait_for_timeout(590)
        g.screenshot(path=a.out/'menu.png')
        data=g.evaluate("""()=>({...window.stat,timeline:performance.getEntriesByType('mark').map(k=>[Math.round(k.startTime),k.name]),
            paint:performance.getEntriesByType('paint').map(k=>[Math.round(k.startTime),k.name]),
            menu:!!document.querySelector('#free')?.getClientRects().length, qa:!!window.apex})""")
        with a.build.open('rb') as f:data['sha256']=hashlib.file_digest(f,'sha256').hexdigest()
        data.update(errors=errors,version=b.version,elapsed=round(elapsed,2))
        (a.out/'result.json').write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf8')
        print(data,flush=True)
        assert data['end']>0 and data['menu'] and not data['qa']
        assert not errors,errors
    finally:b.close()
