"""Create a self-contained V release from the verified manifest. No network or npm.
Run tests/audit.py first. Use a new directory or archive name for each delivery.
"""
from pathlib import Path, PurePosixPath
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED, ZIP_STORED
import argparse, hashlib, shutil
from album_v import digest

ROOT=Path(__file__).resolve().parents[1]
manifest='SHA256SUMS.txt'
basic=['APEX.html','启动 APEX.cmd','上路指南.txt','LICENSE','source/three-LICENSE.txt','素材来源.txt']
compressed={'.zip','.png','.jpg','.webp','.jpeg','.npz','.gz'}
fixed=(2026,12,27,0,0,0)

def entries():
    records={}
    for line in (ROOT/manifest).read_text(encoding='utf-8-sig').splitlines():
        sha,name=line.split('  ',1)
        assert name not in records and name!=manifest
        assert len(bytes.fromhex(sha))==32
        assert not set(name)&set(':\r\n\\') and PurePosixPath(name).as_posix()==name
        assert ROOT in (ROOT/name).resolve().parents and '..' not in PurePosixPath(name).parts
        records[name]=sha
    return records

def subset(index):
    return {k:index[k] for k in basic}

def manifest_bytes(index):
    return ''.join(f'{index[k]}  {k}\n' for k in sorted(index)).encode('utf8')

def player(target,index):
    index=subset(index)
    if target.exists():
        assert (target/manifest).read_bytes()==manifest_bytes(index),target
    else:
        target.mkdir(parents=True)
        for name in index:
            f=target/name
            f.parent.mkdir(exist_ok=True)
            shutil.copyfile(ROOT/name,f)
        (target/manifest).write_bytes(manifest_bytes(index))
    for name,sha in index.items():
        assert digest(target/name)==sha,name
    print('Verified player directory',target,len(index)+1,flush=True)

def archive(file,base,index,small):
    names=sorted(index)+[manifest]
    head=manifest_bytes(index) if small else (ROOT/manifest).read_bytes()
    if not file.exists():
        with ZipFile(file,'x',compression=ZIP_DEFLATED,compresslevel=4,allowZip64=True) as z:
            for name in names:
                info=ZipInfo(f'{base}/{name}',fixed)
                info.external_attr=0o100644<<16
                info.create_system=3
                info.compress_type=ZIP_STORED if Path(name).suffix.lower() in compressed else ZIP_DEFLATED
                if name==manifest:
                    z.writestr(info,head)
                else:
                    # Avoid loading large HD textures or the player into memory.
                    with (ROOT/name).open('rb') as src,z.open(info,'w') as dst:
                        shutil.copyfileobj(src,dst,1024*1024)
    # Verify from the actual archive. CRC is checked by zipfile while streaming.
    with ZipFile(file) as z:
        assert z.namelist()==[f'{base}/{name}' for name in names]
        assert z.read(base+'/'+manifest)==head
        for name,expected in index.items():
            with z.open(base+'/'+name) as f:
                assert hashlib.file_digest(f,'sha256').hexdigest()==expected,name
    stamp=digest(file)+'  '+file.name+'\n'
    side=file.with_suffix('.zip.sha256')
    if side.is_file():assert side.read_bytes()==stamp.encode()
    else:
        with side.open('xb') as f:f.write(stamp.encode())
    print('Verified',len(names),'items',file.stat().st_size,'bytes',stamp,flush=True)

if __name__=='__main__':
    if not __debug__:raise SystemExit('Run without -O')
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('out',type=Path)
    p.add_argument('--only',choices=['play','full'])
    p.add_argument('--folder',action='store_true',help='Also prepare a ready-to-play copy of the standard player')
    a=p.parse_args()
    a.out.mkdir(exist_ok=True,parents=True)
    index=entries()
    if a.folder:player(a.out/'APEX5-Play',index)
    if a.only!='full':archive(a.out/'APEX5-Play.zip','APEX5-Play',subset(index),True)
    if a.only!='play':archive(a.out/'APEX5.zip','APEX5',index,False)
