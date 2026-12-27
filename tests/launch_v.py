"""Exercise the Windows CMD dispatch, then open its exact URL in a fresh offline browser.

The files we inspect are the two project launchers from a trusted local checkout.
The temporary CMD only echoes its selection. No interactive window, security setting
or regular browser profile is required or touched.
"""
import argparse, hashlib, json, os, subprocess, tempfile, time
from pathlib import Path
from playwright.sync_api import sync_playwright
from album_v import digest, put

def resolve_player(product, launch, game, temp):
    text=(product/launch).read_text(encoding='ascii')
    branch='start "" "%%~B" --start-maximized --new-window "%PAGE%"'
    fallback='start "" "%GAME%"'
    token='%~dp0'+game
    assert text.count(branch)==text.count(fallback)==text.count(token)==1
    source=text.replace(branch,'echo SELECTED="%%~B"\n  echo URI="%PAGE%"')
    source=source.replace(fallback,'echo DEFAULT="%GAME%"')
    # Resolve exactly like the normal launcher under a folder with CJK text and a space.
    (temp/game).touch()
    (temp/'dry.cmd').write_text('@chcp 65001>nul\n'+source,encoding='utf8')
    out=subprocess.run(['cmd.exe','/d','/c','dry.cmd'],cwd=temp,check=True,
                       stdin=subprocess.DEVNULL,capture_output=True,timeout=12)
    fields=dict(line.strip().split('=',1) for line in out.stdout.decode('utf8').splitlines() if '=' in line)
    if 'DEFAULT' in fields:
        assert Path(fields['DEFAULT'].strip('"'))==temp/game
        raise SystemExit('Default shell fallback found. Chrome or Edge required for automated drive.')
    spec=fields['URI'].strip('"')
    exe=Path(fields['SELECTED'].strip('"'))
    assert spec=='file:///'+(temp/game).as_posix(),spec
    assert exe.is_file() and exe.name in ('chrome.exe','msedge.exe')
    return exe,spec.replace(temp.as_posix(),product.as_posix())

def drive(pw,product,out,game,exe,spec):
    issues=[]
    start=time.perf_counter()
    browser=pw.chromium.launch(executable_path=exe,headless=True,args=['--enable-gpu'])
    try:
        page=browser.new_page(viewport={'width':1280,'height':720},offline=True)
        page.on('pageerror',lambda e:issues.append(str(e)))
        page.on('console',lambda msg:issues.append(msg.text[:200]) if msg.type=='error' else None)
        page.on('request',lambda req:issues.append(req.url[:160]) if req.url.startswith(('http:','https:')) else None)
        page.goto(spec,wait_until='domcontentloaded',timeout=190000)
        page.wait_for_selector('#load',state='hidden',timeout=160000)
        page.wait_for_selector('#free',timeout=45000)
        assert not page.evaluate('!!window.apex || !!location.search')
        ready=round(time.perf_counter()-start,2)
        page.locator('#free').click()
        def digits():
            return hashlib.sha256(bytes(page.locator('#meter').evaluate(
                "el=>Array.from(el.getContext('2d').getImageData(230,166,201,79).data)"))).hexdigest()
        page.wait_for_timeout(720)
        initial=digits()
        page.keyboard.down('w')
        page.wait_for_timeout(2800)
        page.keyboard.up('w')
        page.wait_for_selector('#meter',state='visible')
        label=game.split('.')[0]
        png=out/(label+'.png')
        page.screenshot(path=png)
        place=page.locator('#section').inner_text().strip()
        speed=digits()
        print(label,exe.name,browser.version,ready,place,speed[:10],flush=True)
        assert not issues,issues
        assert place and speed!=initial
        put(out/(label+'.json'),dict(app=game,browser=exe.name,version=browser.version,
            sha256=digest(product/game),png=digest(png),seconds=ready,place=place,digits=[initial,speed],issues=issues))
    finally:
        browser.close()

if __name__=='__main__':
    if os.name!='nt' or not __debug__:raise SystemExit('Use Windows Python without -O')
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('out',type=Path)
    p.add_argument('--product',type=Path,default=Path(__file__).resolve().parents[1])
    p.add_argument('--standard-only',action='store_true')
    a=p.parse_args()
    product=a.product.resolve()
    a.out.mkdir(exist_ok=True,parents=True)
    games=[('启动 APEX.cmd','APEX.html')]
    if not a.standard_only:games.append(('启动 APEX 4K.cmd','APEX-4K.html'))
    with sync_playwright() as pw:
        for launch,game in games:
            assert (product/game).is_file()
            with tempfile.TemporaryDirectory(prefix='山海 旅途 ',dir=a.out.resolve()) as tmp:
                exe,spec=resolve_player(product,launch,game,Path(tmp))
            drive(pw,product,a.out,game,exe,spec)
