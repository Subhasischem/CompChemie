'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const BASE='https://subhasischem.github.io/CompChemie/';
const SUPA='https://xocwzadyaiqqoavdfwtr.supabase.co';
const key=/sb_publishable_[A-Za-z0-9_-]+/.exec(fs.readFileSync('protected-content-v2.js','utf8'))[0];
const paths=['index.html','worksheet.html','pyq.html','ncert.html','organic.html','physical.html','worksheet.html?tab=entrance8','exam.html','ai.html','offline.html','lab.html','classroom.html','pwa.html','shared-worksheets.html','share.html'];
async function probe(url,headers,allowed){
 const r=await fetch(url,{headers,redirect:'manual',signal:AbortSignal.timeout(20000)});
 await r.body?.cancel();
 assert(allowed.includes(r.status),'Unexpected HTTP '+r.status+' for '+new URL(url).pathname);
 return r.status;
}
(async()=>{
 const ctx=vm.createContext({});vm.runInContext(fs.readFileSync('offline-files.js','utf8'),ctx);
 const names=[...Object.keys(ctx.CC_OFFLINE_FILES),'CompChemie_PYQ_Library_v3.html','CompChemie_PYQ_Library_v4.html','CompChemie_PYQ_Source_Index_v3.json','CompChemie_PYQ_Source_Index_v4.json','CompChemie_Phase5_Android_Project.zip'];
 assert.equal(new Set(names).size,151);
 assert.equal(await probe(BASE+'membership.html',{},[200]),200);
 for(const name of names){assert(/^[A-Za-z0-9_.-]+$/.test(name));await probe(BASE+name,{},[403,404,410]);}
 console.log('Live public paths: 151/151 denied or absent (no response bodies retained)');
 for(const name of ['worksheet-engine.html','pyq-records.js','organic-data.js','xtract-01.js','physical-01.js']){
  for(const route of ['public','authenticated']){
   const status=await probe(SUPA+'/storage/v1/object/'+route+'/cc-protected-content/'+name,{apikey:key},[400,401,403,404]);
   console.log('Anonymous storage '+route+' '+name+': HTTP '+status);
  }
 }
 // Anonymous access to the membership RPC and worksheet read endpoints must be denied.
 // A nil UUID is synthetic; no existing worksheet is selected. Do not call mutating v2 RPC.
 for(const [name,body] of [['cc_membership_status',{}],['cc_read_worksheet',{share_id:'00000000-0000-0000-0000-000000000000'}]]){
  const r=await fetch(SUPA+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify(body),redirect:'manual',signal:AbortSignal.timeout(20000)});
  await r.body?.cancel();assert([401,403].includes(r.status),'Anonymous RPC not explicitly denied: '+name+' '+r.status);
  console.log('Anonymous RPC '+name+': denied '+r.status);
 }
 const b=await chromium.launch({headless:true});
 try{
  const c=await b.newContext({serviceWorkers:'block'});
  // Prevent analytics, authentication writes and any other browser mutation.
  await c.route('**/*',r=>['GET','HEAD','OPTIONS'].includes(r.request().method())?r.continue():r.abort());
  const p=await c.newPage();
  for(const path of paths){
   await p.goto(BASE+path,{waitUntil:'domcontentloaded',timeout:30000});
   await p.waitForURL(u=>u.origin===new URL(BASE).origin&&u.pathname.endsWith('/membership.html'),{timeout:20000});
   assert.equal(new URL(p.url()).searchParams.get('next'),path.split('?')[0]);
   console.log('Live guest redirect: '+path+' PASS');
  }
  await p.goto(BASE+'membership.html',{waitUntil:'domcontentloaded'});
  await c.setOffline(true);
  let loaded=false;try{await p.goto(BASE+'organic.html',{timeout:10000});loaded=true}catch{}
  assert(!loaded,'Fresh offline protected navigation unexpectedly loaded');
  console.log('Fresh offline context: protected navigation unavailable (service worker disabled; cached PWA requires owner test)');
 }finally{await b.close()}
 console.log('LIVE ANONYMOUS ACCEPTANCE PASSED; authenticated roles and installed PWA not tested');
})().catch(e=>{console.error(e.message);process.exit(1)});
