"""Bounded, anonymous HTTPS range reads. Every block is compared to the approved local ZIP."""
from concurrent.futures import ThreadPoolExecutor
import hashlib
from pathlib import Path
import shutil
import subprocess
import time

def ranged(url,original,target,digest,block=2*1024*1024,*,runner=subprocess.run):
    if not url.startswith('https://github.com/') or not shutil.which('curl'):
        raise ValueError('Expected a public GitHub URL and curl')
    size=original.stat().st_size
    if target.exists() or not size or block<=0:
        raise ValueError('Invalid artifact or occupied target')
    def get(left):
        right=min(left+block,size)-1
        with original.open('rb') as f:
            f.seek(left)
            expected=hashlib.sha256(f.read(right-left+1)).digest()
        for attempt in range(4):
            request=runner(['curl','--fail','--silent','--location','--proto','=https',
                '--connect-timeout','18','--max-time',str(120+90*attempt),
                '--max-filesize',str(block),'--range',f'{left}-{right}',url],capture_output=True)
            if (request.returncode==0 and len(request.stdout)==right-left+1
                    and hashlib.sha256(request.stdout).digest()==expected):
                return request.stdout
            time.sleep(attempt+1)
        raise RuntimeError(f'Failed to verify bytes {left} through {right}')
    with ThreadPoolExecutor(max_workers=4) as pool:
        with target.open('xb') as stream:
            h=hashlib.sha256()
            # Keep at most four blocks in flight, even on very large files.
            for base in range(0,size,block*4):
                for data in pool.map(get,range(base,min(base+block*4,size),block)):
                    stream.write(data)
                    h.update(data)
    if h.hexdigest()!=digest:
        raise RuntimeError('Download does not match approved manifest')
