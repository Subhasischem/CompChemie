'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {stripTypeScriptTypes}=require('node:module');

const code=stripTypeScriptTypes(fs.readFileSync(path.join(__dirname,'../supabase/functions/chemistry-ai/index.ts'),'utf8')
 .replace(/^import \{ createClient \} from "npm:@supabase\/supabase-js@2";\r?\n/,''));
function harness({limit='25',auth=true,membership='active',quota='allowed',quotaError=false}={}){
 let handler,providerCalls=0;
 const reservations=[];
 const env={SUPABASE_URL:'https://example.invalid',SUPABASE_SERVICE_ROLE_KEY:'synthetic-service',SUPABASE_ANON_KEY:'synthetic-anon',OPENAI_API_KEY:'synthetic-key',CC_AI_GLOBAL_DAILY_LIMIT:limit};
 const createClient=(_url,key)=>key===env.SUPABASE_SERVICE_ROLE_KEY?{
  auth:{getUser:async()=>auth?{data:{user:{id:'synthetic-user',email_confirmed_at:'2026-01-01'}}}:{data:{user:null},error:new Error('invalid')}},
  rpc:async(name,args)=>{reservations.push({name,args});return {data:quota,error:quotaError?new Error('unavailable'):null};}
 }:{rpc:async()=>({data:membership,error:null})};
 vm.runInNewContext(code,{createClient,Deno:{env:{get:name=>env[name]},serve:fn=>{handler=fn}},Request,Response,TextDecoder,AbortSignal,
  fetch:async()=>{providerCalls++;return new Response(JSON.stringify({output:[{content:[{type:'output_text',text:'Synthetic answer'}]}]}));}});
 return {reservations,get providerCalls(){return providerCalls;},async request({token='synthetic-token',body={mode:'tutor',language:'en',prompt:'Explain moles'}}={}){
  const headers={origin:'https://subhasischem.github.io','content-type':'application/json'};
  if(token)headers.authorization='Bearer '+token;
  return handler(new Request('https://example.invalid/chemistry-ai',{method:'POST',headers,body:JSON.stringify(body)}));
 }};
}
test('valid request reserves shared and per-user quota before provider access',async()=>{
 const h=harness(); const r=await h.request();
 assert.equal(r.status,200); assert.equal((await r.json()).answer,'Synthetic answer');
 assert.equal(h.providerCalls,1); assert.equal(h.reservations.length,1);
 assert.equal(h.reservations[0].name,'cc_ai_reserve_request');
 assert.equal(h.reservations[0].args.p_user,'synthetic-user');
 assert.equal(h.reservations[0].args.p_daily_limit,25);
});
test('missing or malformed ceiling fails closed without quota or provider call',async()=>{
 for(const limit of ['', '0','-1','1.5','10001','1e2',' 10','010','Infinity']){
  const h=harness({limit});assert.equal((await h.request()).status,503,limit);
  assert.equal(h.reservations.length,0);assert.equal(h.providerCalls,0);
 }
});
test('personal and shared ceilings deny provider calls',async()=>{
 for(const quota of ['user_limit','global_limit']){
  const h=harness({quota});assert.equal((await h.request()).status,429);
  assert.equal(h.reservations.length,1);assert.equal(h.providerCalls,0);
 }
});
test('database error and unexpected result fail closed',async()=>{
 for(const options of [{quotaError:true},{quota:null},{quota:true},{quota:'unexpected'}]){
  const h=harness(options);assert.equal((await h.request()).status,503);assert.equal(h.providerCalls,0);
 }
});
test('guest, invalid account and non-active membership never reserve quota',async()=>{
 const guest=harness();assert.equal((await guest.request({token:''})).status,401);assert.equal(guest.reservations.length,0);
 const invalid=harness({auth:false});assert.equal((await invalid.request()).status,401);assert.equal(invalid.reservations.length,0);
 for(const membership of ['pending','expired','revoked','unverified','unassigned']){
  const h=harness({membership});assert.equal((await h.request()).status,403);assert.equal(h.reservations.length,0);assert.equal(h.providerCalls,0);
 }
});
test('invalid question is rejected before capacity is reserved',async()=>{
 const h=harness();assert.equal((await h.request({body:{mode:'unsupported',language:'en',prompt:'test'}})).status,400);assert.equal(h.reservations.length,0);assert.equal(h.providerCalls,0);
});
test('administrator remains allowed with reservation',async()=>{
 const h=harness({membership:'admin'});assert.equal((await h.request()).status,200);assert.equal(h.providerCalls,1);
});
