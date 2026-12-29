"""Race real PostgreSQL sessions in the disposable integrated CI database."""
import concurrent.futures
import os
import subprocess
import threading
from collections import Counter

DATABASE = "security_integration_qa"
USERS = [f"70000000-0000-4000-8000-{i:012d}" for i in range(1, 4)]


def sql(statement):
    # Deliberately cannot accept a database URL, hostname, or production secret.
    result = subprocess.run(
        ["psql", "-X", "-qAt", "-h", "127.0.0.1", "-p", "5432", "-U",
         "postgres", "-d", DATABASE, "-v", "ON_ERROR_STOP=1", "-c",
         "SET statement_timeout='15s'; " + statement],
        env={"PATH": os.environ["PATH"], "PGPASSWORD": "test-only",
             "PGCONNECT_TIMEOUT": "5"},
        capture_output=True, text=True, check=True, timeout=25,
    )
    return result.stdout.strip()


def reserve(user, limit):
    return sql(f"SET ROLE service_role; SELECT public.cc_ai_reserve_request('{user}',{limit});")


def race(users, limit, expected):
    barrier = threading.Barrier(len(users), timeout=10)

    def attempt(user):
        barrier.wait()
        return reserve(user, limit)

    with concurrent.futures.ThreadPoolExecutor(max_workers=len(users)) as pool:
        results = Counter(pool.map(attempt, users))
    assert results == Counter(expected), (results, expected)
    print(f"PASS: {len(users)} concurrent sessions; {dict(results)}")


def counters(expected_global, expected_users):
    actual = sql("""
        SELECT used FROM public.cc_ai_global_daily
        WHERE day=(now() AT TIME ZONE 'UTC')::date;
    """)
    assert actual == str(expected_global), actual
    actual = sql("""
        SELECT coalesce(sum(used),0) FROM public.cc_ai_daily
        WHERE day=(now() AT TIME ZONE 'UTC')::date;
    """)
    assert actual == str(expected_global), actual
    for user, expected in zip(USERS, expected_users):
        if expected is None:
            continue
        actual = sql(f"""SELECT coalesce(sum(used),0) FROM public.cc_ai_daily
            WHERE user_id='{user}' AND day=(now() AT TIME ZONE 'UTC')::date;""")
        assert actual == str(expected), (user, actual, expected)


def main():
    if os.environ.get("CI") != "true":
        raise SystemExit("Refusing to run outside disposable CI.")
    assert sql("SELECT current_database()") == DATABASE
    assert sql("SELECT marker FROM public.cc_security_qa_fixture") == "synthetic-only"
    assert sql("SELECT count(*) FROM auth.users") == "0"
    assert sql("SELECT count(*) FROM public.cc_ai_daily") == "0"
    assert sql("SELECT count(*) FROM public.cc_ai_global_daily") == "0"
    day = sql("SELECT (now() AT TIME ZONE 'UTC')::date")
    for user in USERS:
        sql(f"INSERT INTO auth.users(id,email_confirmed_at) VALUES('{user}',now())")
    a, b, c = USERS
    for _ in range(9):
        assert reserve(a, 10) == "allowed"
    race([b, c] * 6, 10, {"allowed": 1, "global_limit": 11})
    counters(10, [9, None, None])
    race([a] * 12, 30, {"allowed": 1, "user_limit": 11})
    counters(11, [10, None, None])
    race([b, c] * 6, 12, {"allowed": 1, "global_limit": 11})
    counters(12, [10, None, None])
    assert sql("SELECT (now() AT TIME ZONE 'UTC')::date") == day, "UTC day changed: rerun"
    print("PASS: global and per-user counters agree after all reservation races")


if __name__ == "__main__":
    main()
