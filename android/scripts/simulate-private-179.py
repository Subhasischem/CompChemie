"""Simulation only: no keystore, no apksigner, no real APK signing or delivery."""
import hashlib
import json
import pathlib
import shutil
import subprocess
import tempfile

def require(ok, message):
    if not ok:
        raise ValueError(message)

def sha(data):
    return hashlib.sha256(data).hexdigest()

def gate(pin, approval, evidence, owner_recipient, certificate):
    require(approval == "SIMULATE-179:" + pin["apk_sha256"], "Explicit simulated approval required")
    for key in ("artifact_id", "run_id", "attempt", "head_sha", "zip_sha256", "apk_sha256"):
        require(evidence.get(key) == pin[key], "Pin mismatch: " + key)
    require(certificate == pin["original_certificate_sha256"], "Certificate mismatch")
    require(owner_recipient == pin["public_recipient"], "Recipient mismatch")

def simulate(pin, approval, evidence, owner_recipient, certificate, output, *, failure=None):
    gate(pin, approval, evidence, owner_recipient, certificate)
    require(not output.exists(), "Output already exists")
    with tempfile.TemporaryDirectory() as directory:
        root = pathlib.Path(directory)
        identity = root / "ephemeral-identity"
        subprocess.run(["age-keygen", "-o", str(identity)], check=True, capture_output=True)
        recipient = subprocess.check_output(["age-keygen", "-y", str(identity)], text=True).strip()
        payload = root / "dummy-signed.txt"
        payload.write_bytes(b"SIMULATION ONLY: no APK or signing key")
        cipher = root / "simulation.age"
        try:
            if failure == "encrypt":
                raise RuntimeError("Simulated encryption failure")
            subprocess.run(["age", "-r", recipient, "-o", str(cipher), str(payload)], check=True)
            require(cipher.read_bytes().startswith(b"age-encryption.org/v1\n"), "Not ciphertext")
            recovered = subprocess.check_output(["age", "-d", "-i", str(identity), str(cipher)])
            require(sha(recovered) == sha(payload.read_bytes()), "Round trip mismatch")
            if failure == "cleanup":
                raise RuntimeError("Simulated cleanup failure")
            payload.unlink()
            identity.unlink()
            require(not payload.exists() and not identity.exists(), "Plaintext cleanup failed")
            # Ciphertext is intentionally never delivered; this is a rehearsal.
            require(not output.exists(), "Unexpected delivery")
        finally:
            cipher.unlink(missing_ok=True)
    require(not root.exists(), "Temporary directory remains")
    return "Simulation passed; no real signing or delivery"
