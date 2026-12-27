"""Local GPU test harness for APEX V, also compatible with the APEX IV baseline."""
from pathlib import Path
import argparse,sys,time,json,hashlib,math,statistics
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
class Run:
    def __init__(self,description='Living Coast test',configure=None):
        p=argparse.ArgumentParser(description=description)
        p.add_argument('out',type=Path)
        p.add_argument('--build',type=Path,default=root/'APEX.html')
        p.add_argument('--quality','-q',type=int,default=1)
        p.add_argument('--height',type=int,default=720)
        p.add_argument('--width',type=int,default=1280)
        p.add_argument('--browser',default='chrome')
        p.add_argument('--plain',action='store_true')
        p.add_argument('--packed-sun',action='store_true')
        if configure:configure(p)
        self.a=p.parse_args()
        self.out=self.a.out
        self.out.mkdir(parents=True,exist_ok=True)
        self.errors=[]
        self.results={'errors':self.errors,'shots':{},'timings':{}}
    def save(self,name,obj):
        (self.out/name).write_text(json.dumps(obj,ensure_ascii=False,indent=1),encoding='utf8')
    def report(self):self.save('result.json',self.results)
    def __enter__(self):
        a=self.a
        self.pw=sync_playwright().start()
        self.b=self.pw.chromium.launch(channel=a.browser,headless=True,args=['--enable-gpu','--disable-renderer-backgrounding','--disable-background-timer-throttling','--autoplay-policy=no-user-gesture-required'])
        self.p=self.b.new_page(viewport=dict(width=a.width,height=a.height),device_scale_factor=1,offline=True,accept_downloads=True)
        p=self.p
        if getattr(self,'preload',None):p.add_init_script(self.preload)
        self.js=p.evaluate
        self.k=p.keyboard
        self.wait=p.wait_for_timeout
        def issue(s):
            self.errors.append(str(s)[:1000])
            print('ERROR',str(s)[:500],flush=True)
        p.on('pageerror',issue)
        p.on('console',lambda msg: issue(msg.text) if msg.type=='error' else None)
        p.on('request',lambda r:issue('Unexpected network '+r.url[:100]) if r.url.startswith(('http:','https:')) else None)
        p.set_default_timeout(20000)
        with a.build.open('rb') as f:sha=hashlib.file_digest(f,'sha256').hexdigest()
        self.results.update(sha256=sha,browser=self.b.version,quality=a.quality,size=[a.width,a.height],plain=a.plain)
        t=time.monotonic()
        try:
            p.goto(a.build.resolve().as_uri()+('' if a.plain else '?qa=1&q='+str(a.quality)+('&packedSun=1' if a.packed_sun else '')),wait_until='domcontentloaded',timeout=170000)
            if a.plain:
                p.wait_for_selector('#load',state='hidden',timeout=135000)
                p.wait_for_selector('#free',timeout=24000)
            else:p.wait_for_function("window.apex?.ready||document.querySelector('#progress')?.textContent.includes('失败')",timeout=135000)
            self.results['ready']=round(time.monotonic()-t,3)
            self.results['buffer']=self.js("()=>{const c=document.getElementById('game');return [c.width,c.height]}")
            if not a.plain:
                self.results['gpu']=self.js('apex.gpu')
                depth=self.js('apex.depth?.()')
                if depth:
                    self.results['sunDepth']=depth
                    print('Depth',depth,flush=True)
                    if depth['error']:issue('WebGL startup error '+str(depth['error']))
            print('Ready',self.results['ready'],self.results.get('gpu','player'),flush=True)
            self.report()
        except Exception:
            self.report()
            self.b.close()
            self.pw.stop()
            raise
        return self
    def __exit__(self,typ,exc,tb):
        try:
            if exc:self.results['failure']=str(exc)[:400]
            self.report()
        finally:
            self.b.close()
            self.pw.stop()
        if not exc:assert not self.errors,self.errors
    def shot(self,name,after=0):
        if after:self.wait(after)
        path=self.out/(name+'.png')
        raw=self.p.screenshot(path=path,timeout=30000)
        info={} if self.a.plain else self.js('apex.info()')
        self.results['shots'][name]=dict(sha256=hashlib.sha256(raw).hexdigest(),state=info)
        print(name,*[info.get(k,'') for k in ['road','s','kmh','draws','tris']],flush=True)
        self.report()
    def pose(self,road=0,s=30,view=5,x=2.2,h=18,rain=0,dir=1,lights=0,settle=950):
        self.js('([n,s,v,x,h,r,d,l])=>{apex.climate(h,r,l);apex.nav(n,s,v,x,d)}',[road,s,view,x,h,rain,dir,lights])
        self.wait(settle)
    def time(self,label,ms=6000):
        samples=self.js("""ms=>new Promise(done=>{
            let then,begin,rows=[];
            function take(t){
              if(then){const a=apex.info(); rows.push([+(t-then).toFixed(3),a.s,a.kmh,a.road,a.draws,a.tris])}
              else begin=t;
              then=t;
              if(t-begin<ms)requestAnimationFrame(take);else done(rows)
            }
            requestAnimationFrame(take)
        })""",ms)
        dt=sorted(s[0] for s in samples)
        summary=dict(frames=len(dt),fps=round(1000*len(dt)/sum(dt),2),p50=dt[len(dt)//2],p95=dt[math.ceil(.95*len(dt))-1],peak=dt[-1],start=samples[0][1],end=samples[-1][1],tris=round(statistics.mean(s[-1] for s in samples)))
        self.results['timings'][label]=summary
        self.save(label+'.json',dict(columns=['ms','s','kph','road','calls','tris'],summary=summary,samples=samples))
        print(label,summary,flush=True)
        self.report()
        return summary
def configure(p):
    p.add_argument('--short',action='store_true')
    p.add_argument('--view',type=int,default=5)
if __name__=='__main__':
    with Run(configure=configure) as r:
        r.shot('menu',450)
        r.k.press('Enter')
        r.wait(650)
        for name,road,s,h,rain in [('coast',0,25,18,0),('forest',0,1370,15,1),('port',1,625,15,0),('dusk',4,345,22,1),('vault',0,5500,18,0)]:
            r.pose(road,s,r.a.view,2.15,h,rain)
            r.shot(name)
            if not r.a.short and name in ('coast','forest','port'):
                r.k.down('w')
                r.wait(550)
                r.time(name,4400)
                r.k.up('w')
                r.shot(name+'-roll')
        assert not r.errors
