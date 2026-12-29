// Real local Supabase Auth + PostgREST + Edge smoke test. No remote URLs,
// provider calls by design, real accounts, tokens in output, or service key.
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";

const BASE = "http://127.0.0.1:54321";
const ORIGIN = "https://subhasischem.github.io";
const CLASS = "74000000-0000-4000-8000-000000000001";
const accounts = {
  teacher: "teacher",
  member: "reviewed_student",
  outsider: "reviewed_student",
  revision: "revision_student",
  denied: "denied",
  admin: "admin",
};
const email = name => "cc-phase17-" + name + "@example.invalid";

export function configuration(env) {
  assert.equal(env.CC_STAGING_URL, BASE, "Only the disposable local CLI gateway is permitted");
  assert.equal(env.CC_STAGING_ACK, "synthetic-local-ai-disabled", "Confirm disposable synthetic local stack and disabled AI");
  assert.ok(env.CC_STAGING_ANON_KEY && env.CC_STAGING_PASSWORD, "Local public key and synthetic password required");
  return { key: env.CC_STAGING_ANON_KEY, password: env.CC_STAGING_PASSWORD };
}

export async function smoke(env, fetcher = fetch, report = console.log) {
  const { key, password } = configuration(env);
  const call = async (path, { token, method = "GET", body, origin } = {}) => {
    assert.ok(path.startsWith("/") && !path.startsWith("//"), "Relative endpoint required");
    const response = await fetcher(BASE + path, {
      method, redirect: "error", signal: AbortSignal.timeout(15000),
      headers: { apikey: key, ...(token ? { Authorization: "Bearer " + token } : {}),
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        ...(origin ? { Origin: origin } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    let data;
    try { data = await response.json(); } catch { data = undefined; }
    return { status: response.status, data };
  };
  const rpc = (name, token, body = {}) =>
    call("/rest/v1/rpc/" + name, { method: "POST", token, body });
  const expected = (res, status, label) =>
    assert.equal(res.status, status, label + " unexpected HTTP status");
  const tokens = {}, ids = {};
  for (const [name, role] of Object.entries(accounts)) {
    const auth = await call("/auth/v1/token?grant_type=password", {
      method: "POST", body: { email: email(name), password },
    });
    expected(auth, 200, name + " login");
    assert.ok(auth.data?.access_token && auth.data?.user?.id, "Missing synthetic Auth identity");
    assert.equal(auth.data.user.email, email(name), "Unexpected Auth identity");
    assert.ok(auth.data.user.email_confirmed_at, "Fixture account must be confirmed");
    tokens[name] = auth.data.access_token;
    ids[name] = auth.data.user.id;
    const who = await rpc("cc_workspace_role", tokens[name]);
    expected(who, 200, name + " role RPC");
    assert.ok(who.data === role, name + " role decision mismatch");
    report("PASS: " + name + " authenticates and receives expected workspace role");
  }
  assert.equal(new Set(Object.values(ids)).size, Object.keys(accounts).length, "Fixture identities overlap");
  for (const name of ["teacher", "member", "outsider", "revision", "denied"]) {
    const result = await call("/rest/v1/cc_classrooms?id=eq." + CLASS + "&select=id", { token: tokens[name] });
    expected(result, 200, name + " classroom read");
    assert.ok(Array.isArray(result.data), "Expected PostgREST array");
    const visible = result.data.length === 1 && result.data[0].id === CLASS;
    assert.equal(visible, ["teacher", "member"].includes(name), name + " classroom isolation");
    if (!visible) assert.equal(result.data.length, 0, "Unexpected classroom row");
    const audit = await rpc("cc_security_review", tokens[name]);
    expected(audit, 403, name + " denied security review");
    const quota = await rpc("cc_ai_reserve_request", tokens[name],
      { p_user: ids[name], p_daily_limit: 0 });
    // An inaccessible function may be hidden by PostgREST or explicitly denied.
    assert.ok([403, 404].includes(quota.status), name + " quota RPC not denied");
    report("PASS: " + name + " classroom visibility and sensitive RPC access");
  }
  const admin = await rpc("cc_security_review", tokens.admin);
  expected(admin, 200, "admin security review");
  assert.ok(Array.isArray(admin.data) && admin.data.some(row => row.signal === "ai_requests_reserved"), "Missing audit signal");
  report("PASS: authorized administrator sees incident review");
  const question = { mode: "tutor", language: "en", prompt: "What is an atom?" };
  const ai = (token, origin = ORIGIN) => call("/functions/v1/chemistry-ai", {
    method: "POST", token, origin, body: question,
  });
  expected(await ai(tokens.denied), 403, "denied AI access");
  expected(await ai(tokens.revision), 403, "revision-only AI access");
  expected(await ai(tokens.teacher, "https://example.invalid"), 403, "untrusted AI origin");
  for (const name of ["teacher", "member", "admin"]) {
    const result = await ai(tokens[name]);
    expected(result, 503, name + " AI capacity disabled");
    assert.ok(result.data?.error === "AI daily capacity is not configured",
      "Expected exact fail-closed capacity response; check dummy provider key and zero limit");
  }
  report("PASS: actual Edge endpoint denies ineligible roles and disables provider traffic");
  // Mutates only the already-verified synthetic fixture member. Rebuild the
  // disposable fixture for every run rather than restoring permissions blindly.
  const revoked = await rpc("cc_revoke_paid", tokens.admin, { p_user: ids.member });
  assert.ok([200, 204].includes(revoked.status), "Synthetic member revocation failed");
  const after = await rpc("cc_workspace_role", tokens.member);
  expected(after, 200, "revoked member role");
  assert.ok(after.data === "denied", "Existing member token retained access");
  const classroom = await call("/rest/v1/cc_classrooms?id=eq." + CLASS + "&select=id", { token: tokens.member });
  expected(classroom, 200, "revoked member classroom");
  assert.ok(Array.isArray(classroom.data) && classroom.data.length === 0, "Revoked member can see classroom");
  expected(await ai(tokens.member), 403, "revoked member AI");
  const audit = await rpc("cc_security_audit_report", tokens.admin, { p_days: 1, p_offset: 0 });
  expected(audit, 200, "revocation audit");
  assert.ok(Array.isArray(audit.data) && audit.data.some(row => row.event === "membership_revoked" &&
    row.actor_id === ids.admin && row.subject_id === ids.member), "Missing correct revocation audit");
  report("PASS: revocation invalidates existing session access and records audit event");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  smoke(process.env).catch(() => {
    // Do not print response bodies, tokens, emails, credentials or stack traces.
    console.error("FAIL: local staging smoke failed; inspect the last successful check and local service configuration.");
    process.exitCode = 1;
  });
}
