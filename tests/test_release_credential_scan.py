import base64
import importlib.util
import json
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("scan", ROOT / "scripts/release-credential-scan.py")
scan = importlib.util.module_from_spec(spec)
spec.loader.exec_module(scan)


def token(role):
    def enc(obj):
        return base64.urlsafe_b64encode(json.dumps(obj).encode()).rstrip(b"=")
    return b".".join([enc({"alg":"HS256","typ":"JWT"}), enc({"role":role,"iss":"synthetic"}), b"s" * 40])


class CredentialScanTests(unittest.TestCase):
    def test_public_anon_key_is_distinguished(self):
        self.assertEqual(scan.indicators(token("anon")), [])
        self.assertEqual(scan.indicators(b"sb_" + b"publishable_" + b"a" * 30), [])

    def test_sensitive_jwt_roles(self):
        for role in ("service_role", "authenticated", "other"):
            self.assertIn("non-anon-jwt", scan.indicators(token(role)))

    def test_known_key_formats(self):
        for key, kind in [
            (b"sk-" + b"x"*30, "openai-key"),
            (b"ghp_" + b"x"*36, "github-token"),
            (b"sb_secret_" + b"x"*25, "supabase-secret"),
            (b"AKIA" + b"A"*16, "aws-access-key-id"),
            (b"-----BEGIN " + b"PRIVATE KEY-----", "private-key"),
        ]:
            self.assertIn(kind, scan.indicators(key))

    def test_placeholders_not_keys(self):
        self.assertEqual(scan.indicators(b"OPENAI_API_KEY=invalid-synthetic-test-key"), [])

    def test_sdk_and_browser_pins(self):
        for p in ROOT.glob("*.html"):
            text = p.read_text()
            if "cdn.jsdelivr.net/npm/@supabase/supabase-js@" in text:
                self.assertNotRegex(text, r"supabase-js@2(?!\.121\.0\b)")
        for name in ("booster.js", "worksheet-share.js", "supabase/functions/chemistry-ai/index.ts"):
            self.assertIn("supabase-js@2.121.0", (ROOT / name).read_text(), name)
        for name in ("browser-qa.yml", "live-production-acceptance.yml"):
            self.assertIn("playwright@1.66.1", (ROOT / ".github/workflows" / name).read_text())


if __name__ == "__main__":
    unittest.main()
