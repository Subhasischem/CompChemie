import test from "node:test";
import assert from "node:assert/strict";
import { createHandler } from "../supabase/functions/chemistry-ai/handler.mjs";
const origin="https://subhasischem.github.io";
const question=()=>new Request("https://example.invalid/chemistry-ai",{method:"POST",
 headers:{origin,authorization:"Bearer synthetic","content-type":"application/json"},
 body:JSON.stringify({mode:"tutor",language:"en",prompt:"What is an atom?"})});
function fixture(flag, changeAfter) {
 const calls={auth:0,role:0,quota:0,provider:0};
 const env={SUPABASE_URL:"http://example.invalid",SUPABASE_ANON_KEY:"anon",
  SUPABASE_SERVICE_ROLE_KEY:"service",OPENAI_API_KEY:"dummy",
  CC_AI_GLOBAL_DAILY_LIMIT:"3",CC_AI_EMERGENCY_STOP:flag};
 const handler=createHandler({env:name=>env[name],
  createClient:(_url,key)=>key==="anon"?{
   auth:{getUser:async()=>{calls.auth++;return {data:{user:{id:"synthetic",email_confirmed_at:"today"}}};}},
   rpc:async()=>{calls.role++;if(changeAfter==="role")env.CC_AI_EMERGENCY_STOP="1";return {data:"teacher"};}
  }:{rpc:async()=>{calls.quota++;if(changeAfter==="quota")env.CC_AI_EMERGENCY_STOP="1";return {data:"allowed"};}},
  fetcher:async()=>{calls.provider++;return Response.json({output:[{content:[{type:"output_text",text:"synthetic answer"}]}]});}});
 return {handler,calls};
}
test("enabled or malformed stop flag fails closed without Auth, quota or provider",async()=>{
 for(const value of ["1","true","", " 0","unexpected"]){
  const {handler,calls}=fixture(value);
  const response=await handler(question());
  assert.equal(response.status,503);
  assert.equal((await response.json()).error,"AI Studio is temporarily paused");
  assert.deepEqual(calls,{auth:0,role:0,quota:0,provider:0});
  assert.equal(response.headers.get("cache-control"),"no-store");
 }
});
test("unset or exact zero preserves normal authorization and reservation",async()=>{
 for(const value of [undefined,"0"]){
  const {handler,calls}=fixture(value);
  assert.equal((await handler(question())).status,200);
  assert.deepEqual(calls,{auth:1,role:1,quota:1,provider:1});
 }
});
test("pause observed after role check blocks reservation and provider",async()=>{
 const {handler,calls}=fixture("0","role");
 assert.equal((await handler(question())).status,503);
 assert.deepEqual(calls,{auth:1,role:1,quota:0,provider:0});
});
test("pause observed after reservation blocks provider without undoing charge",async()=>{
 const {handler,calls}=fixture("0","quota");
 assert.equal((await handler(question())).status,503);
 assert.deepEqual(calls,{auth:1,role:1,quota:1,provider:0});
});
test("emergency stop preserves origin and preflight boundaries",async()=>{
 const {handler,calls}=fixture("1");
 assert.equal((await handler(new Request("https://example.invalid",{method:"OPTIONS",headers:{origin}}))).status,204);
 assert.equal((await handler(new Request("https://example.invalid",{method:"POST",headers:{origin:"https://wrong.invalid"}}))).status,403);
 assert.deepEqual(calls,{auth:0,role:0,quota:0,provider:0});
});
