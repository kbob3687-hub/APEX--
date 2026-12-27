"""Verify public downloads in bounded HTTPS ranges and preserve validated prefixes."""
from concurrent.futures import ThreadPoolExecutor
import hashlib
import shutil
import subprocess
import time

def ranged(url,original,target,digest,block=2*1024*1024,*,runner=subprocess.run):
    if not url.startswith('https://github.com/') or not shutil.which('curl'):
        raise ValueError('Expected a public GitHub URL and curl')
    size=original.stat().st_size
    if not size or block<=0 or target.is_symlink() or target.resolve()==original.resolve():
        raise ValueError('Invalid artifact or destination')
    if not target.exists():target.touch(exist_ok=False)
    if target.stat().st_nlink!=1:raise ValueError('Destination has multiple links')
    def prefix():
        position=0
        with original.open('rb') as ref,target.open('rb') as f:
            while data:=f.read(block):
                if ref.read(len(data))!=data:raise ValueError('Existing bytes are not from this build')
                position+=len(data)
        return position
    begin=prefix()
    def get(left):
        end=min(left+block,size)
        data=bytearray()
        with original.open('rb') as f:
            f.seek(left)
            expected=f.read(end-left)
        for attempt in range(7):
            pos=left+len(data)
            request=runner(['curl','-q','--fail','--silent','--location','--proto','=https',
                '--connect-timeout','18','--max-time','90','--speed-limit','2048','--speed-time','25',
                '--max-filesize',str(block),'--range',f'{pos}-{end-1}',url],capture_output=True)
            piece=request.stdout
            if piece and expected[len(data):len(data)+len(piece)]==piece:
                data.extend(piece)
                if len(data)==len(expected):return data
            if attempt<6:time.sleep(min(attempt+1,5))
        raise RuntimeError(f'Failed to verify bytes {left} through {end-1}')
    with ThreadPoolExecutor(max_workers=3) as pool,target.open('ab') as stream:
        todo=iter(range(begin,size,block))
        jobs=[]
        for _ in range(4):
            offset=next(todo,None)
            if offset is not None:jobs.append(pool.submit(get,offset))
        while jobs:
            part=jobs.pop(0).result()
            stream.write(part)
            stream.flush()
            print(target.name,stream.tell(),'/',size,flush=True)
            offset=next(todo,None)
            if offset is not None:jobs.append(pool.submit(get,offset))
    with target.open('rb') as f:
        if hashlib.file_digest(f,'sha256').hexdigest()!=digest:
            raise RuntimeError('Download does not match approved manifest')
