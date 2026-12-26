"""Run with Python 3, Playwright and locally installed Chrome or Edge.
Screenshots and metrics go into the directory specified by --out.
"""
import argparse, json, pathlib, time, statistics, math, hashlib
from playwright.sync_api import sync_playwright
p = argparse.ArgumentParser()
p.add_argument('--out',type=pathlib.Path,required=True)
p.add_argument('--seconds',type=int,default=0)
p.add_argument('--start',type=int,default=0)
p.add_argument('--road',type=int,default=0)
p.add_argument('--hour',type=float,default=18)
p.add_argument('--rain',type=float,default=0)
p.add_argument('--quality',type=int,default=1)
p.add_argument('--height',type=int,default=720)
p.add_argument('--browser',default='chrome')
p.add_argument('--build',default='APEX.html')
p.add_argument('--no-audio',action='store_true')
p.add_argument('--lap',action='store_true')
a=p.parse_args()
dest=a.out.resolve();dest.mkdir(exist_ok=True,parents=True)
src=pathlib.Path(__file__).resolve().parent.parent
errors=[]
def log(*s):print(*s,flush=True)
def stats(samples):
    ds=sorted(row[0] for row in samples)
    if not ds:return {}
    n=len(ds)
    return dict(frames=n,fps=round(1000*n/sum(ds),2),p50=round(statistics.median(ds),1),
        p95=round(ds[math.ceil(n*.95)-1],1),p99=round(ds[math.ceil(n*.99)-1],1),worst=round(ds[-1],1),
        over50=len([d for d in ds if d>50.1]))
def shot(label):
    log(label,pg.evaluate("apex.info()"))
    pg.screenshot(path=dest/(label+'.jpg'),quality=95,timeout=25000)
def press(key,ms=100):
    pg.keyboard.press(key);pg.wait_for_timeout(ms)
def info():return pg.evaluate("apex.info()")
def check(cond):assert cond,info()
def on_console(m):
    if m.type=='error':errors.append(m.text[:1800]);log('ERROR',m.text[:1800])
def test_inputs():
    shot('menu')
    pg.locator('#settings').click();shot('options')
    pg.locator('.swatch').nth(1).click();pg.locator('#trans').select_option('1')
    pg.locator('#apply').click();pg.locator('#free').click();pg.wait_for_timeout(450)
    pg.keyboard.down('w');pg.wait_for_timeout(1900);press('e',300)
    check(info()['gear']==2)
    pg.keyboard.down('Shift');pg.wait_for_timeout(760);shot('boost')
    check(info()['nitro']<1)
    pg.keyboard.up('Shift');pg.keyboard.down('a');pg.keyboard.down('Space');pg.wait_for_timeout(350)
    shot('drift');pg.keyboard.up('Space');pg.keyboard.up('a');pg.keyboard.up('w')
    press('Escape');check(info()['state']=='pause')
    s=info()['s'];pg.wait_for_timeout(350);check(info()['s']==s)
    pg.locator('#tune').click();pg.locator('#trans').select_option('0');pg.locator('#apply').click()
    press('Escape');press('r')
    for i in range(5):
        press('c',280);shot('view'+str(i+1))
    pg.keyboard.down('b');pg.wait_for_timeout(350);shot('lookback');pg.keyboard.up('b')
    press('p',300);check(info()['state']=='photo');pg.mouse.move(400,400);pg.mouse.down()
    pg.mouse.move(600,450,steps=6);pg.mouse.up()
    with pg.expect_download(timeout=15000) as item:pg.locator('#save').click()
    item.value.save_as(dest/'photo.png')
    press('Escape');press('Escape');pg.locator('#home').click()
    pg.locator('#tour').click();pg.wait_for_timeout(2300);shot('tour')
    check(info()['mode']=='tour' and info()['kmh']>0)
    press('ArrowLeft');check(info()['mode']=='free')
    press('Escape');pg.locator('#home').click();press('t',800);shot('count')
    pg.keyboard.down('w');pg.wait_for_timeout(4500);shot('race');pg.keyboard.up('w')
    check(info()['mode']=='race' and info()['s']>0)
    press('r');check(info()['s']==0)
    press('Escape');pg.locator('#home').click();press('h');shot('guide');press('Escape')
    log('audio',pg.evaluate('apex.inspect().audio'))
    if not a.no_audio:check(pg.evaluate('apex.inspect().audio')=='running')
    log('Input suite passed')
with sync_playwright() as pw:
    b=pw.chromium.launch(channel=a.browser,headless=True,args=['--enable-gpu','--disable-renderer-backgrounding','--disable-background-timer-throttling','--autoplay-policy=no-user-gesture-required'])
    pg=b.new_page(viewport={'width':round(a.height*16/9),'height':a.height})
    pg.on('console',on_console);pg.on('pageerror',lambda e:errors.append(str(e)[:1400]))
    try:
        t=time.time()
        pg.goto((src/a.build).as_uri()+f'?qa=1&q={a.quality}',wait_until='domcontentloaded',timeout=100000)
        pg.wait_for_function('window.apex && apex.ready',timeout=100000)
        log(b.version,pg.evaluate('apex.gpu'),'ready in',round(time.time()-t,2))
        pg.wait_for_timeout(2000)
        if a.seconds or a.lap:
            pg.mouse.click(15,20)
            pg.evaluate('([h,r])=>apex.climate(h,r)',[a.hour,a.rain])
            r=pg.evaluate('([ms,s,lap,road])=>apex.benchmark(ms,s,lap,road)',[(a.seconds or 220)*1000,a.start,a.lap,a.road])
            r['version']=b.version
            r['sha256']=hashlib.sha256((src/a.build).read_bytes()).hexdigest()
            data=r.pop('samples')
            r['stats']=stats(data)
            r['zones']={z:stats([row for row in data if row[3]==z]) for z in sorted({row[3] for row in data})}
            r['errors']=errors
            log(r)
            (dest/'result.json').write_text(json.dumps(r,indent=2),encoding='utf8')
            with (dest/'frames.csv').open('w',encoding='utf8') as f:
                f.write('frame_ms,s_m,speed_mps,zone,triangles\n')
                for t,s,v,z,k in data:f.write(f'{t:.3f},{s:.3f},{v:.3f},{z},{k}\n')
            if a.lap:
                shot('finish');check(r['state']=='finish');check(pg.evaluate('!!JSON.parse(localStorage.getItem(\"apex.vela.4\")||localStorage.getItem(\"apex.vela.4.hd\")||localStorage.getItem(\"apex.vela.3\")||localStorage.getItem(\"apex.vela.3.hd\")).best'))
        else:test_inputs()
        assert not errors,errors[:2]
    except Exception:
        log(errors[:3])
        shot('failure') if pg.evaluate('!!window.apex') else None
        raise
    finally:b.close()

