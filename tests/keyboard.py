"""Unscripted-frame-rate Playwright key events on the first practice bend."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import argparse,json
p=argparse.ArgumentParser()
p.add_argument('--out',required=True,type=Path)
a=p.parse_args()
out=a.out.resolve()
out.mkdir(parents=True,exist_ok=True)
game=Path(__file__).resolve().parent.parent/'APEX.html'
with sync_playwright() as pw:
 browser=pw.chromium.launch(channel='chrome',headless=True,args=['--enable-gpu','--disable-renderer-backgrounding'])
 pg=browser.new_page(viewport={'width':1280,'height':720})
 errors=[]
 pg.on('pageerror',lambda e:errors.append(str(e)))
 pg.goto(game.as_uri()+'?qa=1&q=1',timeout=60000)
 pg.wait_for_function('window.apex?.ready',timeout=60000)
 key=pg.keyboard
 key.press('m');key.press('3')
 pg.wait_for_timeout(1700)
 assert pg.evaluate('apex.info().s===1370')
 pg.evaluate("""()=>{
 window.framesLog=[];let t=performance.now();
 function sample(){
   const a=apex.inspect().drive;
   window.framesLog.push([Math.round(performance.now()-t),a.s,a.speed*3.6,a.slipAngle*180/Math.PI,a.x,a.hit])
   if(window.framesLog.length<650) requestAnimationFrame(sample)
 }
 sample()
 }""")
 key.down('w')
 pg.wait_for_function('apex.info().kmh>=93',timeout=9000)
 key.down('d');key.down('Space')
 pg.wait_for_timeout(162);key.up('Space')
 pg.wait_for_timeout(225);key.up('d')
 pg.wait_for_timeout(400)
 def snap():return pg.evaluate('framesLog.at(-1)')
 before=snap()
 key.down('a');pg.wait_for_timeout(400);key.up('a')
 after=snap()
 key.up('w');pg.wait_for_timeout(480)
 rows=pg.evaluate('framesLog.slice()')
 off=snap()
 key.press('x');pg.wait_for_timeout(300)
 reset=pg.evaluate('apex.info()')
 report={'columns':['wall_ms','s','kmh','angle_deg','offset_m','hit'],'beforeCounter':before,'afterCounter':after,
         'afterLift':off,'peak':max(a[3] for a in rows),'hit':max(a[5] for a in rows),'reset':reset,'errors':errors}
 print(report,flush=True)
 (out/'keyboard.json').write_text(json.dumps(dict(**report,frames=rows),indent=1))
 browser.close()
 assert not errors and report['peak']>=12 and abs(before[3])>abs(after[3]) and not report['hit']
 assert reset['s']==1370 and reset['kmh']==0

