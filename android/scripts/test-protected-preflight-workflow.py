"""Execute the actual preflight gates without environment access or network calls."""
import hashlib
import os
from pathlib import Path
import subprocess
import tempfile
import textwrap
import unittest

ROOT = Path(__file__).resolve().parents[2]
PATH = '.github/workflows/android-179-protected-preflight.yml'
WORKFLOW = (ROOT / PATH).read_text()
REF = f'Subhasischem/CompChemie/{PATH}@refs/heads/main'
INSTALL = '      - name: Install verification tools'
GUARD = textwrap.dedent(WORKFLOW.split('        run: |\n', 1)[1].split('      - uses:', 1)[0])
CHECKOUT = WORKFLOW.split('      - name: Verify checkout\n        run: ', 1)[1].splitlines()[0]


class PreflightWorkflow(unittest.TestCase):
    def test_exact_workflow(self):
        original = (ROOT / 'android/releases/android-179-protected-preflight.yml.disabled').read_text()
        header, tail = WORKFLOW.split(INSTALL)
        # Require explicit review of any change to triggers, context bindings or steps.
        self.assertEqual(hashlib.sha256(header.encode()).hexdigest(),
                         'f91cc14fd04d10b5e403173ea01e37e90d48151bb44436aba8c08b5e39cb5548')
        self.assertEqual(tail, original.split(INSTALL)[1])
        self.assertIn('environment: android-release', header)
        self.assertIn("github.run_attempt == 1 && github.workflow_ref == '" + REF + "'", header)
        self.assertIn('permissions:\n  contents: read\n  actions: read', header)
        for forbidden in ('secrets', 'upload-artifact', 'sign-corrected', 'pull_request:',
                          'CC_APPROVED_RUN_ID', 'CC_APPROVED_EXECUTION_SHA'):
            self.assertNotIn(forbidden, WORKFLOW)
        signing = ROOT / 'android/releases/android-179-protected-signing.yml.disabled'
        self.assertIn('false && github.event_name', signing.read_text())
        self.assertFalse((ROOT / '.github/workflows/android-179-protected-signing.yml').exists())

    def test_runtime(self):
        good = dict(GITHUB_REPOSITORY='Subhasischem/CompChemie', GITHUB_EVENT_NAME='workflow_dispatch',
                    GITHUB_ACTOR='Subhasischem', CC_TRIGGER='Subhasischem', GITHUB_RUN_ATTEMPT='1',
                    CC_WORKFLOW_REF=REF, GITHUB_REF='refs/heads/main', GITHUB_RUN_ID='12345',
                    CC_PREFLIGHT_RUN_ID='12345', CC_ACTIVATION_ENABLED='',
                    CC_PREFLIGHT_SHA='a'*40, CC_WORKFLOW_SHA='a'*40, GITHUB_SHA='a'*40)

        def check(changes, allowed=False):
            with self.subTest(changes=changes):
                env = {**good, **changes}
                result = subprocess.run(['bash', '-c', GUARD], capture_output=True,
                                        env={k: v for k, v in env.items() if v is not None})
                self.assertEqual(result.returncode == 0, allowed, result.stderr)

        check({}, True)
        check({'CC_ACTIVATION_ENABLED': 'disabled'}, True)
        for key in good:
            check({key: None})
            if key != 'CC_ACTIVATION_ENABLED':
                check({key: ''})
        for key, value in dict(GITHUB_ACTOR='other', CC_TRIGGER='other', GITHUB_RUN_ATTEMPT='2',
                               GITHUB_REPOSITORY='fork/CompChemie', GITHUB_REF='refs/tags/main',
                               GITHUB_EVENT_NAME='push', CC_WORKFLOW_REF=REF.replace('preflight', 'signing'),
                               CC_ACTIVATION_ENABLED='enabled', GITHUB_RUN_ID='12346',
                               GITHUB_SHA='b'*40, CC_WORKFLOW_SHA='b'*40).items():
            check({key: value})
        for value in ('0', '012345', '12345 ', '12x', '1\n'):
            check({'CC_PREFLIGHT_RUN_ID': value, 'GITHUB_RUN_ID': value})
        for value in ('A'*40, 'a'*39, 'g'*40):
            check(dict(CC_PREFLIGHT_SHA=value, GITHUB_SHA=value, CC_WORKFLOW_SHA=value))
        print('PASS exact preflight approval and rejection cases')

    def test_checkout(self):
        with tempfile.TemporaryDirectory() as tmp:
            env = {'PATH': os.environ['PATH'], 'HOME': tmp}

            def git(*args):
                return subprocess.check_output(['git', *args], cwd=tmp, env=env, text=True).strip()

            git('init', '-q')
            git('-c', 'user.name=Fixture', '-c', 'user.email=test@example.invalid',
                'commit', '--allow-empty', '-qm', 'fixture')
            head = git('rev-parse', 'HEAD')
            for sha in (head, '0'*40):
                result = subprocess.run(['bash', '-c', CHECKOUT], cwd=tmp, env={**env, 'GITHUB_SHA': sha})
                self.assertEqual(result.returncode == 0, sha == head)

    def test_failed_download_cleanup(self):
        with tempfile.TemporaryDirectory() as tmp:
            stub = Path(tmp) / 'gh'
            stub.write_text('#!/bin/sh\necho partial\nexit 42\n')
            stub.chmod(0o700)
            env = dict(PATH=tmp + ':' + os.environ['PATH'], TMPDIR=tmp,
                       GITHUB_REPOSITORY='Subhasischem/CompChemie')
            result = subprocess.run(['bash', 'android/scripts/protected-preflight-179.sh'],
                                    cwd=ROOT, env=env)
            self.assertEqual(result.returncode, 42)
            self.assertEqual(list(Path(tmp).iterdir()), [stub])


if __name__ == '__main__':
    unittest.main(verbosity=2)
