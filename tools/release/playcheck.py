"""Run the actual unmodified file URL offline with desktop Chrome."""
import hashlib, io, time, json, os, sys
from pathlib import Path
from PIL import Image, ImageStat, ImageChops
from playwright.sync_api import sync_playwright
def play(file,out):
    out.mkdir(exist_ok=True,parents=True)
    fuji=file.name.startswith('Fuji')
    with sync_playwright() as p:
        args=['--enable-gpu']
        if os.environ.get('GITHUB_ACTIONS')=='true':
            args+=['--use-angle=swiftshader','--enable-unsafe-swiftshader']
        b=p.chromium.launch(channel='chrome',headless=True,args=args)
        try:
            page=b.new_page(viewport={'width':1280,'height':720},offline=True)
            errors=[]
            page.on('pageerror',lambda e:errors.append(str(e)[:180]))
            page.on('console',lambda m:errors.append(m.text[:180]) if m.type=='error' else None)
            page.on('request',lambda r:errors.append('network') if r.url.startswith(('http:','https:')) else None)
            page.set_default_timeout(120000)
            t=time.monotonic()
            page.goto(file.resolve().as_uri())
            start=page.locator('#start' if fuji else '#free')
            start.wait_for(state='visible')
            page.locator('#load').wait_for(state='hidden')
            page.wait_for_timeout(850)
            def shot(name):
                a=page.screenshot(path=out/(name+'.png'))
                im=Image.open(io.BytesIO(a)).convert('RGB')
                if min(ImageStat.Stat(im).stddev)<5:raise RuntimeError('blank screen')
                return im
            shot('menu')
            start.click()
            if fuji:page.locator('#speed').wait_for(state='visible')
            page.wait_for_timeout(900)
            parked=shot('parked')
            page.keyboard.down('w')
            try:
                page.wait_for_timeout(2750)
                if fuji:
                    # Software rendering can take seconds per frame. Require actual movement.
                    page.wait_for_function(
                        "() => Number(document.querySelector('#speed').textContent) >= 10",
                        polling='raf',timeout=180000)
                speed=page.locator('#speed').inner_text() if fuji else None
                driving=shot('drive')
            finally:
                page.keyboard.up('w')
            change=sum(ImageStat.Stat(ImageChops.difference(parked,driving).crop((180,130,1100,550))).mean)/3
            if change<1 or fuji and int(speed)<1:raise RuntimeError(('no driving',change,speed))
            if fuji:
                # The game rejects P while moving. R resets to the road in park.
                page.keyboard.press('r')
                page.wait_for_function("""() =>
                    document.querySelector('#gear').textContent === 'P' &&
                    Number(document.querySelector('#speed').textContent) <= 1
                """, polling='raf')
            page.keyboard.press('p')
            page.wait_for_timeout(800)
            if fuji:
                page.locator('body[data-screen="photo"] #landShot').click()
                page.locator('#landShot[aria-pressed="true"]').wait_for(state='visible')
            else:page.keyboard.press('h')
            page.wait_for_timeout(720)
            photo=shot('view')
            if ImageChops.difference(photo,driving).getbbox() is None:raise RuntimeError('frozen display')
            if errors:raise RuntimeError(errors[:3])
            with file.open('rb') as f:d=hashlib.file_digest(f,'sha256').hexdigest()
            result=dict(file=file.name,sha256=d,chrome=b.version,offline=True,change=round(change,2),kmh=speed,seconds=round(time.monotonic()-t,1),errors=errors)
            (out/'play.json').write_text(json.dumps(result,indent=2),encoding='utf8')
            print(out.name,result,flush=True)
        finally:b.close()
if __name__=='__main__':play(Path(sys.argv[1]),Path(sys.argv[2]))
