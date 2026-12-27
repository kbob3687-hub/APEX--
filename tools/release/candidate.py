"""Fetch a reviewed build only from this repository's release workflow at this commit."""
import argparse
import json
import re
from pathlib import Path
from ship import REPO, command, must, verify_tag, verify, sha


def validate_run(run, ref):
    must(run['repository']['full_name'] == REPO
         and run['head_repository']['full_name'] == REPO
         and run['head_sha'] == ref and run['head_branch'] == 'main'
         and run['path'] == '.github/workflows/release.yml'
         and run['event'] == 'workflow_dispatch' and run['conclusion'] == 'success',
         'Expected a successful build from this workflow and the same main commit')


def fetch(tag, run_id):
    verify_tag(tag)
    must(re.fullmatch('[1-9][0-9]{0,19}', run_id), 'Expected the numeric prepare run ID')
    run = json.loads(command('gh', 'api', f'repos/{REPO}/actions/runs/{run_id}'))
    ref = command('git', 'rev-parse', 'HEAD')
    validate_run(run, ref)
    dest = Path('release-out') / tag
    must(not dest.exists(), 'Use an empty destination')
    command('gh', 'run', 'download', run_id, '--repo', REPO, '--name', 'candidate-'+tag,
            '--dir', str(dest))
    m = verify(dest, dest/'assets')
    must(m['tag'] == tag and m['ref'] == ref and m['notes'] == sha(dest/'notes.md'),
         'Unexpected build, commit or release notes')
    print('Verified candidate', tag, ref, m['player'])


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('tag')
    parser.add_argument('run_id')
    args = parser.parse_args()
    fetch(args.tag, args.run_id)
