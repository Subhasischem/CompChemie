'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const base='http://localhost:8765/';
const mock=`
window.qaUser='A';window.qaCallbacks=[];window.qaSent=[];window.qaHold=false;
const sess=()=>({user:{id:qaUser},access_token:'token-'+qaUser});
window.qaSwitch=id=>{window.qaUser=id;for(const cb of qaCallbacks)cb('SIGNED_IN',sess())};
window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:sess()}}),onAuthStateChange(cb){qaCallbacks.push(cb);queueMicrotask(()=>cb('INITIAL_SESSION',sess()))}},rpc:async name=>({data:name==='cc_workspace_role'?'reviewed_student':name==='cc_membership_status'?'active':[]}),functions:{invoke:async(name,options)=>{qaSent.push(options);if(qaHold){qaHold=false;return new Promise(resolve=>window.qaRelease=()=>resolve({data:{answer:'Secret account A answer'}}))}return {data:{answer:'Synthetic chemistry response',truncated:false}}}}})};
`;
(async()=>{const b=await chromium.launch({headless:true});try{
 const c=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
 await c.route('**/*',r=>{const u=r.request().url();if(u.startsWith('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@'))return r.fulfill({body:mock,contentType:'application/javascript'});if(u.startsWith(base))return r.continue();return r.abort()});
 const p=await c.newPage();await p.goto(base+'ai.html');await p.waitForFunction(()=>document.documentElement.dataset.ccAccess==='granted'&&!document.getElementById('ask').disabled);
 await p.locator('#calcKind').selectOption('molarity');await p.locator('#calcFields input').nth(0).fill('0.5');await p.locator('#calcFields input').nth(1).fill('0.25');await p.getByRole('button',{name:'Calculate',exact:true}).click();
 assert.match(await p.locator('#calcResult').innerText(),/2 mol\/L/);assert.equal(await p.evaluate(()=>qaSent.length),0);
 await p.locator('#topic').selectOption('solutions');await p.locator('#level').selectOption('neet');await p.locator('#strategy').selectOption('hint');await p.locator('#suggest').click();assert.match(await p.locator('#prompt').inputValue(),/dilution/);
 await p.locator('#ask').click();assert.equal(await p.evaluate(()=>qaSent.length),0);
 await p.locator('#consent').check();await p.locator('#ask').click();await p.getByText('Synthetic chemistry response',{exact:true}).waitFor();
 const first=await p.evaluate(()=>qaSent[0]);assert.equal(first.body.strategy,'hint');assert.match(first.body.prompt,/Give me a hint/);assert.equal(first.body.topic,'solutions');assert.equal(first.body.level,'neet');assert.equal(first.headers.Authorization,'Bearer token-A');assert.equal(await p.locator('#consent').isChecked(),false);
 await p.screenshot({path:'qa-output/phase26-ai-tutor.png',fullPage:true});
 await p.locator('#mode').selectOption('worksheet');assert.equal(await p.locator('#strategy').inputValue(),'full');assert.equal(await p.locator('#strategy').isDisabled(),true);
 await p.locator('#mode').selectOption('photo');const png=await p.evaluate(()=>{const canvas=document.createElement('canvas');canvas.width=32;canvas.height=32;return canvas.toDataURL('image/png').split(',')[1]});await p.locator('#photo').setInputFiles({name:'synthetic.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
 await p.locator('#consent').check();await p.locator('#ask').click();await p.waitForFunction(()=>qaSent.length===2);await p.getByText('Synthetic chemistry response',{exact:true}).waitFor();assert.match(await p.evaluate(()=>qaSent[1].body.image),/^data:image\/(png|jpeg);base64,/);
 await p.locator('#mode').selectOption('tutor');await p.locator('#prompt').fill('Secret synthetic question from A');await p.locator('#consent').check();await p.evaluate(()=>qaHold=true);await p.locator('#ask').click();await p.waitForFunction(()=>typeof qaRelease==='function');await p.evaluate(()=>qaSwitch('B'));
 await p.waitForFunction(()=>document.documentElement.dataset.ccAccess==='granted'&&!document.getElementById('ask').disabled);assert.equal(await p.locator('#prompt').inputValue(),'');assert.equal(await p.locator('#answerBox').isVisible(),false);assert.equal(await p.locator('#photo').inputValue(),'');assert.equal(await p.locator('#consent').isChecked(),false);
 await p.evaluate(()=>qaRelease());await p.waitForTimeout(100);assert.equal(await p.locator('#answer').innerText(),'');assert.equal(await p.locator('#answerBox').isVisible(),false);
 await p.locator('#prompt').fill('B synthetic question');await p.locator('#consent').check();await p.locator('#ask').click();await p.getByText('Synthetic chemistry response',{exact:true}).waitFor();assert.equal(await p.evaluate(()=>qaSent[3].headers.Authorization),'Bearer token-B');await p.locator('#clearAI').click();assert.equal(await p.locator('#answerBox').isVisible(),false);assert.equal(await p.locator('#prompt').inputValue(),'');
 console.log('PASS AI calculator, hint preferences, consent, image re-encoding, worksheet mode, stale account response rejection and clear action');
 }finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
