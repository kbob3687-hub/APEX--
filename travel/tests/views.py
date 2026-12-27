"""Real WebGL views in the unmodified offline product. Never composite the images."""
import sys,hashlib,argparse,base64,contextlib,math,json,time,traceback
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[2]
def save(dest,data):
    dest.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf8')

@contextlib.contextmanager
def browser(path=None,q=1,viewport=(1280,720),channel='chrome',query='',startup=160000,errors=None,observe=False):
    path=Path(path or root/'Fuji.html').resolve()
    errors=[] if errors is None else errors
    start=time.perf_counter()
    with sync_playwright() as p:
        b=p.chromium.launch(channel=channel,headless=True,args=['--enable-gpu'])
        try:
            page=b.new_page(viewport={'width':viewport[0],'height':viewport[1]},device_scale_factor=1,
                            accept_downloads=True)
            page.set_default_timeout(65000)
            def error(e):
                text=str(e)
                if len(errors)<12:
                    errors.append(text[:7000])
                    print('ERROR',text[:1777],flush=True)
            def console(msg):
                if msg.type=='error':
                    error(msg.text)
                elif msg.type=='warning' and len(errors)<12 and any(s in msg.text for s in ['GL_INVALID','NaN','INVALID_OPERATION','WebGL context lost']):
                    error(msg.text)
                elif observe:print(msg.type,msg.text[:300])
            page.on('pageerror',error)
            page.on('console',console)
            page.goto(path.as_uri()+'?qa=1&q='+str(q)+query,timeout=startup)
            page.wait_for_function('!!(window.fuji||window.bootFailure)',timeout=startup)
            result=page.evaluate('()=>window.bootFailure||[fuji.renderer,fuji.status()]')
            if isinstance(result,str):raise RuntimeError(result)
            gpu,initial=result
            print(b.version,gpu,'ready in',round(time.perf_counter()-start,2),flush=True)
            yield page,dict(file=path.name,digest=hashlib.sha256(path.read_bytes()).hexdigest(),browser=b.version,
                renderer=gpu,viewport=viewport,quality=q,load=initial,errors=errors)
        finally:
            b.close()
def capture(page,dest,opts=None,n=2,ui=False):
    if opts is not None:page.evaluate('o=>fuji.set(o)',opts)
    status=page.evaluate('n=>fuji.settle(n)',n)
    if ui:page.screenshot(path=str(dest))
    else:dest.write_bytes(base64.b64decode(page.evaluate('fuji.capture()')))
    return status
views={
    'honcho':dict(place='honcho',mode=0),
    'street':dict(place='honcho',lens={}),
    'oishi':dict(place='oishi',lot=True,lens={}),
    'panorama':dict(place='panorama',lot=True,lens=dict(yaw=267,fov=30,pitch=1)),
    'pass':dict(place='mikuni',mode=0),
    'nagaike':dict(place='nagaike',lot=True,lens=dict(pitch=3.0)),
    'gate':dict(place='gate',mode=0),
    'cockpit':dict(place='honcho',mode=5),
    'bridge':dict(place='bridge',dir=-1,mode=0),
    'bend':dict(edge=35,s=2990,dir=1,mode=0),
}
def run():
    p=argparse.ArgumentParser()
    p.add_argument('out',type=Path)
    p.add_argument('views',nargs='*')
    p.add_argument('-q',type=int,default=1)
    p.add_argument('--width',type=int,default=1280)
    p.add_argument('--height',type=int,default=720)
    p.add_argument('--build',type=Path)
    p.add_argument('--scene',type=Path)
    p.add_argument('--observe',action='store_true')
    p.add_argument('--browser',default='chrome')
    p.add_argument('--ui',action='store_true')
    a=p.parse_args()
    a.out.mkdir(exist_ok=True,parents=True)
    cases=views.copy()
    if a.scene:cases.update(json.loads(a.scene.read_text(encoding='utf8')))
    errors=[]
    try:
        with browser(a.build,a.q,(a.width,a.height),a.browser,errors=errors,observe=a.observe) as (page,record):
            shots=record['shots']={}
            for name in (a.views or cases):
                opts=cases.get(name,dict(place=name,mode=0))
                v=shots[name]=capture(page,a.out/(name+'.png'),opts,3,a.ui)
                v['options']=opts
                save(a.out/'data.json',record)
                print(name,v['size'],v['calls'],v['tris'],round(v['tiles']['worst'],2),flush=True)
                if errors:break
    finally:
        if errors:save(a.out/'errors.json',errors)
    if errors:raise SystemExit(1)
if __name__=='__main__':run()
