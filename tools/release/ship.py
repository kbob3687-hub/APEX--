"""Offline release packager. Python 3.12, Node 22+, git, gh, Chrome and Playwright."""
from pathlib import Path
import argparse, hashlib, io, json, tarfile, os, re, shutil, subprocess, sys, tempfile, zipfile
from guard import check_name, inspect_file
from playcheck import play

REPO='kbob3687-hub/APEX--'
URL='https://github.com/'+REPO
def must(value,msg):
    if not value:raise RuntimeError(msg)
def sha(p):
    with p.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def command(*args):return subprocess.check_output(args).decode('utf8').strip()
def github(*args):return command('gh',*args,'--repo',REPO)
def read(ref,name):return subprocess.check_output(['git','show',ref+':'+name])
def verify_tag(tag):
    must(re.fullmatch(r'(?:coast-)?v\d+\.\d+\.\d+(?:-[a-z0-9.]+)?',tag),'Expected version tag')
def pack(dest,tag,ref,game,shots,title,description):
    verify_tag(tag)
    must(re.fullmatch('[0-9a-f]{40}',ref),'full SHA required')
    travel=game.name=='Fuji.html'
    must(game.name in ('APEX.html','Fuji.html'),'unexpected entry point')
    stem='APEX-'+tag
    art=dest/'assets'
    art.mkdir(parents=True,exist_ok=False)
    report=json.loads((shots/'play.json').read_bytes())
    must(report['sha256']==sha(game) and report['offline'] and not report['errors'],'not tested')
    startup='启动 世界旅行.cmd' if travel else '启动 APEX.cmd'
    files={'LICENSE':read(ref,'LICENSE'),'source/three-LICENSE.txt':read(ref,'source/three-LICENSE.txt'),'启动游戏.cmd':read(ref,startup)}
    must(game.name.encode() in files['启动游戏.cmd'],'launcher mismatch')
    credits="""APEX 原创代码及 Three.js 分别采用 MIT 许可。原文见 LICENSE 和 source/three-LICENSE.txt。
引擎、天气与轮胎音效在浏览器内合成。游戏中使用的第三方美术资产保留其原许可。
Poly Haven 提供的天空、路面、森林及岩石资产采用 CC0，见 https://polyhaven.com/license
tevy 植被原型采用 CC0，见 https://tevy.dev/
具体清单见对应源码中的 DEVELOPMENT.md 和 source/grove/manifest.json。
"""
    files['第三方声明.txt']=credits.encode('utf-8-sig')
    if tag!='v4.0.0':files['素材来源.txt']=read(ref,'素材来源.txt')
    if travel:
        for name in ('travel/NOTICE.md','travel/License-COPDEM-30.pdf','travel/assets/terrain/plan.gz','travel/src/region.js'):
            files[name]=read(ref,name)
    elif tag!='v4.0.0':files['上路指南.txt']=read(ref,'上路指南.txt')
    more='\n地图 © OpenStreetMap contributors · ODbL 1.0 · https://www.openstreetmap.org/copyright\n请保留 travel/NOTICE.md 的数据署名及授权要求。' if travel else ''
    files['开始.txt']=(title+'\n'+description+'\n\n完整解压后双击「启动游戏.cmd」。也可用 Chrome 或 Edge 直接打开 '+game.name+'。需要 WebGL 2 与硬件加速。\nW 加速，S 制动，A / D 转向，空格手刹，P 拍照。'+more+'\n\n'+URL+'/tree/'+ref+'\n').encode('utf-8-sig')
    files[game.name]=game.read_bytes()
    files['SHA256SUMS.txt']=''.join(hashlib.sha256(v).hexdigest()+'  '+n+'\n' for n,v in sorted(files.items())).encode()
    archive=art/(stem+'.zip')
    with zipfile.ZipFile(archive,'x') as z:
        for name,data in sorted(files.items()):
            check_name(name)
            meta=zipfile.ZipInfo(stem+'/'+name,(2026,1,1,0,0,0))
            meta.create_system=3
            meta.external_attr=0o100644<<16
            z.writestr(meta,data,compress_type=zipfile.ZIP_DEFLATED,compresslevel=6)
    del files
    for pose in ['drive','view']:shutil.copyfile(shots/(pose+'.png'),art/(stem+'-'+pose+'.png'))
    link=URL+'/releases/download/'+tag+'/'+stem
    note=f"""## {title}

{description}

**[下载离线游戏 ZIP]({link}.zip)**　·　[SHA-256]({link}.sha256)　·　[构建源码]({URL}/tree/{ref})

完整解压后运行 `启动游戏.cmd`，也可以用 Chrome 或 Edge 直接打开 `{game.name}`。需要 WebGL 2。W 加速，S 制动，A / D 转向，空格手刹，P 拍照。

在 PowerShell 运行 `Get-FileHash ./{stem}.zip -Algorithm SHA256`，将结果与校验文件第一行对照。

游戏入口 SHA-256　`{report['sha256']}`

### 游戏实拍

![驾驶画面]({link}-drive.png)

![摄影视角]({link}-view.png)

原创代码与 Three.js 使用 MIT 许可，素材各自授权，声明随包附带。
"""
    if travel:note+=f'\n地图 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) · ODbL 1.0 · [高程及遥感数据声明]({URL}/blob/{ref}/travel/NOTICE.md)。\n'
    for p in sorted(art.iterdir()):
        hits=inspect_file(p)
        must(not hits,'review before publishing '+str(hits))
    assets=[archive,*sorted(art.glob('*.png'))]
    (art/(stem+'.sha256')).write_text(''.join(sha(p)+'  '+p.name+'\n' for p in assets),encoding='ascii',newline='\n')
    (dest/'notes.md').write_text(note,encoding='utf8')
    manifest=dict(title=title,ref=ref,entry=game.name,tag=tag,player=report['sha256'],assets={p.name:sha(p) for p in art.iterdir()},notes=sha(dest/'notes.md'))
    (dest/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf8')
    print(tag,archive.stat().st_size,sha(archive),flush=True)

def verify(dest,folder):
    meta=json.loads((dest/'manifest.json').read_bytes())
    stem='APEX-'+meta['tag']
    must(set(meta['assets'])=={stem+s for s in ('.zip','.sha256','-drive.png','-view.png')},'asset list')
    for name,d in meta['assets'].items():
        check_name(name)
        must(sha(folder/name)==d,'asset changed '+name)
    sums=(folder/(stem+'.sha256')).read_text('ascii').splitlines()
    must(len(sums)==3 and set(sums)=={d+'  '+n for n,d in meta['assets'].items() if not n.endswith('.sha256')},'checksum list')
    with zipfile.ZipFile(folder/(stem+'.zip')) as z:
        must(z.testzip() is None,'CRC mismatch')
        listing=z.read(stem+'/SHA256SUMS.txt').decode().splitlines()
        must(len(listing)+1==len(z.namelist()),'file count')
        wanted={stem+'/SHA256SUMS.txt'}
        for line in listing:
            digest,name=line.split('  ',1)
            check_name(name)
            member=stem+'/'+name
            with z.open(member) as f:must(hashlib.file_digest(f,'sha256').hexdigest()==digest,'bad member '+name)
            wanted.add(member)
        must(wanted==set(z.namelist()),'unlisted files')
        must(meta['player']+'  '+meta['entry'] in listing,'entry hash')
    return meta

def remote(tag,ref):
    rows=command('git','ls-remote','--tags',URL+'.git','refs/tags/'+tag,'refs/tags/'+tag+'^{}').splitlines()
    if rows:must(rows[-1].split()[0]==ref,'different remote tag')
    return bool(rows)
def upload(dest):
    art=dest/'assets'
    m=verify(dest,art)
    must(command('git','rev-parse','HEAD')==m['ref'],'publish from the reviewed commit')
    must(command('git','ls-remote',URL+'.git','refs/heads/main').split()[0]==m['ref'],'push reviewed public main before release')
    for file in [dest/'notes.md',*(art/name for name in m['assets'])]:
        must(not file.is_symlink() and not inspect_file(file),'check release file '+file.name)
    tag=m['tag'];verify_tag(tag)
    must(sha(dest/'notes.md')==m['notes'],'release notes changed')
    must(command('git','rev-parse',m['ref']+'^{commit}')==m['ref'],'unknown commit')
    must(not command('git','log','--format=%H','--diff-filter=AM','f22ce8b..'+m['ref'],'--','APEX.html','Fuji.html','*.zip','APEX-4K.html','Fuji-HD.html'),'built files found in new history')
    if command('git','tag','--list',tag):
        must(command('git','rev-parse','refs/tags/'+tag+'^{commit}')==m['ref'],'different local tag')
    if not remote(tag,m['ref']):
        if not command('git','tag','--list',tag):
            command('git','tag','-a',tag,m['ref'],'-m',m['title'])
        must(command('git','rev-parse','refs/tags/'+tag+'^{commit}')==m['ref'],'different local tag')
        command('git','push',URL+'.git','refs/tags/'+tag+':refs/tags/'+tag)
    must(remote(tag,m['ref']),'missing tag')
    def details():
        entries=json.loads(command('gh','api','repos/'+REPO+'/releases?per_page=100'))
        r=next(a for a in entries if a['tag_name']==tag)
        return dict(tagName=tag,assets=r['assets'],name=r['name'],body=r['body'],isDraft=r['draft'],url=r['html_url'])
    listing=json.loads(github('release','list','--limit','200','--json','tagName'))
    if tag not in {r['tagName'] for r in listing}:
        github('release','create',tag,'--verify-tag','--draft','--title',m['title'],'--notes-file',str(dest/'notes.md'))
    def validate(v):
        must(v['tagName']==tag and v['name']==m['title'] and v['body'].replace('\r','').strip()==(dest/'notes.md').read_text(encoding='utf8').strip(),'existing release differs')
        for a in v['assets']:
            n=a['name']
            must(n in m['assets'] and a['state'].lower()=='uploaded' and a.get('digest')=='sha256:'+m['assets'][n],'unexpected remote asset '+n)
        return {a['name'] for a in v['assets']}
    v=details()
    have=validate(v)
    for name in sorted(set(m['assets'])-have):
        must(v['isDraft'],'published release is immutable')
        print('Uploading',name,flush=True)
        github('release','upload',tag,str(art/name))
    v=details()
    must(validate(v)==set(m['assets']),'missing artifacts')
    if v['isDraft']:github('release','edit',tag,'--draft=false','--latest')
    v=details()
    must(not v['isDraft'] and validate(v)==set(m['assets']),'not published')
    print(v['url'],flush=True)

def download(dest,folder):
    m=json.loads((dest/'manifest.json').read_bytes())
    tag=m['tag'];verify_tag(tag)
    must(remote(tag,m['ref']),'tag mismatch')
    folder.mkdir(parents=True,exist_ok=True)
    for name,digest in m['assets'].items():
        check_name(name)
        target=folder/name
        if not target.exists() or sha(target)!=digest:
            original=dest/'assets'/name
            if original.is_file() and shutil.which('curl'):
                from segments import ranged
                must(sha(original)==digest,'local artifact has changed')
                ranged(URL+'/releases/download/'+tag+'/'+name,original,target,digest)
            else:
                must(not target.exists(),'existing file does not match')
                github('release','download',tag,'--pattern',name,'--dir',str(folder))
        must(sha(target)==digest,'download hash mismatch '+name)
    verify(dest,folder)
    stem='APEX-'+tag
    with zipfile.ZipFile(folder/(stem+'.zip')) as z:
        for e in z.infolist():
            check_name(e.filename)
            must(e.filename.startswith(stem+'/'),'outside package')
            target=folder/e.filename
            must(target.resolve().is_relative_to(folder.resolve()),'unsafe extraction')
            if target.exists():
                with z.open(e) as f:must(sha(target)==hashlib.file_digest(f,'sha256').hexdigest(),'different file on disk')
            else:z.extract(e,folder)
    play(folder/stem/m['entry'],folder/'smoke')
    print('Verified from GitHub',tag,flush=True)

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('command',choices=['prepare','publish','verify'])
    parser.add_argument('tag')
    parser.add_argument('--game',choices=['coast','fuji'],default='coast')
    parser.add_argument('--keep-check',action='store_true',help='keep a version-specific download directory for resume')
    parser.add_argument('--title')
    parser.add_argument('--description')
    parser.add_argument('--out',type=Path,default=Path('release-out'))
    args=parser.parse_args()
    verify_tag(args.tag)
    dest=args.out/args.tag
    if args.command=='prepare':
        must(args.title and args.description,'supply --title and --description')
        must(not dest.exists(),'choose an unused release directory')
        must(not command('git','status','--porcelain'),'commit source changes first')
        ref=command('git','rev-parse','HEAD')
        fuji=args.game=='fuji'
        name='Fuji.html' if fuji else 'APEX.html'
        with tempfile.TemporaryDirectory(prefix='apex-build-') as tmp:
            work=Path(tmp)
            with subprocess.Popen(['git','archive','--format=tar',ref,'src','assets','source/hd','source/cycles/master','source/coast/relief.png','tests','验收/lap/frames.csv','验收/lapRelease/frames.csv','build.mjs','package.json','package-lock.json',*(['travel'] if fuji else [])],stdout=subprocess.PIPE) as proc:
                with tarfile.open(fileobj=proc.stdout,mode='r|') as files:
                    files.extractall(work,filter='data')
                must(proc.wait()==0,'source export failed')
            npm=shutil.which('npm.cmd' if os.name=='nt' else 'npm')
            subprocess.run([npm,'ci','--no-audit','--no-fund'],cwd=work,check=True)
            subprocess.run([npm,'test'],cwd=work,check=True)
            subprocess.run(['node','travel/build.mjs' if fuji else 'build.mjs'],cwd=work,check=True)
            play(work/name,work/'captures')
            pack(dest,args.tag,ref,work/name,work/'captures',args.title,args.description)
            verify(dest,dest/'assets')
    elif args.command=='publish':
        must(json.loads((dest/'manifest.json').read_bytes())['tag']==args.tag,'wrong tag')
        upload(dest)
    if args.command!='prepare':
        must(json.loads((dest/'manifest.json').read_bytes())['tag']==args.tag,'wrong tag')
        if args.keep_check:download(dest,dest/'recheck')
        else:
            with tempfile.TemporaryDirectory(prefix='apex-check-') as tmp:download(dest,Path(tmp))
if __name__=='__main__':main()
