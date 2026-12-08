'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{const b=await chromium.launch({headless:true});try{const p=await b.newPage({serviceWorkers:'block'});let state='pending',signed=true;
await p.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2',r=>r.fulfill({contentType:'application/javascript',body:'window.supabase={createClient(){return {auth:{getSession:async()=>({data:{session:'+ (signed?"{user:{id:'qa'}}":"null") +'}}),onAuthStateChange(){}},rpc:async()=>({data:'+JSON.stringify(state)+'})}}};'}));
const base='http://localhost:8765/';for(const s of ['pending','expired','revoked','unverified']){state=s;await p.goto(base+'lab.html');await p.waitForURL('**/membership.html?next=lab.html');assert.equal(await p.locator('#member-links').isVisible(),false)}
signed=false;await p.goto(base+'index.html');await p.waitForURL('**/membership.html?next=index.html');signed=true;
for(const s of ['admin','active']){state=s;await p.goto(base+'lab.html');await p.waitForFunction(()=>document.documentElement.dataset.ccAccess==='granted');assert.equal(await p.locator('body').isVisible(),true)}
console.log('PASS: guest, pending, expired, revoked and unverified denied; active and administrator allowed (mock server).');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exit(1)});
