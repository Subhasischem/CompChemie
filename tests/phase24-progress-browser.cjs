'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const base='http://localhost:8765/';
const mock=`window.qaCallbacks=[];window.qaUser=sessionStorage.getItem('qa-user')||'A';window.qaSwitch=id=>{window.qaUser=id;sessionStorage.setItem('qa-user',id);for(const cb of window.qaCallbacks)cb('SIGNED_IN',{user:{id},access_token:'qa-token'})};window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:{user:{id:window.qaUser},access_token:'qa-token'}}}),onAuthStateChange:cb=>window.qaCallbacks.push(cb)},rpc:async name=>({data:name==='cc_visible_notices'?[]:'admin'})})};`;
const asset='data:image/svg+xml;base64,'+Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="240"><text x="30" y="80">Synthetic chemistry question</text></svg>').toString('base64');
const bank={records:['Equilibrium','Solutions'].map((chapter,j)=>({id:'QA-'+j,no:j+1,chapter,exam:'NEET',year:2026,kind:'single',layout:'isolated',answer_spec:['A'],assets:['qa'+j],pages:[1],source:'QA',method:'synthetic'})),assets:{qa0:asset,qa1:asset}};
(async()=>{const browser=await chromium.launch({headless:true});try{
 const c=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});await c.route('**/*',r=>{
  const u=r.request().url();
  if(u.startsWith('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@'))return r.fulfill({body:mock,contentType:'application/javascript'});
  if(u.includes('/storage/v1/object/authenticated/cc-protected-content/')){const headers={'access-control-allow-origin':'*','access-control-allow-methods':'GET, OPTIONS','access-control-allow-headers':'apikey,authorization'};if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers});return r.fulfill({headers,contentType:'application/javascript',body:u.endsWith('/pyq-records.js')?'window.CC_PYQ='+JSON.stringify(bank):'/* QA shard */'});}
  if(u.startsWith(base))return r.continue();return r.abort();
 });
 const p=await c.newPage();const granted=()=>p.waitForFunction(()=>document.documentElement.dataset.ccAccess==='granted'&&CCLearn.account());
 await p.goto(base+'index.html');await granted();
 await p.evaluate(()=>{localStorage.setItem('cc-premium-history-v1',JSON.stringify([{module:'pyq',chapter:'Legacy private label',correct:100,total:100}]));localStorage.setItem('cc-pro-goal-v1','100')});
 await p.reload();await granted();assert.equal(await p.locator('#ccSessions').innerText(),'0');assert.equal(await p.locator('#ccGoal').inputValue(),'20');assert.ok(!(await p.locator('main').innerText()).includes('Legacy private label'));
 await p.locator('#ccGoal').selectOption('30');assert.equal(await p.locator('#ccDaily').innerText(),'0 / 30');
 await p.goto(base+'pyq.html');await p.locator('#cc-bank-load[data-ready=true]').waitFor();await granted();await p.locator('#qty').fill('2');await p.locator('#browse').click();await p.locator('#opts button').filter({hasText:/^A$/}).click();await p.locator('#check').click();await p.locator('#next').click();await p.locator('#finish').click();
 const history=await p.evaluate(()=>CCLearn.read().history);assert.equal(history.length,1);assert.equal(history[0].total,2);assert.equal(history[0].correct,1);assert.deepEqual(history[0].chapters.map(x=>[x.chapter,x.correct,x.total]),[['Equilibrium',1,1],['Solutions',0,1]]);
 await p.evaluate(()=>CCLearn.record(CCLearn.account(),{module:'pyq',chapter:'Equilibrium',correct:1,total:10,seconds:60,chapters:[{chapter:'Equilibrium',chapterId:'Equilibrium',correct:1,total:10}]}));
 await p.goto(base+'exam.html');await p.locator('#cc-bank-load[data-ready=true]').waitFor();await granted();await p.locator('#count').fill('1');await p.locator('#chapter').selectOption('Solutions');await p.locator('#start').click();await p.locator('#opts button').filter({hasText:/^A$/}).click();p.once('dialog',d=>d.accept());await p.locator('#submit').click();assert.equal(await p.evaluate(()=>CCLearn.read().history[0].module),'exam');
 await p.goto(base+'index.html');await granted();assert.equal(await p.locator('#ccSessions').innerText(),'3');assert.equal(await p.locator('#ccAttempted').innerText(),'13');assert.equal(await p.locator('#ccGoal').inputValue(),'30');assert.match(await p.locator('#ccMastery').innerText(),/Review priority/);assert.match(await p.locator('#ccMastery').innerText(),/Build evidence/);assert.match(await p.locator('#ccRevision').innerText(),/Equilibrium/);
 await p.screenshot({path:'qa-output/phase24-dashboard.png',fullPage:true});
 await p.evaluate(()=>qaSwitch('B'));await p.waitForFunction(()=>CCLearn.account()==='B');assert.equal(await p.locator('#ccSessions').innerText(),'0');assert.equal(await p.locator('#ccGoal').inputValue(),'20');assert.ok(!(await p.locator('#ccMastery').innerText()).includes('Equilibrium'));
 await p.evaluate(()=>qaSwitch('A'));await p.waitForFunction(()=>CCLearn.account()==='A');assert.equal(await p.locator('#ccSessions').innerText(),'3');assert.equal(await p.locator('#ccGoal').inputValue(),'30');
 await p.locator('#ccRevision a').filter({hasText:'Equilibrium'}).first().click();await p.locator('#cc-bank-load[data-ready=true]').waitFor();assert.equal(await p.locator('#chapter').inputValue(),'Equilibrium');
 await p.goto(base+'index.html');await granted();p.once('dialog',d=>d.accept());await p.locator('#ccClearProgress').click();assert.equal(await p.locator('#ccSessions').innerText(),'0');assert.equal(await p.locator('#ccGoal').inputValue(),'30');assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('cc-premium-history-v1'))[0].chapter),'Legacy private label');
 console.log('PASS Phase 2.4: actual mixed PYQ results, timed mock aggregate, recommendations and chapter links, goals, account switch/redaction, local reset and legacy record retention');
 }finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
