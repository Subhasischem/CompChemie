"""Exercise release guards and draft publication with no credentials or network."""
import hashlib
import importlib.util
import os
from pathlib import Path
import subprocess
import tempfile
import textwrap
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('release', Path(__file__).with_name('publish-179.py'))
release = importlib.util.module_from_spec(spec)
spec.loader.exec_module(release)
path = '.github/workflows/android-179-public-release.yml'
workflow = Path(path).read_text()


class Tests(unittest.TestCase):
    def test_guards(self):
        self.assertIn('environment: android-release', workflow)
        self.assertIn('github.run_attempt == 1', workflow)
        self.assertEqual(workflow.count('secrets.'), 4)
        self.assertLess(workflow.index('publish-179.py check'), workflow.index('secrets.'))
        self.assertNotIn('upload-artifact', workflow)
        subprocess.run(['bash', '-n', 'android/scripts/sign-public-179.sh'], check=True)
        guard = textwrap.dedent(workflow.split('        run: |\n', 1)[1].split('      - uses:', 1)[0])
        good = dict(CC_ACTIVATION_ENABLED='enabled', CC_CONFIRM='PUBLISH-179-16787643575',
                    GITHUB_REPOSITORY=release.REPO, GITHUB_EVENT_NAME='workflow_dispatch',
                    GITHUB_REF='refs/heads/main', GITHUB_ACTOR='Subhasischem', CC_TRIGGER='Subhasischem',
                    GITHUB_RUN_ATTEMPT='1', CC_WORKFLOW_REF=release.REPO+'/'+path+'@refs/heads/main',
                    CC_APPROVED_RUN_ID='12345', GITHUB_RUN_ID='12345', CC_APPROVED_EXECUTION_SHA='b'*40,
                    GITHUB_SHA='b'*40, CC_WORKFLOW_SHA='b'*40)
        subprocess.run(['bash', '-c', guard], env=good, check=True)
        for key in good:
            for bad in ('', '2'):
                result = subprocess.run(['bash', '-c', guard], env={**good, key: bad})
                self.assertNotEqual(result.returncode, 0, key)

    def simulate(self, failure=None):
        assets = []
        published = False

        def api(endpoint, method='GET', data=None):
            nonlocal published
            if endpoint == 'branches/main':
                return {'commit': {'sha': 'test'}}
            if endpoint.startswith('git/matching-refs'):
                return [1] if failure == 'collision' else []
            if endpoint == 'releases/latest':
                return {'tag_name': 'android-v1.7.8'}
            if endpoint.startswith('releases?'):
                return []
            if endpoint == 'releases':
                self.assertTrue(data['draft'])
                return {**data, 'id': 123}
            if endpoint.startswith('releases/123/assets?'):
                digest = hashlib.sha256(data).hexdigest()
                assets.append(dict(name=endpoint.split('=')[1], state='uploaded', digest='sha256:'+digest))
                return {}
            if endpoint == 'releases/123':
                if method == 'PATCH':
                    self.assertIsNone(failure)
                    self.assertFalse(data['draft'])
                    published = True
                if failure == 'digest':
                    assets[0]['digest'] = 'changed'
                return dict(draft=not published, tag_name=release.TAG, prerelease=False,
                            target_commitish=release.SOURCE, assets=assets)
            self.assertEqual(endpoint, 'git/ref/tags/'+release.TAG)
            return {'object': {'sha': release.SOURCE}}

        with tempfile.TemporaryDirectory() as tmp, patch.object(release, 'api', api), \
                patch.dict(os.environ, {'GITHUB_SHA': 'test'}):
            root = Path(tmp)
            for name in release.FILES:
                (root / name).write_bytes(b'fixture')
            (root / 'SHA256SUMS.txt').write_text(hashlib.sha256(b'fixture').hexdigest()+'  '+release.APK+'\n')
            if failure == 'extra':
                (root / 'unexpected').touch()
            if failure == 'tamper':
                (root / release.APK).write_bytes(b'changed')
            if failure:
                with self.assertRaises(RuntimeError):
                    release.publish(root)
            else:
                release.publish(root)
            self.assertEqual(published, failure is None)

    def test_publish(self):
        for fault in (None, 'digest', 'collision', 'extra', 'tamper'):
            with self.subTest(fault=fault):
                self.simulate(fault)


if __name__ == '__main__':
    unittest.main()
