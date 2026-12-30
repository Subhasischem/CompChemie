import test from "node:test";
import assert from "node:assert/strict";
import { configuration, smoke } from "./staging-local-smoke.mjs";

const env = { CC_STAGING_URL: "http://127.0.0.1:54321",
  CC_STAGING_ACK: "synthetic-local-ai-disabled",
  CC_STAGING_ANON_KEY: "local-public-key", CC_STAGING_PASSWORD: "synthetic" };
const roles = { teacher: "teacher", member: "reviewed_student", outsider: "reviewed_student",
  revision: "revision_student", denied: "denied", admin: "admin" };
const fake = (mutator = () => undefined) => {
  let revoked = false;
  return async (url, options) => {
  assert.equal(new URL(url).origin, env.CC_STAGING_URL);
  assert.equal(options.redirect, "error");
  const path = new URL(url).pathname;
  const actor = options.headers.Authorization?.slice(7);
  const body = options.body && JSON.parse(options.body);
  const reply = (status, data) => new Response(JSON.stringify(data), { status });
  const overridden = mutator(path, actor, options);
  if (overridden) return overridden;
  if (path === "/auth/v1/token") {
    const name = body.email.split("-")[2].split("@")[0];
    return reply(200, { access_token: name, user: { id: name, email: body.email, email_confirmed_at: "2026-01-01" } });
  }
  if (path.endsWith("/cc_workspace_role")) return reply(200, revoked && actor === "member" ? "denied" : roles[actor]);
  if (path.endsWith("/cc_classrooms")) return reply(200, (actor === "teacher" || actor === "member" && !revoked) ?
    [{ id: "74000000-0000-4000-8000-000000000001" }] : []);
  if (path.endsWith("/cc_security_review")) return actor === "admin" ?
    reply(200, [{ signal: "ai_requests_reserved" }]) : reply(403, {});
  if (path.endsWith("/cc_revoke_paid")) { revoked = true; return reply(200, null); }
  if (path.endsWith("/cc_security_audit_report")) return reply(200, [{ event: "membership_revoked", actor_id: "admin", subject_id: "member" }]);
  if (path.endsWith("/cc_ai_reserve_request")) return reply(404, {});
  if (path.endsWith("/chemistry-ai")) return options.headers.Origin !== "https://subhasischem.github.io" ||
    (["denied", "revision"].includes(actor) || revoked && actor === "member") ? reply(403, {}) :
    reply(503, { error: "AI daily capacity is not configured" });
  throw Error("Unexpected endpoint");
  };
};
test("rejects remote URLs, redirects via URL tricks, and missing acknowledgment", async () => {
  for (const url of ["https://production.supabase.co", "http://localhost:54321",
    "http://127.0.0.1:54321@evil.example", "http://127.0.0.1:54321/"]) {
    assert.throws(() => configuration({ ...env, CC_STAGING_URL: url }));
  }
  await assert.rejects(smoke({ ...env, CC_STAGING_ACK: "" }, () => {
    assert.fail("network must not be used");
  }));
});
test("accepts expected isolated Auth, role, classroom and Edge results", async () => {
  const reports = [];
  await smoke(env, fake(), msg => reports.push(msg));
  assert.equal(reports.length, 14);
});
test("fails if a nonmember can see the classroom", async () => {
  await assert.rejects(smoke(env, fake((path, actor) => path.endsWith("/cc_classrooms") &&
    actor === "outsider" ? Response.json([{ id: "74000000-0000-4000-8000-000000000001" }]) : undefined), () => {}));
});
test("fails if quota RPC is accessible or Edge provider path succeeds", async () => {
  for (const bad of ["/cc_ai_reserve_request", "/chemistry-ai"]) {
    await assert.rejects(smoke(env, fake(path => path.endsWith(bad) ? Response.json("unexpected") : undefined), () => {}));
  }
});
