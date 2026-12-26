"""Matched real-time performance runs. No synthetic animation clock or DevTools capture."""
from pathlib import Path
import argparse, hashlib, json, time, statistics, math, csv, platform
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent.parent
p=argparse.ArgumentParser()
p.add_argument('out',type=Path)
p.add_argument('--a',type=Path,default=root.parent/'APEX3/APEX.html')
p.add_argument('--b',type=Path,default=root/'APEX.html')
p.add_argument('--order',default='ABBA')
p.add_argument('--q',type=int,default=1)
p.add_argument('--height',type=int,default=720)
p.add_argument('--seconds',type=int,default=16)
p.add_argument('--browser',default='chrome')
p.add_argument('--cases',default='coast,forest,tunnel')
p.add_argument('--warm',type=float,default=2.5)
args=p.parse_args()
args.out.mkdir(parents=True,exist_ok=True)
scenes=dict(coast=(18.,0,30),forest=(15.,1,1290),tunnel=(18.,0,5250),
            wet=(16.5,1,61),canopy=(16.,0,1360),nocturne=(22.,1,5250))
size=[round(args.height*16/9),args.height]
def stats(samples):
    ds=sorted(row[0] for row in samples)
    n=len(ds)
    def quant(q):return round(ds[math.ceil(n*q)-1],2)
    return dict(frames=n,fps=round(1000*n/sum(ds),2),p50=round(statistics.median(ds),2),
        p95=quant(.95),p99=quant(.99),worst=round(ds[-1],2),
        over33=sum(d>33.50 for d in ds),over50=sum(d>50.10 for d in ds),
        triangles=round(statistics.mean(row[4] for row in samples)))
def sha(f):
    with f.open('rb') as stream:return hashlib.file_digest(stream,'sha256').hexdigest()
files={'A':args.a.resolve(),'B':args.b.resolve()}
keys={k:sha(f) for k,f in files.items()}
out={'sha256':keys,'system':platform.platform(),'runs':[],'sequence':args.order,
     'size':size,'q':args.q,'seconds':args.seconds,'warm_up':args.warm}
errors=[]
def error(x):
    errors.append(str(x)[:1200])
    print('ERROR',errors[-1],flush=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel=args.browser,headless=True,args=['--enable-gpu','--disable-renderer-backgrounding','--disable-background-timer-throttling','--autoplay-policy=no-user-gesture-required'])
    out['browser']=browser.version
    for i,which in enumerate(args.order):
        f=files[which]
        assert sha(f)==keys[which],'Build changed during benchmark'
        page=browser.new_page(viewport=dict(width=size[0],height=size[1]))
        page.on('console',lambda m:error(m.text) if m.type=='error' else None)
        page.on('pageerror',error)
        t=time.perf_counter()
        page.goto(f.as_uri()+f'?qa=1&q={args.q}',wait_until='domcontentloaded',timeout=150000)
        page.wait_for_function('window.apex?.ready===true',timeout=150000)
        load=round(time.perf_counter()-t,3)
        print(which,i,'ready',load,flush=True)
        out['gpu']=page.evaluate('apex.gpu')
        page.mouse.click(15,20)
        for section in args.cases.split(','):
            hour,rain,pos=scenes[section]
            page.evaluate('([hour,rain,s])=>{apex.climate(hour,rain,0);apex.nav(0,s,0,0)}',[hour,rain,pos])
            page.wait_for_timeout(args.warm*1000)
            info=page.evaluate('([ms,s])=>apex.benchmark(ms,s,false,0)',[args.seconds*1000,pos])
            assert info['resolution']==size,info['resolution']
            assert info['quality']==args.q
            samples=info.pop('samples')
            audio=page.evaluate('apex.inspect().audio')
            label=f'{i+1}_{which}_{section}'
            row={'run':i+1,'build':which,'case':section,'file':label+'.csv','audio':audio,'ready':load,
                 'start':[hour,rain,pos],'end':info,'stats':stats(samples)}
            assert not errors,errors
            with (args.out/row['file']).open('w',encoding='utf8',newline='') as stream:
                writer=csv.writer(stream)
                writer.writerow(['frame_ms','s_m','speed_mps','zone','triangles'])
                writer.writerows([[round(d,4),round(s,4),round(v,4),z,t] for d,s,v,z,t in samples])
            out['runs'].append(row)
            print(label,row['stats'],'end',round(info['s'],1),info['hits'],audio,flush=True)
            (args.out/'pair.json').write_text(json.dumps(out,indent=1),encoding='utf8')
        page.close()
    browser.close()
for k,v in keys.items():assert sha(files[k])==v

