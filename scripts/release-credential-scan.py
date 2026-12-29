"""Narrow, offline high-confidence credential scan of the tracked checkout.

Never prints matching values or file excerpts. Not a history/hosted secret scan.
"""
import base64
import json
from pathlib import Path
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
PATTERNS = {
    "openai-key": rb"\bsk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{25,}\b",
    "github-token": rb"\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{50,})\b",
    "supabase-secret": rb"\bsb_secret_[A-Za-z0-9_-]{20,}\b",
    "aws-access-key-id": rb"\b(?:AKIA|ASIA)[A-Z0-9]{16}\b",
    "private-key": rb"-----BEGIN (?:RSA |EC |OPENSSH |DSA |ENCRYPTED )?PRIVATE KEY-----",
}
JWT = re.compile(rb"\beyJ[A-Za-z0-9_-]{10,}\.(eyJ[A-Za-z0-9_-]{10,})\.[A-Za-z0-9_-]{20,}\b")


def indicators(data):
    hits = {name for name, pattern in PATTERNS.items() if re.search(pattern, data)}
    for match in JWT.finditer(data):
        payload = match.group(1)
        try:
            decoded = json.loads(base64.urlsafe_b64decode(payload + b"=" * (-len(payload) % 4)))
        except (ValueError, UnicodeError):
            hits.add("unclassified-jwt")
            continue
        # Legacy public Supabase anon JWTs are designed for client visibility.
        # All other JWT-like strings are treated as potentially sensitive.
        if not isinstance(decoded, dict) or decoded.get("role") != "anon":
            hits.add("non-anon-jwt")
    return sorted(hits)


def main():
    names = subprocess.check_output(["git", "ls-files", "-z"], cwd=ROOT).split(b"\0")
    count, findings = 0, 0
    for raw in filter(None, names):
        name = raw.decode("utf-8")
        path = ROOT / name
        if path.is_symlink() or not path.is_file() or path.stat().st_size > 16 * 1024 * 1024:
            print("FAIL: tracked path cannot be safely scanned:", json.dumps(name))
            findings += 1
            continue
        count += 1
        for kind in indicators(path.read_bytes()):
            print("REVIEW:", kind, json.dumps(name))
            findings += 1
    print(f"Tracked files scanned: {count}; indicators requiring review: {findings}")
    return 1 if findings else 0


if __name__ == "__main__":
    sys.exit(main())
