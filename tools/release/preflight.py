"""Inspect every new blob in the public lineage, including files added then removed."""
import io
import re
import subprocess
from pathlib import PurePosixPath

from guard import check_name, check_stream

# Last audited game snapshot. Private development commits must not enter this lineage.
BASE = 'b29871f50e885da978dfa021fcab1a4dd3647a3f'


def git(*args):
    return subprocess.check_output(['git', *args])


def check_source(name, mode, size):
    check_name(name)
    path = PurePosixPath(name.lower())
    if mode not in ('100644', '100755'):
        raise ValueError('Links and submodules require review')
    if (path.suffix in {'.zip', '.7z', '.rar', '.tar', '.bundle', '.blend', '.exe'}
            or path.name.endswith(('.tar.gz', '.zip.sha256'))
            or path.parts[0] in {'release-out', 'check', 'dist', 'preview'}
            or path.suffix == '.html' and (size >= 2**20 or path.name.startswith(('apex', 'fuji')))):
        raise ValueError('Keep builds, archives, captures and art masters outside Git')
    if size >= 50 * 2**20:
        raise ValueError('Large file requires asset review')


def scan(ref='HEAD'):
    git('merge-base', '--is-ancestor', BASE, ref)
    commits = git('rev-list', '--reverse', '--parents', BASE+'..'+ref).decode().splitlines()
    seen = set()
    for row in commits:
        commit, *parents = row.split()
        if not parents or git('merge-base', BASE, commit).strip().decode() != BASE:
            raise ValueError('Unexpected private or unrelated history')
        log = git('show', '-s', '--format=%ae%n%ce', commit).decode().splitlines()
        if not all(x == 'noreply'+'@github.com' or
                   re.fullmatch(r'[^@\s]+@(?:users\.)?noreply\.github\.com', x) for x in log):
            raise ValueError(f'Check commit email privacy in {commit[:10]}')
        changes = git('diff-tree', '--no-renames', '--diff-filter=AMT', '--no-commit-id',
                      '--raw', '-r', '-z', parents[0], commit).split(b'\0')
        for raw, filename in zip(changes[0::2], changes[1::2]):
            _, mode, _, oid, _ = raw.decode().split()
            name = filename.decode()
            size = int(git('cat-file', '-s', oid))
            check_source(name, mode, size)
            if (oid, name) in seen:
                continue
            seen.add((oid, name))
            found = check_stream(io.BytesIO(git('cat-file', 'blob', oid)), name)
            if found:
                raise ValueError(f'Check {commit[:10]} {name!r} for {found}')
    print(f'Source review passed for {len(commits)} commits and {len(seen)} files')


if __name__ == '__main__':
    scan()
