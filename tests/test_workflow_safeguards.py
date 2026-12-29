import pathlib,re,unittest
ROOT=pathlib.Path(__file__).resolve().parents[1]/'.github/workflows'
RETIRED={'history-cutover-preflight.yml','history-exposure-audit.yml','history-owner-retirement.yml','history-release-sandbox.yml','private-content-migration.yml','private-source-archive.yml','public-working-tree-retirement.yml'}
ALLOWED={'actions/checkout@d23441a48e516b6c34aea4fa41551a30e30af803','actions/checkout@v6','actions/setup-node@v6','actions/setup-java@v5','gradle/actions/setup-gradle@v6','actions/upload-artifact@v6','actions/configure-pages@v5','actions/upload-pages-artifact@v5','actions/deploy-pages@v4'}
class Safeguards(unittest.TestCase):
 def read(self,name): return (ROOT/name).read_text()
 def test_runtime_inventory(self):
  for p in ROOT.glob('*.yml'):
   for action in re.findall(r'(?m)^\s*(?:-\s*)?uses:\s*(\S+)',p.read_text()):
    self.assertIn(action,ALLOWED,p.name)
 def test_checkout_credentials(self):
  for p in ROOT.glob('*.yml'):
   for block in re.split(r'(?m)^\s*- uses: actions/checkout@(?:v6|d23441a48e516b6c34aea4fa41551a30e30af803)\s*$',p.read_text())[1:]:
    self.assertIn('persist-credentials: false',re.split(r'(?m)^\s*- ',block,maxsplit=1)[0],p.name)
 def test_retired(self):
  for name in RETIRED:
   s=self.read(name);self.assertIn('permissions: {}',s);self.assertIn('exit 1',s);self.assertNotIn('uses:',s)
 def test_pages(self):
  s=self.read('public-shell-pages.yml')
  self.assertIn("deploy:\n    if: github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main' && inputs.confirm",s)
  self.assertIn('node scripts/verify-public-shell.cjs',s)
  self.assertNotIn('pages: write',s.split('  deploy:')[0])
  self.assertNotIn('id-token: write',s.split('  deploy:')[0])
 def test_signing(self):
  s=self.read('android-release.yml')
  self.assertIn("if: ${{ false && github.ref == 'refs/heads/main' }}",s);self.assertIn('environment: android-release',s)
  self.assertNotIn('pull_request:',s)
  self.assertLess(s.index('Require actual release unit test execution'),s.index('CC_KEYSTORE_BASE64:'))
  self.assertIn('if: inputs.publish',s)
 def test_legacy_encrypted_disabled(self):
  s=self.read('android-encrypted-test.yml')
  self.assertIn('  sign:\n    if: ${{ false && github.event_name == \'workflow_dispatch\' }}',s)
  self.assertIn('environment: android-release',s)
  self.assertIn('test-sign-encrypted-test.sh',s.split('  sign:')[0])
 def test_deletion_guards(self):
  for name in ('legacy-artifact-cleanup.yml','residual-exposure-audit.yml'):
   s=self.read(name);d=s.split('  delete:')[1]
   self.assertIn("github.ref == 'refs/heads/main' && inputs.mode == 'delete' && inputs.backup",d)
   self.assertIn('actions: write',d);self.assertNotIn('actions: write',s.split('  delete:')[0])
   self.assertIn('CONFIRM:',d)
  self.assertIn('EXPECTED_DIGEST:',self.read('residual-exposure-audit.yml'))
 def test_readonly_ci(self):
  for name in ('quality.yml','browser-qa.yml','sharing-db-qa.yml','android.yml','post-cutover-verification.yml','security-monitoring-qa.yml'):
   s=self.read(name);self.assertNotRegex(s,r'(?m)^\s+\w[\w-]*: write\s*$');self.assertNotIn('secrets.',s)
 def test_monitoring_is_disposable(self):
  s=self.read('security-monitoring-qa.yml');self.assertIn('permissions:\n  contents: read',s)
  self.assertIn('psql -h localhost',s);self.assertIn('tests/security-monitoring-db-fixture.sql',s)
  self.assertIn('tests/security-monitoring.test.mjs',s);self.assertNotIn('pull_request_target:',s)
  self.assertIn('tests/security-quota-concurrency.py',s);self.assertIn('tests/staging-local-smoke.test.mjs',s)
  self.assertIn('tests/security-recovery-rehearsal.py',s);self.assertIn('tests/security-emergency-stop.test.mjs',s)
  self.assertNotIn('actions/upload-artifact',s);self.assertNotIn('deploy-pages',s);self.assertNotIn('supabase functions deploy',s)
if __name__=='__main__':unittest.main()
