"""Profile the rendering call at which the vault first enters the main view.
Wall time includes browser / driver waits. This is not a GPU timing query.
Use two fresh local Chrome processes and avoid modifying the editable project.
"""
import argparse,json,os,shutil,subprocess,tempfile,time
from pathlib import Path
root=Path(__file__).resolve().parents[1]
variants=root/'tests/turn-variants'

def build(folder,preload):
    gallery=root/'src/gallery.js' if preload else variants/'gallery.js'
    shutil.copyfile(gallery,folder/'src/gallery.js')
    code=(root/'src/main.js').read_text(encoding='utf8')
    at=code.index("  $('progress').textContent = '预热")
    hook=(variants/('gallery-warm.js' if preload else 'gallery-cold.js')).read_text(encoding='utf8')
    (folder/'src/main.js').write_text(code[:at]+hook+code[at:],encoding='utf8')
    subprocess.run(['node','build.mjs'],cwd=folder,env={**os.environ,'GOMEMLIMIT':'1100MiB','GOMAXPROCS':'2'},check=True)

def run(folder,preload,file,browser):
    from playwright.sync_api import sync_playwright
    with sync_playwright() as pw:
        b=pw.chromium.launch(channel=browser,headless=True,args=['--enable-gpu','--disable-renderer-backgrounding','--disable-background-timer-throttling','--autoplay-policy=no-user-gesture-required'])
        page=b.new_page(viewport=dict(width=1280,height=720),offline=True)
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('console',lambda m:errors.append(m.text[:250]) if m.type=='error' else None)
        page.goto((folder/'APEX.html').as_uri()+'?qa=1&q=1',wait_until='domcontentloaded',timeout=120000)
        page.wait_for_function('window.apex?.ready',timeout=120000)
        page.wait_for_timeout(1500)
        page.mouse.click(15,20)
        page.evaluate('apex.climate(18,0)')
        r=page.evaluate('apex.benchmark(56500,0,true,0)')
        data=page.evaluate('window.traceCosts')
        out=dict(run=r,events=data,errors=errors)
        if preload:out['warm']=page.evaluate('window.galleryEvents')
        file.write_text(json.dumps(out,indent=1),encoding='utf8')
        b.close()
        assert not errors,errors
        assert r['s']>2380,'Vehicle did not reach 2380 m during the sample'
        events=[x[:3] for x in data if 'Cycles gallery' in x[3] and x[1]!='draw']
        print(file.name,'gallery events',events)
        print('Worst 2290–2370 m',max(x[0] for x in r['samples'] if 2290<=x[1]<=2370))

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('out',type=Path)
    parser.add_argument('--browser',default='chrome')
    parser.add_argument('--build-only',action='store_true')
    opt=parser.parse_args()
    dest=opt.out.resolve()
    if any(dest==d or d in dest.parents for d in (root/'src',root/'tests',root/'assets',root/'node_modules')):
        raise ValueError('Choose an empty output directory outside the sources')
    dest.mkdir(exist_ok=True,parents=True)
    if any(dest.iterdir()):raise ValueError('Output folder must be empty')
    with tempfile.TemporaryDirectory(dir=dest,prefix='local-') as tmp:
        folder=Path(tmp)
        for n in ('package.json','package-lock.json','build.mjs'):shutil.copyfile(root/n,folder/n)
        for n in ('assets','src','node_modules'):shutil.copytree(root/n,folder/n)
        for yes,label in [(False,'before'),(True,'after')]:
            build(folder,yes)
            if opt.build_only:shutil.copyfile(folder/'APEX.html',dest/(label+'.html'))
            else:run(folder,yes,dest/(label+'.json'),opt.browser)
if __name__=='__main__':main()
