"""Read-only validation of pinned CI provenance and unsigned archive bytes."""
import hashlib
import json
import pathlib
import re
import stat
import sys
import zipfile

def require(condition, message):
    if not condition:
        raise ValueError(message)

def sha(data):
    return hashlib.sha256(data).hexdigest()

def verify_archive(path, pin, output):
    require(sha(path.read_bytes()) == pin["zip_sha256"], "Archive digest mismatch")
    expected = {pin["apk"], "SHA256SUMS.txt", "apk-info.txt"}
    with zipfile.ZipFile(path) as archive:
        infos = archive.infolist()
        require(len(infos) == 3 and {i.filename for i in infos} == expected, "Unexpected archive entries")
        require(all(not i.is_dir() and not stat.S_ISLNK(i.external_attr >> 16) and i.file_size < 20_000_000 for i in infos), "Unsafe archive entry")
        apk = archive.read(pin["apk"])
        require(sha(apk) == pin["apk_sha256"], "APK digest mismatch")
        manifest = archive.read("SHA256SUMS.txt").decode("ascii").splitlines()
        require(manifest == [pin["apk_sha256"] + "  " + pin["apk"]], "Checksum manifest mismatch")
        require(output.is_dir() and not (output / pin["apk"]).exists(), "Unsafe output")
        (output / pin["apk"]).write_bytes(apk)
    print("Verified pinned ZIP and individual APK SHA-256:", pin["apk_sha256"])

def verify_provenance(run, listing, pin):
    require(run["id"] == pin["run_id"] and run["run_attempt"] == pin["attempt"] and run["status"] == "completed" and run["conclusion"] == "success", "Unexpected CI run")
    require(run["head_sha"] == pin["head_sha"] and run["head_branch"] == pin["head_branch"], "Unexpected source")
    require(run["repository"]["full_name"].lower() == pin["repository"].lower(), "Unexpected repository")
    matches = [a for a in listing["artifacts"] if a["id"] == pin["artifact_id"]]
    require(len(matches) == 1, "Artifact missing")
    a = matches[0]
    require(a["name"] == pin["artifact_name"] and not a["expired"] and a["digest"] == "sha256:" + pin["zip_sha256"], "Unexpected artifact metadata")
    require(a["workflow_run"]["id"] == pin["run_id"] and a["workflow_run"]["head_sha"] == pin["head_sha"], "Unexpected artifact provenance")
    print("Verified successful CI attempt and pinned artifact provenance")

if __name__ == "__main__":
    pin = json.loads(pathlib.Path(sys.argv[1]).read_text())
    verify_provenance(json.loads(pathlib.Path(sys.argv[2]).read_text()), json.loads(pathlib.Path(sys.argv[3]).read_text()), pin)
    verify_archive(pathlib.Path(sys.argv[4]), pin, pathlib.Path(sys.argv[5]))
