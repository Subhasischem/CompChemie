'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{const b=await chromium.launch({headless:true});try{const p=await b.newPage({serviceWorkers:'block'});p.setDefaultTimeout(12000);p.on('pageerror',e=>console.error(e.message));
await p.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2',r=>r.fulfill({contentType:'application/javascript',body:`window.supabase={createClient(){let user='admin',fn;return {auth:{getSession:async()=>{await new Promise(r=>setTimeout(r,30));return {data:{session:user?{user:{id:user}}:null}}},onAuthStateChange(cb){fn=cb;setTimeout(()=>cb('SIGNED_IN',{user:{id:user}}),0);window.switchUser=id=>{user=id;fn(id?'SIGNED_IN':'SIGNED_OUT',id?{user:{id}}:null)};}},rpc:async name=>user==='admin'?{data:name==='cc_reach_report'?['first_month','return_day','pending','converted'].map(metric=>({day:new Date().toISOString().slice(0,10),metric,source:metric==='first_month'?'whatsapp':'none',total:metric==='first_month'||metric==='pending'?2:1})):[{day:'2026-12-07',platform:'web',module:'home',event:'page_view',total:3}]}:{error:{code:'42501'}}}}};`}));
await p.route('https://api.github.com/repos/Subhasischem/CompChemie/releases?per_page=100',r=>r.fulfill({json:[],headers:{'access-control-allow-origin':'*'}}));
await p.goto('http://localhost:8765/analytics-access-20261207.html');await p.getByText('Online dashboard · revision 2026-12-07 B').waitFor();await p.getByText('Administrator verified · aggregate counts only').waitFor();assert.equal(await p.locator('#report').isVisible(),true);
await p.getByText('WhatsApp · 2').waitFor();
assert.equal(await p.locator('#reach strong').first().innerText(),'3');
assert.equal(await p.locator('#reach strong').last().innerText(),'50.0%');
await p.evaluate(()=>window.switchUser('student'));await p.getByText('Administrator access required.').waitFor();assert.equal(await p.locator('#report').isVisible(),false);assert.equal(await p.locator('#metrics').innerText(),'');assert.equal(await p.locator('#reach').innerText(),'');
await p.evaluate(()=>window.switchUser('admin'));await p.getByText('Administrator verified · aggregate counts only').waitFor();
await p.evaluate(()=>window.switchUser(null));await p.getByText('Sign in with your administrator account.').waitFor();assert.equal(await p.locator('#report').isVisible(),false);
console.log('PASS: startup auth race, account changes and signed-out report clearing (mock server).');
// Run against local fixtures on a simulated production origin. Block all real network calls.
const visitor=await b.newPage({serviceWorkers:'block',viewport:{width:390,height:844}});
visitor.setDefaultTimeout(12000);const calls=[];
await visitor.route('**/*',async r=>{
 const u=new URL(r.request().url());
 if(u.hostname==='cdn.jsdelivr.net')return r.fulfill({contentType:'application/javascript',body:
  'window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:null}}),onAuthStateChange(){}}})}'});
 if(u.hostname==='xocwzadyaiqqoavdfwtr.supabase.co'){
   if(r.request().method()==='POST')calls.push(r.request().postDataJSON());
   return r.fulfill({body:'true',contentType:'application/json',headers:{'access-control-allow-origin':'*','access-control-allow-headers':'apikey,content-type','access-control-allow-methods':'POST,OPTIONS'}});
 }
 const file=u.pathname.split('/').pop();
 if(u.hostname!=='subhasischem.github.io')return r.abort();
 if(file==='index.html')return r.fulfill({contentType:'text/html',body:'<script defer src="./access-gate.js"></script><body></body>'});
 if(['access-gate.js','membership.html','membership.js','traffic.js','traffic.css','membership.css'].includes(file))
   return r.fulfill({path:'public-shell-preview/'+file});
 return r.abort();
});
await visitor.goto('https://subhasischem.github.io/CompChemie/index.html?utm_source=whatsapp&private=hidden');
await visitor.waitForURL('**/membership.html?next=index.html#cc-source=whatsapp');
const allow=visitor.getByRole('button',{name:'Allow optional analytics'});
await allow.waitFor();assert.equal(calls.length,0);
await allow.click();
await visitor.waitForFunction(()=>localStorage.getItem('cc-reach-v2')?.includes('day'));
assert.deepEqual(calls,[{p_metric:'first_month',p_source:'whatsapp'}]);
await visitor.reload();
await visitor.getByRole('button',{name:'Decline / turn off'}).click();
assert.equal(await visitor.evaluate(()=>localStorage.getItem('cc-reach-v2')),null);
assert.equal(calls.length,1);
console.log('PASS: opt-in membership redirect, tagged referral, deduplication and withdrawal');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exit(1)});
