"""Headless Chrome input, junction, audio mixer and rendered drift regression."""
from pathlib import Path
import json, argparse
from playwright.sync_api import sync_playwright
p=argparse.ArgumentParser()
p.add_argument('--out',required=True,type=Path)
p.add_argument('--browser',default='chrome')
a=p.parse_args()
out=a.out.resolve();out.mkdir(parents=True,exist_ok=True)
src=Path(__file__).resolve().parent.parent
errors=[]
with sync_playwright() as pw:
 b=pw.chromium.launch(channel=a.browser,headless=True,args=['--enable-gpu','--disable-renderer-backgrounding','--autoplay-policy=no-user-gesture-required'])
 g=b.new_page(viewport={'width':1280,'height':720})
 def error(e):
  errors.append(str(e)[:900]);print('ERROR',errors[-1],flush=True)
 g.on('pageerror',error);g.on('console',lambda m:error(m.text) if m.type=='error' else None)
 g.goto((src/'APEX.html').as_uri()+'?qa=1&q=1',timeout=75000,wait_until='domcontentloaded')
 g.wait_for_function('window.apex?.ready',timeout=60000)
 def key(k):g.keyboard.press(k)
 def info():return g.evaluate('apex.info()')
 def shot(name):
  g.wait_for_timeout(270)
  g.screenshot(path=out/(name+'.jpg'),quality=96)
 report={'browser':b.version,'gpu':g.evaluate('apex.gpu')}
 g.locator('#settings').click()
 for k,v in zip(['engine','tyres','ambient','rain','fx'],[72,42,30,65,29]):g.locator('#'+k).fill(str(v))
 shot('mix')
 g.locator('#apply').click()
 assert g.evaluate('JSON.parse(localStorage.getItem("apex.vela.3")).engine==.72')
 key('m');shot('atlas');key('2');assert info()['s']==836
 key('z');g.keyboard.down('w')
 g.wait_for_function('apex.info().s>937',timeout=16000)
 shot('fork')
 g.wait_for_function('apex.info().road==1',timeout=12000)
 g.keyboard.up('w');shot('port')
 assert g.evaluate('apex.inspect().drive.hit==0')
 report['junction']=info()
 key('r');key('u');assert info()['dir']==-1
 key('u');key('t');key('v');key('v');key('l')
 g.wait_for_timeout(3000)
 assert info()['hour']==22 and info()['wet']>.5,info()
 key('m');key('5');shot('marina')
 assert info()['road']==4
 report['night']=info()
 key('m');key('3')
 assert info()['road']==0 and info()['s']==1370
 for wet in [False,True]:
  k='wet' if wet else 'dry'
  g.evaluate('rain=>{apex.climate(18,rain);apex.nav(0,1370,0,0)}',int(wet))
  parts=[[[300,'W'],[22,'WD!'],[38,'WD']],[[90,'W'],[24,'WA'],[270 if wet else 168,'W'],[22,'WA!'],[36,'WA']],[[216,'W'],[42,'WD'],[150,'W'],[144,'']]]
  rows=[]
  for i,part in enumerate(parts):
   rows+=g.evaluate('seq=>apex.replay(seq,4)',part)
   if i!=2:shot(k+str(i+1))
  result=dict(steps=len(rows),sliding=round(sum(abs(x[3])>=10 for x in rows)/120,3),
              peakRight=round(max(x[3] for x in rows),2),peakLeft=round(min(x[3] for x in rows),2),
              maxOffset=round(max(abs(x[1]) for x in rows),2),impact=max(x[4] for x in rows))
  print(k,result,flush=True)
  with (out/(k+'-slip.csv')).open('w') as f:
   f.write('s_m,x_m,speed_mps,slip_deg,hit\n')
   for line in rows:f.write(','.join(f'{v:.5f}' for v in line)+'\n')
  assert result['sliding']>=5 and result['peakRight']>15 and result['peakLeft']<-15 and result['impact']==0
  report[k]=result
 report['errors']=errors
 assert not errors
 (out/'explore.json').write_text(json.dumps(report,indent=2))
 print(report,flush=True)
 b.close()

