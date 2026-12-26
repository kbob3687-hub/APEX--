"""Rebuild all three first-turn variants without changing the game or its settings."""
import argparse,hashlib,json,os,subprocess,tempfile,shutil
from pathlib import Path
root=Path(__file__).resolve().parents[1]
def digest(f):
    with f.open('rb') as s:return hashlib.file_digest(s,'sha256').hexdigest()
def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('out',type=Path)
    args=ap.parse_args()
    out=args.out.resolve()
    if out in (root,root/'src',root/'assets',root/'tests') or any(d in out.parents for d in (root/'src',root/'assets',root/'tests',root/'node_modules')):
        raise ValueError('Choose an empty output folder outside the sources')
    out.mkdir(exist_ok=True,parents=True)
    if any(out.iterdir()):raise ValueError('Output folder must be empty')
    assert (root/'node_modules/esbuild').is_dir(),'Install project dependencies with npm ci'
    expected=json.loads((root/'验收/首弯/summary.json').read_text(encoding='utf8'))['hashes']
    env={**os.environ,'GOMAXPROCS':os.getenv('GOMAXPROCS','2'),'GOMEMLIMIT':os.getenv('GOMEMLIMIT','1100MiB')}
    # A private copy lets the original source, QA results and game files stay untouched.
    with tempfile.TemporaryDirectory(dir=out,prefix='stage-') as tmp:
        work=Path(tmp)
        for n in ('package.json','package-lock.json','build.mjs'):
            shutil.copyfile(root/n,work/n)
        for n in ('assets','src','node_modules'):
            shutil.copytree(root/n,work/n)
        # Preserve the exact gallery state used in the six HUD trials.
        shutil.copyfile(root/'tests/turn-variants/gallery.js',work/'src/gallery.js')
        for letter,name in zip('ABC',('original','bendtext','bendcanvas')):
            prev=root/'src' if letter=='C' else root/'tests/turn-variants'/name
            for n in ('style.css','ui.js'):shutil.copyfile(prev/n,work/'src'/n)
            subprocess.run(['node','build.mjs'],cwd=work,check=True,env=env)
            target=out/(letter+'.html')
            shutil.copyfile(work/'APEX.html',target)
            actual=digest(target)
            print(letter,actual,'match' if actual==expected[letter] else 'different local build')
if __name__=='__main__':main()
