import importlib.machinery
import json
import pathlib
import tempfile
import unittest

here = pathlib.Path(__file__).parent
m = importlib.machinery.SourceFileLoader("simulation", str(here / "simulate-private-179.py")).load_module()
pin = json.loads((here.parent / "releases/1.7.9-preflight.json").read_text())

class SimulationTests(unittest.TestCase):
    def run_case(self, *, change=None, approval=None, certificate=None, recipient=None, failure=None, reject=False):
        evidence = dict(pin)
        if change:
            evidence[change] = "wrong"
        with tempfile.TemporaryDirectory() as d:
            output = pathlib.Path(d) / "delivery"
            args = (pin, approval if approval is not None else "SIMULATE-179:" + pin["apk_sha256"], evidence, recipient if recipient is not None else pin["public_recipient"], certificate if certificate is not None else pin["original_certificate_sha256"], output)
            if reject:
                with self.assertRaises((ValueError, RuntimeError)):
                    m.simulate(*args, failure=failure)
            else:
                self.assertIn("Simulation passed", m.simulate(*args))
            self.assertFalse(output.exists())
    def test_success(self): self.run_case()
    def test_approval(self): self.run_case(approval="", reject=True)
    def test_artifact(self): self.run_case(change="artifact_id", reject=True)
    def test_run(self): self.run_case(change="run_id", reject=True)
    def test_attempt(self): self.run_case(change="attempt", reject=True)
    def test_source(self): self.run_case(change="head_sha", reject=True)
    def test_zip(self): self.run_case(change="zip_sha256", reject=True)
    def test_apk(self): self.run_case(change="apk_sha256", reject=True)
    def test_certificate(self): self.run_case(certificate="wrong", reject=True)
    def test_recipient(self): self.run_case(recipient="wrong", reject=True)
    def test_encryption_failure(self): self.run_case(failure="encrypt", reject=True)
    def test_cleanup_failure(self): self.run_case(failure="cleanup", reject=True)

if __name__ == "__main__":
    unittest.main()
