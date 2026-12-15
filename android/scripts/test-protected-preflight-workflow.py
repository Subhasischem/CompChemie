"""Verify the proposed manual preflight is exactly the reviewed template plus narrow gates."""
import pathlib,unittest
ROOT=pathlib.Path(__file__).resolve().parents[2]
class PreflightWorkflow(unittest.TestCase):
    def test_exact_workflow(self):
        original=(ROOT/'android/releases/android-179-protected-preflight.yml.disabled').read_text()
        expected=original.replace("false && github.event_name","github.repository == 'Subhasischem/CompChemie' && github.event_name").replace("          CC_WORKFLOW_SHA:","          CC_ACTIVATION_ENABLED: $"+ "{{ vars.CC_ACTIVATION_ENABLED }}\n          CC_WORKFLOW_SHA:").replace("          set -euo pipefail\n",'          set -euo pipefail\n          test "${CC_ACTIVATION_ENABLED:-}" != enabled\n')
        actual=(ROOT/'.github/workflows/android-179-protected-preflight.yml').read_text()
        self.assertEqual(actual,expected)
        self.assertNotIn('secrets.',actual)
        self.assertNotIn('upload-artifact',actual)
        self.assertNotIn('sign-corrected-179.sh',actual)
        self.assertNotIn('pull_request:',actual)
        self.assertIn('environment: android-release',actual)
        self.assertIn('permissions:\n  contents: read\n  actions: read',actual)
        self.assertIn('false && github.event_name',(ROOT/'android/releases/android-179-protected-signing.yml.disabled').read_text())
        self.assertFalse((ROOT/'.github/workflows/android-179-protected-signing.yml').exists())
        print('PASS: exact preflight-only workflow; signing remains inactive')
if __name__=='__main__':unittest.main()
