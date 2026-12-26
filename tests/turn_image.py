"""Capture actual driver advisory with deterministic animation time. Do not use for timing."""
from pathlib import Path
import argparse,json,hashlib
from playwright.sync_api import sync_playwright
def digest(file):
    with file.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
p=argparse.ArgumentParser()
p.add_argument('out',type=Path)
p.add_argument('--game',required=True,type=Path)
p.add_argument('--label',default='tip')
opt=p.parse_args()
opt.out.mkdir(exist_ok=True,parents=True)
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome',headless=True,args=['--enable-gpu','--disable-renderer-backgrounding','--autoplay-policy=no-user-gesture-required'])
    pg=b.new_page(viewport=dict(width=1280,height=720),offline=True)
    errors=[]
    pg.on('pageerror',lambda e:errors.append(str(e)))
    pg.on('console',lambda e:errors.append(e.text[:180]) if e.type=='error' else None)
    pg.add_init_script("""(()=>{
        const raf=requestAnimationFrame.bind(window)
        let pause=false, count=0
        window.requestAnimationFrame=(cb)=>{
          if(pause)return 0
          return raf(t=>{
            if(pause)return
            cb(count++*1000/30)
            if(window.apex?.ready&&apex.info().s>=223){
              pause=true;window.captured=true
            }
          })
        }
    })()""")
    pg.goto(opt.game.resolve().as_uri()+'?qa=1&q=1',wait_until='domcontentloaded',timeout=120000)
    pg.wait_for_function('window.apex?.ready===true',polling=100,timeout=100000)
    pg.mouse.click(15,20)
    pg.evaluate('()=>{apex.climate(18,0);window.testing=apex.benchmark(16000,0,true,0)}')
    pg.wait_for_function('window.captured===true',polling=100,timeout=50000)
    info=pg.evaluate("""()=>{const o=document.querySelector('#bend'),r=o.getBoundingClientRect();
      return {...apex.info(),text:o.getAttribute('aria-label')||o.innerText,bounds:[r.x,r.y,r.width,r.height],visible:!o.hidden}
    }""")
    shot=opt.out/(opt.label+'.png')
    pg.screenshot(path=shot,timeout=20000)
    info.update(build=digest(opt.game),image=digest(shot),browser=b.version,errors=errors)
    assert info['visible'] and info['bounds'][2]>100 and info['kmh']>150 and info['text'] and not errors,info
    (opt.out/(opt.label+'.json')).write_text(json.dumps(info,ensure_ascii=False,indent=1),encoding='utf8')
    print(opt.label,info['s'],info['kmh'],info['text'].splitlines(),info['bounds'],flush=True)
    b.close()
