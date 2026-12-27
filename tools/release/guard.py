"""Conservative publish guard. Never print the value of a match."""
import contextlib
import gzip
import io
import os
import re
import subprocess
import sys
import zipfile
from pathlib import Path, PurePosixPath

BLOCK = 1 << 20
BANNED_NAMES = re.compile(
    r'(^|/)(?:\.git(?:/|$)|\.env(?:\.|$)|\.npmrc$|\.netrc$|\.aws/|\.ssh/|\.codex[/]|'
    r'node_modules/|__pycache__/|id_(?:rsa|ed25519)|\.DS_Store|Thumbs\.db|\.vscode/|'
    r'cookies?(?:\.|$)|login data$|[^/]+\.(?:pem|key|pfx|p12|pyc|log|sqlite\d*|dump|dmp|blend\d+|tmp)$)', re.I)
PERSONAL = {
    'local-path': rb'(?i)(?:[a-z]:[\\/]+(?:users|documents and settings|windows[\\/]temp|360Downloads|xwechat_files)[\\/]|/(?:home|Users|mnt/data)/[A-Za-z0-9_\x80-\xff]|\.codex[\\/]|AppData[\\/]+(?:Local|Roaming)|file:///[a-z]:|wxid_[0-9a-z]{6,})',
    'auth': rb'(?<![a-zA-Z0-9+/])(?:-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----|gh[pousr]_[a-zA-Z0-9]{22,}|github_pat_[A-Za-z0-9_]{28,}|(?:AKIA|ASIA)[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{35}|\bsk-[a-zA-Z0-9_-]{27,}|xox[baprs]-[a-zA-Z0-9-]{14,})(?![a-zA-Z0-9+/])',
    'embedded-auth': rb'(?i)https?://[^ /\t\r\n:]{1,80}:[^@\s/]{4,200}@',
}
TEXT = {
    'secret-assignment': rb'(?i)(?:password|(?:api|private|access)[_-]?key|auth[_-]?token|secret|authorization)\b["\x27]?[ \t]*[:=][ \t]*["\x27][a-z0-9/._+=-]{10,}',
    'email': rb'(?i)[a-z0-9._+-]{2,72}@[a-z0-9.-]{3,63}\.(?:com|org|net|cn|dev|jp|io)\b',
    'path': rb'(?i)\b[a-z]:[\\/]+[a-z0-9_\x80-\xff][^"\s<>\\/#]{1,72}[\\/]',
    'url-token': rb'(?i)[?&](?:token|signature|sig|key|password|access_token|x-amz-credential)=[^&\s]{12,}',
}
TEXT_FORMAT = {'.json','.txt','.gltf','.md','.html','.in','.shader','.cmd','.ps1','.svg','.sh','.py','.yaml','.yml','.css','.js','.ts','.mjs','.toml','.csv','.ini','.xml','.rst','.lock','.cjs','.glsl'}
def check_name(name):
    parts=PurePosixPath(name)
    if (parts.is_absolute() or '..' in parts.parts or str(parts)!=name
        or any(ord(c)<32 for c in name) or ':' in name or '\\' in name or BANNED_NAMES.search(name)):
        raise ValueError('Unsafe or local file '+name)

def patterns():
    rules={k:re.compile(p) for k,p in PERSONAL.items()}
    user=os.environ.get('USERNAME','')
    if user and len(user.encode())>=5 and user.lower() not in ('runner','admin','administrator','default','docker','desktop','system'):
        rules['profile']=re.compile(re.escape(user.encode())+b'|'+re.escape(user.encode('utf-16-le')))
    return rules
BINARY=patterns()
DETAILS={k:re.compile(p) for k,p in TEXT.items()}
def check_stream(raw, name):
    check_name(name)
    ext=PurePosixPath(name.lower()).suffix
    found=set()
    if ext in ('.png','.jpg','.jpeg','.webp'):
        from PIL import Image
        with Image.open(raw) as image:
            if any(key in image.getexif() for key in (34853,315,42033,42037,40093)):
                found.add('private-exif')
        raw.seek(0)
    plain=ext in TEXT_FORMAT or ext=='' or name.endswith('LICENSE')
    with contextlib.ExitStack() as close:
        data=raw
        if ext=='.blend':
            head=raw.read(12)
            raw.seek(0)
            if head[:4]==b'\x28\xb5\x2f\xfd':
                import zstandard
                data=close.enter_context(zstandard.ZstdDecompressor().stream_reader(raw,read_across_frames=True,closefd=False))
            elif head[:2]==b'\x1f\x8b':
                data=close.enter_context(gzip.GzipFile(fileobj=raw))
            elif head[:7]!=b'BLENDER':raise ValueError('Unknown .blend compression')
        if ext=='.gz':data=close.enter_context(gzip.GzipFile(fileobj=raw))
        tail=b''
        while chunk:=data.read(BLOCK):
            buf=tail+chunk
            tail=buf[-512:]
            for k,rx in BINARY.items():
                if k in found:continue
                if k=='local-path' and not any(w in buf for w in (b'Users',b'users',b'AppData',b'wxid_',b'.codex',b'360Downloads',b'file:///',b'/home/',b'/mnt/',b'xwechat_files',b'Windows\\Temp',b'Windows/temp',b'Documents and Settings')):
                    continue
                if k=='auth' and not any(w in buf for w in (b'PRIVATE KEY',b'ghp_',b'ghs_',b'ghr_',b'gho_',b'ghu_',b'github_pat_',b'AKIA',b'ASIA',b'AIza',b'sk-',b'xox')):
                    continue
                if k=='embedded-auth' and (b'@' not in buf or b'http' not in buf.lower()):continue
                if rx.search(buf):found.add(k)
            if any(p in buf for p in (b':\0\\\0U\0s\0e\0r\0s\0\\\0',b':\0/\0U\0s\0e\0r\0s\0/\0')):found.add('wide-path')
            if not plain:continue
            if ext in ('.html','.json','.gltf','.js','.mjs'):
                buf=re.sub(rb'[a-zA-Z0-9+/]{160,}',b'__data__',buf)
            for k,rx in DETAILS.items():
                if k=='email' and b'@' not in buf:continue
                if k=='path' and b':\\' not in buf and b':/' not in buf:continue
                if rx.search(buf):found.add(k)
    return sorted(found)

def inspect_file(path):
    errors=[]
    if path.is_symlink():raise ValueError('symlink in publish list')
    if path.suffix.lower()=='.zip':
        with zipfile.ZipFile(path) as z:
            entries=z.infolist()
            if len(set(i.filename.casefold() for i in entries))!=len(entries):raise ValueError('Duplicate archive path')
            for i in entries:
                if i.is_dir():raise ValueError('Unexpected directory entry')
                if (i.external_attr>>16)&0o170000==0o120000:raise ValueError('Link entry')
                if i.filename.lower().endswith(('.zip','.7z','.rar')):raise ValueError('Nested archive')
                with z.open(i) as fh:
                    if tags:=check_stream(fh,i.filename):errors.append((i.filename,tags))
    else:
        with path.open('rb') as fh:
            if tags:=check_stream(fh,path.name):errors.append((path.name,tags))
    return errors
if __name__=='__main__':
    if len(sys.argv)<2:raise SystemExit('Supply public artifacts to inspect')
    hits=[h for name in sys.argv[1:] for h in inspect_file(Path(name))]
    print('Potential sensitive paths or credentials:',hits)
    raise SystemExit(int(bool(hits)))
