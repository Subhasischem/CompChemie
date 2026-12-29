import test from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {withSecurityTelemetry,summarizeSecurityEvents} from "../supabase/functions/chemistry-ai/security-telemetry.mjs";
const now=1800000000000;
const makeEvent=(outcome,at=now)=>({schema:"cc-security-v1",service:"chemistry-ai",outcome,at});
test("outcomes use only fixed fields, never inspect request or response contents",async()=>{
 const records=[];let status=200;
 const request={method:"POST",get headers(){throw Error("headers inspected");},get body(){throw Error("body inspected");},get url(){throw Error("URL inspected");}};
 const handler=withSecurityTelemetry(async()=>new Response("synthetic-secret",{status}),{clock:()=>now,write:line=>records.push(JSON.parse(line))});
 for(const [code,event] of [[200,"success"],[400,"invalid_request"],[401,"auth_denied"],[403,"access_denied"],[429,"quota_denied"],[502,"backend_failure"]]){
  status=code;const response=await handler(request);assert.equal(response.status,code);assert.equal(await response.text(),"synthetic-secret");assert.deepEqual(records.at(-1),makeEvent(event));
 }
 assert.ok(!JSON.stringify(records).includes("synthetic-secret"));
});
test("preflight is not logged; telemetry failure cannot change authorization or response",async()=>{
 let count=0;const h=withSecurityTelemetry(async()=>new Response(null,{status:403}),{write:()=>{count++;throw Error("broken log sink");}});
 assert.equal((await h({method:"OPTIONS"})).status,403);assert.equal(count,0);
 assert.equal((await h({method:"POST"})).status,403);assert.equal(count,1);
});
test("uncaught handler exceptions log only a fixed failure event, not exception details",async()=>{
 const records=[];const h=withSecurityTelemetry(async()=>{throw Error("synthetic secret");},{clock:()=>now,write:line=>records.push(JSON.parse(line))});
 await assert.rejects(h({method:"POST"}),/synthetic secret/);assert.deepEqual(records,[makeEvent("backend_failure")]);
});
test("per-worker log cap emits one suppression marker and resets next window",async()=>{
 let time=now;const records=[];const h=withSecurityTelemetry(async()=>new Response(null,{status:401}),{limit:2,clock:()=>time,write:line=>records.push(JSON.parse(line))});
 for(let i=0;i<10;i++)await h({method:"POST"});
 assert.deepEqual(records.map(r=>r.outcome),["auth_denied","auth_denied","log_suppressed"]);
 time+=10000;await h({method:"POST"});assert.equal(records.at(-1).outcome,"auth_denied");assert.equal(records.length,4);
});
test("rolling review flags thresholds, ignores old and future events, never identifies users",()=>{
 const events=[...Array(20).fill(makeEvent("auth_denied")),...Array(10).fill(makeEvent("quota_denied")),...Array(5).fill(makeEvent("backend_failure")),...Array(25).fill(makeEvent("invalid_request")),makeEvent("log_suppressed"),makeEvent("auth_denied",now-901000),makeEvent("backend_failure",now+1000)];
 const summary=summarizeSecurityEvents(events,now);assert.equal(summary.ignored,2);assert.equal(summary.counts.auth_denied,20);assert.ok(summary.signals.every(s=>s.attention));
 assert.ok(summarizeSecurityEvents([makeEvent("success")],now).signals.every(s=>!s.attention));
});
test("review rejects extra fields, unknown event codes, service and timestamps",()=>{
 for(const event of [null,{...makeEvent("success"),token:"synthetic secret"},makeEvent("success",now+1),makeEvent("arbitrary"),{...makeEvent("success"),service:"other"}])assert.throws(()=>summarizeSecurityEvents([event],now),/Invalid security event schema/);
});
test("CLI accepts sanitized NDJSON and does not echo invalid exports",()=>{
 const cli="scripts/review-ai-security.mjs";const event=makeEvent("success",Math.floor(Date.now()/1000)*1000);
 const ok=spawnSync(process.execPath,[cli],{input:JSON.stringify(event)+"\n",encoding:"utf8"});
 assert.equal(ok.status,0,ok.stderr);assert.equal(JSON.parse(ok.stdout).counts.success,1);
 const rejected=spawnSync(process.execPath,[cli],{input:JSON.stringify({...event,token:"synthetic-secret"}),encoding:"utf8"});
 assert.equal(rejected.status,1);assert.ok(!rejected.stderr.includes("synthetic-secret"));assert.equal(rejected.stdout,"");
});
