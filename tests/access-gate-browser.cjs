'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{const b=await chromium.launch({headless:true});try{const p=await b.newPage({serviceWorkers:'block'});let state='pending',signed=true;
await p.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2',r=>r.fulfill({contentType:'application/javascript',body:'window.supabase={createClient(){return {auth:{getSession:async()=>({data:{session:'+ (signed?"{user:{id:'qa'}}":"null") +'}}),onAuthStateChange(){}},rpc:async()=>({data:'+JSON.stringify(state)+'})}}};'}));
const base='http://localhost:8765/';for(const s of ['pending','expired','revoked','unverified']){state=s;await p.goto(base+'lab.html');await p.waitForURL('**/membership.html?next=lab.html');assert.equal(await p.locator('#member-links').isVisible(),false)}
signed=false;await p.goto(base+'index.html');await p.waitForURL('**/membership.html?next=index.html');signed=true;
for(const s of ['admin','active']){state=s;await p.goto(base+'lab.html');await p.waitForFunction(()=>document.documentElement.dataset.ccAccess==='granted');assert.equal(await p.locator('body').isVisible(),true)}
console.log('PASS: guest, pending, expired, revoked and unverified denied; active and administrator allowed (mock server).');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exit(1)});

async function landing(){
 const browser=await chromium.launch({headless:true});
 try{
  const p=await browser.newPage({serviceWorkers:'block',viewport:{width:390,height:844}});
  p.setDefaultTimeout(10000);
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  const base='http://localhost:8765/';
  let state='guest';
  await p.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2',r=>r.fulfill({
   contentType:'application/javascript',body:`const access=${JSON.stringify(state)};
   window.calls=[];
   window.supabase={createClient:()=>({auth:{
    getSession:async()=>({data:{session:access==='guest'?null:{user:{id:'qa'}}}}),
    onAuthStateChange(){},
    signUp:async()=>{calls.push('signup');return {data:{session:null}}},
    signInWithPassword:async()=>{calls.push('login');return {error:{message:'Synthetic login'}}},
    resetPasswordForEmail:async()=>{calls.push('reset');return {data:{}}}
   },rpc:async()=>({data:access})})}`
  }));
  await p.goto(base+'membership.html?next=lab.html');
  await p.getByText(/Verify your email and get administrator approval/).waitFor();
  await p.locator('#guest-actions').waitFor();
  for(const width of [320,390,768,1024,1440]){
    await p.setViewportSize({width,height:width>800?960:844});
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow '+width);
    if([390,1440].includes(width))await p.screenshot({path:'qa-output/landing-'+width+'.png',fullPage:true});
  }
  await p.setViewportSize({width:390,height:844});
  await p.locator('#later').click();
  assert.equal(await p.locator('#compound').innerText(),'Water');
  await p.locator('#earlier').click();
  await p.getByRole('button',{name:'Hydrogen',exact:true}).click();
  assert.match(await p.locator('#explain').innerText(),/Correct/);
  await p.getByRole('button',{name:'Class 12',exact:true}).click();
  await p.getByRole('button',{name:'0.50 M'}).click();
  assert.match(await p.locator('#explain').innerText(),/Correct/);
  await p.getByRole('button',{name:'Entrance',exact:true}).click();
  await p.getByRole('button',{name:'XeF₂'}).click();
  assert.match(await p.locator('#explain').innerText(),/Correct/);
  assert.match(await p.locator('.download').getAttribute('href'),/android-v1\.7\.9\/CompChemie-Studio-1\.7\.9-release\.apk$/);
  await p.locator('#guest-actions .primary').click();
  await p.waitForURL('**/account.html?mode=register');
  await p.locator('#email').fill('synthetic@example.invalid');
  await p.locator('#password').fill('ExampleOnly');
  await p.locator('#password').press('Enter');
  await p.getByText(/Check your inbox/).waitFor();
  assert.deepEqual(await p.evaluate(()=>window.calls),['signup']);
  assert.equal(await p.locator('#password').inputValue(),'');
  await p.locator('#switch-account').click();
  await p.waitForURL('**/account.html');
  await p.locator('#email').fill('synthetic@example.invalid');
  await p.locator('#password').fill('ExampleOnly');
  await p.locator('#password').press('Enter');
  await p.getByText('Synthetic login').waitFor();
  assert.deepEqual(await p.evaluate(()=>window.calls),['login']);
  for(state of ['pending','active','admin']){
    await p.goto(base+'membership.html?next=lab.html');
    await p.waitForFunction(()=>!document.getElementById('member-status').textContent.startsWith('Checking'));
    assert.equal(await p.locator('#guest-actions').isVisible(),false);
    assert.equal(await p.locator('#enter').isVisible(),state!=='pending');
    assert.equal(await p.locator('#manage').isVisible(),state==='admin');
    assert.equal(await p.locator('#enter').getAttribute('href'),'./lab.html');
  }
  assert.deepEqual(errors,[]);
  console.log('PASS: responsive landing, sample questions, molecule controls, separate signup/login, membership states');
 }finally{await browser.close()}
}
landing().catch(e=>{console.error(e);process.exitCode=1});
