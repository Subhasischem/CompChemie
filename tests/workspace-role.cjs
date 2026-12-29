'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {stripTypeScriptTypes}=require('node:module');
const root=path.join(__dirname,'..');
const gate=fs.readFileSync(path.join(root,'access-gate.js'),'utf8');
const api=stripTypeScriptTypes(fs.readFileSync(path.join(root,'supabase/functions/chemistry-ai/index.ts'),'utf8')
 .replace(/^import \{ createClient \} from "npm:@supabase\/supabase-js@2";\r?\n/,''));
const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
const session=id=>({user:{id}});
function web({page='lab.html',role='denied',signed=true,roleError=false,deferred=null}={}){
 const root={dataset:{},removeAttribute(name){if(name==='data-cc-access')delete this.dataset.ccAccess}};
 const document={documentElement:root,body:{inert:false},readyState:'complete',hidden:false,addEventListener(){}};
 const events={},redirects=[],calls=[],store=new Map();let authListener;
 let activeSession=signed?session('synthetic-user'):null;
 const navigator={onLine:true};
 let resolveRole=deferred||(()=>Promise.resolve({data:role,error:roleError?new Error('offline'):null}));
 const ctx={document,navigator,location:{pathname:'/CompChemie/'+page,hash:'#00000000-0000-0000-0000-000000000001',replace:url=>redirects.push(url)},
  sessionStorage:{setItem:(k,v)=>store.set(k,v)},window:{supabase:{createClient:()=>({auth:{getSession:async()=>({data:{session:activeSession}}),onAuthStateChange:cb=>{authListener=cb}},rpc:async(name)=>{calls.push(name);return resolveRole()}})},addEventListener:(n,cb)=>{events[n]=cb}},
  setInterval:()=>1,clearInterval(){},setTimeout,queueMicrotask};
 vm.runInNewContext(gate,ctx);
 return {root,document,navigator,events,redirects,calls,store,
  get granted(){return root.dataset.ccAccess==='granted'},setRole(next){resolveRole=()=>Promise.resolve({data:next})},
  auth(event,id){activeSession=id?session(id):null;authListener(event,activeSession)}};
}
test('teacher, reviewed-class student and administrator can enter workspace',async()=>{
 for(const role of ['teacher','reviewed_student','admin']){
  const h=web({role});await tick();assert.equal(h.granted,true,role);
  assert.equal(h.document.body.inert,false);assert.deepEqual(h.calls,['cc_workspace_role']);
 }
});
test('revision-only student is denied all legacy routes',async()=>{
 for(const page of ['index.html','worksheet.html','pyq.html','ncert.html','organic.html','physical.html','exam.html','lab.html','offline.html','pwa.html','ai.html']){
  const h=web({page,role:'revision_student'});await tick();assert.equal(h.granted,false,page);
  assert.equal(h.document.body.inert,true);assert.deepEqual(h.redirects,['./membership.html?next='+page]);
 }
});
test('active revision student retains existing collaboration access',async()=>{
 for(const page of ['classroom.html','share.html','shared-worksheets.html']){
  const h=web({role:'revision_student',page});await tick();assert.equal(h.granted,true,page);
 }
});
test('unknown, invalid, failed and unauthenticated roles fail closed',async()=>{
 for(const options of [{role:'denied'},{role:'active'},{role:null},{role:true},{role:'teacher',roleError:true},{signed:false,role:'admin'}]){
  const h=web(options);await tick();assert.equal(h.granted,false);
  assert.equal(h.redirects.length,1);
 }
});
test('sign-out invalidates an in-flight administrator response',async()=>{
 let finish;const h=web({deferred:()=>new Promise(resolve=>{finish=resolve})});
 await tick();h.auth('SIGNED_OUT',null);finish({data:'admin'});await tick();
 assert.equal(h.granted,false);assert.equal(h.redirects.length,1);
});
test('pagehide invalidates in-flight result; resume checks current role',async()=>{
 let finish;const h=web({deferred:()=>new Promise(resolve=>{finish=resolve})});
 await tick();h.events.pagehide();finish({data:'admin'});await tick();assert.equal(h.granted,false);
 h.setRole('revision_student');h.events.pageshow({persisted:true});await tick();assert.equal(h.granted,false);assert.equal(h.redirects.length,1);
});
test('offline locks an authorized page and reconnect checks revoked role',async()=>{
 const h=web({role:'teacher'});await tick();assert.equal(h.granted,true);
 h.navigator.onLine=false;h.events.offline();assert.equal(h.granted,false);
 h.setRole('denied');h.navigator.onLine=true;h.events.online();await tick();
 assert.equal(h.granted,false);assert.equal(h.redirects.length,1);
});
test('switching accounts invalidates earlier role result',async()=>{
 let finish;const h=web({deferred:()=>new Promise(resolve=>{finish=resolve})});
 await tick();h.setRole('revision_student');h.auth('SIGNED_IN','new-student');finish({data:'admin'});
 await tick();await tick();assert.equal(h.granted,false);assert.equal(h.redirects.length,1);
});
test('worksheet link survives sign-in redirect',async()=>{
 const h=web({page:'share.html',signed:false});await tick();
 assert.equal(h.store.get('cc-member-share-hash'),'#00000000-0000-0000-0000-000000000001');
});
function edge({role,roleError=false,auth=true}){
 let handler,providerCalls=0;const calls=[];
 const env={SUPABASE_URL:'https://example.invalid',SUPABASE_SERVICE_ROLE_KEY:'synthetic-service',SUPABASE_ANON_KEY:'synthetic-anon',OPENAI_API_KEY:'synthetic-key',CC_AI_GLOBAL_DAILY_LIMIT:'20'};
 const createClient=(_url,key)=>key===env.SUPABASE_SERVICE_ROLE_KEY?{
  auth:{getUser:async()=>({data:{user:auth?{id:'synthetic-user',email_confirmed_at:'2026-01-01'}:null}})},
  rpc:async(name)=>{calls.push(name);return {data:name==='cc_ai_reserve_request'?'allowed':true}}
 }:{rpc:async(name)=>{calls.push(name);return {data:role,error:roleError?new Error('unavailable'):null}}};
 vm.runInNewContext(api,{createClient,Deno:{env:{get:name=>env[name]},serve:fn=>{handler=fn}},Request,Response,TextDecoder,AbortSignal,
 fetch:async()=>{providerCalls++;return new Response(JSON.stringify({output:[{content:[{type:'output_text',text:'Synthetic answer'}]}]}));}});
 return {calls,get providerCalls(){return providerCalls},request:()=>handler(new Request('https://example.invalid/chemistry-ai',{method:'POST',headers:{origin:'https://subhasischem.github.io',authorization:'Bearer synthetic-token'},body:JSON.stringify({mode:'tutor',language:'en',prompt:'Explain moles'})}))};
}
test('AI rejects denied and revision roles before charging quota or provider',async()=>{
 for(const role of ['revision_student','denied','active',null,true]){
  const h=edge({role});assert.equal((await h.request()).status,403);assert.deepEqual(h.calls,['cc_workspace_role']);assert.equal(h.providerCalls,0);
 }
});
test('AI permits eligible roles and still checks quota',async()=>{
 for(const role of ['admin','teacher','reviewed_student']){
  const h=edge({role});assert.equal((await h.request()).status,200);assert.equal(h.calls[0],'cc_workspace_role');assert.match(h.calls[1],/^cc_ai_(take_quota|reserve_request)$/);assert.equal(h.providerCalls,1);
 }
});
test('AI role lookup error and unverified account fail closed',async()=>{
 const h=edge({role:'admin',roleError:true});assert.equal((await h.request()).status,503);assert.equal(h.providerCalls,0);assert.equal(h.calls.length,1);
 const u=edge({role:'admin',auth:false});assert.equal((await u.request()).status,401);assert.equal(u.calls.length,0);assert.equal(u.providerCalls,0);
});
