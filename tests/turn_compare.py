"""Measure first paint of the first turn advisory in new local Chrome processes."""
import argparse,hashlib,json,math,time
from pathlib import Path
def digest(f):
    with f.open('rb') as s:return hashlib.file_digest(s,'sha256').hexdigest()
def stats(frames):
    dt=sorted(a[0] for a in frames)
    return dict(frames=len(dt),fps=round(len(dt)*1000/sum(dt),2),p95=round(dt[math.ceil(len(dt)*.95)-1],2),max=round(dt[-1],2),worstAt=round(max(frames)[1],2),over50=sum(x>50.1 for x in dt))
def main():
    from playwright.sync_api import sync_playwright
    p=argparse.ArgumentParser()
    p.add_argument('out',type=Path)
    p.add_argument('--original',type=Path,required=True)
    p.add_argument('--text',type=Path,required=True)
    p.add_argument('--canvas',type=Path,required=True)
    p.add_argument('--order',default='ABCCBA')
    p.add_argument('--browser',default='chrome')
    opt=p.parse_args()
    opt.out.mkdir(parents=True,exist_ok=True)
    files=dict(A=opt.original.resolve(),B=opt.text.resolve(),C=opt.canvas.resolve())
    keys={k:digest(f) for k,f in files.items()}
    summary=dict(hashes=keys,sequence=opt.order,runs=[])
    errors=[]
    with sync_playwright() as pw:
        for i,variant in enumerate(opt.order):
            f=files[variant]
            assert digest(f)==keys[variant]
            b=pw.chromium.launch(channel=opt.browser,headless=True,args=['--enable-gpu','--disable-renderer-backgrounding','--disable-background-timer-throttling','--autoplay-policy=no-user-gesture-required'])
            pg=b.new_page(viewport=dict(width=1280,height=720),offline=True)
            pg.on('pageerror',lambda error:errors.append(str(error)))
            pg.on('console',lambda e:errors.append(e.text[:180]) if e.type=='error' else None)
            start=time.perf_counter()
            pg.goto(f.as_uri()+'?qa=1&q=1',wait_until='domcontentloaded',timeout=100000)
            pg.wait_for_function('window.apex?.ready',timeout=120000)
            ready=round(time.perf_counter()-start,2)
            pg.wait_for_timeout(1200)
            pg.mouse.click(15,20)
            pg.evaluate('apex.climate(18,0)')
            r=pg.evaluate('apex.benchmark(10800,0,true,0)')
            audio=pg.evaluate('apex.inspect().audio')
            assert r['hits']==0 and not errors and r['s']>325 and audio=='running'
            assert r['quality']==1 and r['resolution']==[1280,720] and r['view']==0
            label=f'{i+1}_{variant}'
            r.update(sha256=keys[variant],ready=ready,browser=b.version,audio=audio,errors=list(errors))
            subset=[x for x in r['samples'] if 180<=x[1]<=265]
            row=dict(id=variant,run=i+1,file=label+'.json',full=stats(r['samples']),turn=stats(subset))
            summary['runs'].append(row)
            (opt.out/row['file']).write_text(json.dumps(r,indent=1),encoding='utf8')
            (opt.out/'summary.json').write_text(json.dumps(summary,indent=1),encoding='utf8')
            print(label,ready,row['turn'],'whole',row['full']['fps'],r['s'],flush=True)
            b.close()
    for variant,f in files.items():assert digest(f)==keys[variant]
if __name__=='__main__':main()
