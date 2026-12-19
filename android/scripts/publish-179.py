"""Create only a new 1.7.9 draft and verify GitHub's asset digests before publishing."""
import hashlib
import http.client
import json
import os
from pathlib import Path
import sys

REPO = 'Subhasischem/CompChemie'
SOURCE = '0137264e1a579f8efb2551c06af611c73b7270ad'
TAG = 'android-v1.7.9'
APK = 'CompChemie-Studio-1.7.9-release.apk'
FILES = (APK, 'SHA256SUMS.txt', 'signature.txt', 'apk-info.txt')


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def api(path, method='GET', data=None):
    upload = isinstance(data, bytes)
    host = 'uploads.github.com' if upload else 'api.github.com'
    headers = {'User-Agent': 'CompChemie-179', 'Authorization': 'Bearer ' + os.environ['GH_TOKEN'],
               'Content-Type': 'application/octet-stream' if upload else 'application/json'}
    conn = http.client.HTTPSConnection(host, timeout=60)
    try:
        body = data if upload or data is None else json.dumps(data).encode()
        conn.request(method, '/repos/' + REPO + '/' + path, body, headers)
        response = conn.getresponse()
        require(response.status in (200, 201), f'{method} {path} failed ({response.status})')
        return json.load(response)
    finally:
        conn.close()


def check():
    require(api('branches/main')['commit']['sha'] == os.environ['GITHUB_SHA'], 'main moved')
    require(not api('git/matching-refs/tags/' + TAG), 'Tag already exists')
    require(api('releases/latest')['tag_name'] == 'android-v1.7.8', 'Latest release changed')
    require(all(r['tag_name'] != TAG for r in api('releases?per_page=100')), 'Release already exists')


def verify(release, draft, digests):
    require(release['tag_name'] == TAG and release['draft'] is draft and not release['prerelease']
            and release['target_commitish'] == SOURCE, 'Wrong release identity')
    assets = release['assets']
    require(len(assets) == len(FILES) and all(a['state'] == 'uploaded' for a in assets)
            and {a['name']: a['digest'] for a in assets} == digests, 'Unexpected assets or digests')


def publish(root):
    check()
    require(sorted(p.name for p in root.iterdir()) == sorted(FILES), 'Unexpected file')
    require(all((root / f).is_file() and not (root / f).is_symlink() for f in FILES), 'Unsafe file')
    files = {f: (root / f).read_bytes() for f in FILES}
    digests = {f: 'sha256:' + hashlib.sha256(data).hexdigest() for f, data in files.items()}
    require(files['SHA256SUMS.txt'] == (digests[APK][7:] + '  ' + APK + '\n').encode(), 'APK changed')
    notes = ('This update corrects the installed version display and compares version numbers '
             'numerically, including 1.7.10 and later.\n\nDownload **' + APK + '** and install it '
             'over your existing app. Keep your app data. If Android rejects the update, stop '
             'without uninstalling.\n\nAPK SHA-256 `' + digests[APK][7:] + '`')
    draft = api('releases', 'POST', dict(tag_name=TAG, target_commitish=SOURCE, draft=True,
                                         prerelease=False, name='CompChemie Studio 1.7.9', body=notes))
    require(draft['draft'] and draft['tag_name'] == TAG, 'Wrong draft')
    path = 'releases/' + str(int(draft['id']))
    for name, data in files.items():
        api(path + '/assets?name=' + name, 'POST', data)
    verify(api(path), True, digests)
    require(not api('git/matching-refs/tags/' + TAG), 'Tag collision')
    require(api('branches/main')['commit']['sha'] == os.environ['GITHUB_SHA'], 'main moved')
    api(path, 'PATCH', {'draft': False, 'make_latest': 'true'})
    verify(api(path), False, digests)
    require(api('git/ref/tags/' + TAG)['object']['sha'] == SOURCE, 'Wrong tag target')
    print('Verified release metadata', TAG, digests[APK])


if __name__ == '__main__':
    require(os.environ['GITHUB_REPOSITORY'] == REPO and os.environ['GITHUB_RUN_ATTEMPT'] == '1'
            and os.environ['GITHUB_WORKFLOW_REF'] ==
            REPO + '/.github/workflows/android-179-public-release.yml@refs/heads/main', 'Wrong run')
    if sys.argv[1:] == ['check']:
        check()
    elif sys.argv[1:] == ['publish']:
        publish(Path(os.environ['RUNNER_TEMP']) / 'release-179')
    else:
        raise ValueError('Expected check or publish')
