"""Real logical backup/restore, strictly limited to disposable CI PostgreSQL."""
import hashlib
import os
import re
from pathlib import Path
import subprocess
import tempfile
import time

SOURCE = "security_recovery_source_qa"
DESTINATION = "security_recovery_restore_qa"
CONNECTION = ["-h", "127.0.0.1", "-p", "5432", "-U", "postgres"]
ROOT = Path(__file__).resolve().parents[1]


def command(program, *args):
    # Never inherit PGHOST, connection URLs, service files or real passwords.
    return subprocess.run(
        [program, *CONNECTION, *args],
        cwd=ROOT, env={"PATH": os.environ["PATH"], "PGPASSWORD": "test-only",
                       "PGCONNECT_TIMEOUT": "5"},
        capture_output=True, text=True, check=True, timeout=90,
    ).stdout.strip()


def archive_tool(container, program, *args, stdin=None, stdout=None):
    # Use the matching client binaries inside the exact GitHub service
    # container. Newer pg_restore versions can emit unsupported server GUCs.
    if not re.fullmatch(r"[a-f0-9]{64}", container):
        raise RuntimeError("Expected CI service container ID")
    result = subprocess.run(
        ["docker", "exec", "-i", "-e", "PGPASSWORD=test-only", container,
         program, *args], stdin=stdin, stdout=stdout if stdout is not None else subprocess.PIPE,
        stderr=subprocess.PIPE, check=True, timeout=90,
        env={"PATH": os.environ["PATH"]},
    )
    return result.stdout.decode().strip() if result.stdout is not None else ""


def execute(database, *args):
    if database not in (SOURCE, DESTINATION):
        raise ValueError("Unexpected database")
    return command("psql", "-X", "-qAt", "-d", database, "-v", "ON_ERROR_STOP=1", *args)


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def main():
    if os.environ.get("CI") != "true":
        raise SystemExit("Refusing to run outside disposable CI")
    container = os.environ.get("CC_RECOVERY_POSTGRES_CONTAINER", "")
    require(re.fullmatch(r"[a-f0-9]{64}", container), "Missing CI service container")
    for tool in ("pg_dump", "pg_restore"):
        version = archive_tool(container, tool, "--version")
        require(re.search(r"\b15\.", version), "Recovery client must match PostgreSQL 15")
    # No drops, no overwrite, no production connection. Existing names fail.
    command("createdb", "--template=template0", SOURCE)
    execute(SOURCE, "-f", "tests/security-integration-db-fixture.sql")
    require(execute(SOURCE, "-c", "SELECT marker FROM public.cc_security_qa_fixture") == "synthetic-only",
            "Missing synthetic marker")
    require(execute(SOURCE, "-c", "SELECT count(*) FROM auth.users") == "0", "Fixture is not empty")
    execute(SOURCE, "-f", "tests/security-recovery-seed.sql")
    print(execute(SOURCE, "-f", "tests/security-recovery-verify.sql").splitlines()[-1])
    with tempfile.TemporaryDirectory(prefix="cc-synthetic-recovery-") as directory:
        archive = Path(directory) / "snapshot.dump"
        started = time.monotonic()
        with archive.open("wb") as output:
            archive_tool(container, "pg_dump", *CONNECTION, "-Fc", SOURCE, stdout=output)
        require(archive.stat().st_size > 0, "Empty archive")
        checksum = digest(archive)
        print("PASS: synthetic logical backup generated and checksummed")
        # Model a committed revocation AFTER the snapshot. It must not silently
        # appear to have been recovered by a point-in-time logical backup.
        execute(SOURCE, "-c", """SET ROLE authenticated;
          SELECT set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
          SELECT public.cc_revoke_paid('10000000-0000-4000-8000-000000000004');""")
        require(execute(SOURCE, "-c", """SELECT approved FROM public.cc_memberships
          WHERE user_id='10000000-0000-4000-8000-000000000004'""") == "f", "Source change missing")
        command("createdb", "--template=template0", DESTINATION)
        require(digest(archive) == checksum, "Archive digest mismatch")
        with archive.open("rb") as input_stream:
            archive_tool(container, "pg_restore", *CONNECTION, "--exit-on-error",
                         "--single-transaction", "-d", DESTINATION, stdin=input_stream)
        require(execute(DESTINATION, "-c", "SELECT marker FROM public.cc_security_qa_fixture") == "synthetic-only",
                "Restored marker missing")
        print(execute(DESTINATION, "-f", "tests/security-recovery-verify.sql").splitlines()[-1])
        require(execute(DESTINATION, "-c", """SELECT approved FROM public.cc_memberships
          WHERE user_id='10000000-0000-4000-8000-000000000004'""") == "t", "Snapshot boundary incorrect")
        require(execute(SOURCE, "-c", """SELECT approved FROM public.cc_memberships
          WHERE user_id='10000000-0000-4000-8000-000000000004'""") == "f", "Source was modified by restore")
        print("PASS: separate restored snapshot excludes later source revocation; reconcile before reopening")
        print(f"PASS: logical recovery rehearsal completed in {time.monotonic()-started:.2f}s (synthetic only)")
    # Temp archive removed; CI service teardown removes both synthetic databases.


if __name__ == "__main__":
    main()
