import pathlib
import tempfile
import unittest
import zipfile
from importlib.machinery import SourceFileLoader

m = SourceFileLoader("preflight", str(pathlib.Path(__file__).with_name("preflight-179.py"))).load_module()

class ArchiveTests(unittest.TestCase):
    def check(self, extra=False, wrong_apk=False, wrong_zip=False, wrong_manifest=False):
        with tempfile.TemporaryDirectory() as d:
            root = pathlib.Path(d)
            p = root / "candidate.zip"
            name = "candidate.apk"
            data = b"dummy unsigned bytes"
            pin = {"apk": name, "apk_sha256": m.sha(data)}
            with zipfile.ZipFile(p, "w") as z:
                z.writestr(name, b"changed" if wrong_apk else data)
                z.writestr("SHA256SUMS.txt", ("0"*64 if wrong_manifest else pin["apk_sha256"]) + "  " + name + "\n")
                z.writestr("apk-info.txt", "dummy")
                if extra:
                    z.writestr("../escape", "bad")
            pin["zip_sha256"] = "0"*64 if wrong_zip else m.sha(p.read_bytes())
            if extra or wrong_apk or wrong_zip or wrong_manifest:
                with self.assertRaises(ValueError):
                    m.verify_archive(p, pin, root)
                self.assertFalse((root / name).exists())
            else:
                m.verify_archive(p, pin, root)
                self.assertEqual((root / name).read_bytes(), data)
    def test_valid(self): self.check()
    def test_extra(self): self.check(extra=True)
    def test_apk_tamper(self): self.check(wrong_apk=True)
    def test_zip_tamper(self): self.check(wrong_zip=True)
    def test_manifest(self): self.check(wrong_manifest=True)

if __name__ == "__main__":
    unittest.main()
