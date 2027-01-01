'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const base='http://localhost:8765/';
const supabase='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
const sizes=[320,390,768,1280];
const mock=signed=>`window.supabase={createClient:()=>({auth:{
 getSession:async()=>({data:{session:${signed?"{user:{id:'qa-admin'}}":"null"}}}),onAuthStateChange(){}
 },rpc:async name=>({data:name==='cc_visible_notices'?[]:'admin'})})};`;
async function context(browser,signed){
 const c=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',reducedMotion:'reduce'});
 await c.route('**/*',r=>{
  const url=r.request().url();
  if(url===supabase)return r.fulfill({contentType:'application/javascript',body:mock(signed)});
  if(url.startsWith(base))return r.continue();
  return r.abort(); // No production requests, including telemetry.
 });
 return c;
}
async function dimensions(page,label,width){
 await page.setViewportSize({width,height:width>800?900:844});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),label+' horizontal overflow at '+width);
}
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.CC_QA_CHROMIUM?{executablePath:process.env.CC_QA_CHROMIUM}:{})});
 try{
  fs.mkdirSync('qa-output',{recursive:true});
  const guest=await context(browser,false),p=await guest.newPage();
  await p.goto(base+'index.html');
  await p.waitForURL('**/membership.html?next=index.html');
  await p.locator('#guest-actions').waitFor();
  const banner=p.locator('.live-classes'),register=p.locator('#role-signup');
  assert.equal(await banner.getAttribute('href'),'#membership');
  assert.match(await banner.innerText(),/Live online classes.*Classes 6–12/);
  assert.equal(await register.evaluate(a=>a.matches('.actions > .primary:first-child')),true);
  assert.match(await p.innerText('.intro h1'),/^10 subjects/);
  assert.match(await p.innerText('.student-prices'),/All 10 subjects[\s\S]*20 live classes per week, two one-hour classes per subject/);
  for(const subject of ['English','Bengali','Mathematics','Physics','Chemistry','Biology','Hindi','History','Geography','Computer']){
   assert.ok((await p.innerText('.intro .lead')).includes(subject),subject);
  }
  assert.deepEqual(await p.locator('#timetable tr').evaluateAll(rows=>rows.map(row=>Array.from(row.cells,cell=>cell.innerText))),[
   ['Day','5–6 PM','6–7 PM','7–8 PM','8–9 PM'],
   ['Monday','Mathematics','Biology','English','History'],
   ['Tuesday','Physics','Geography','Bengali','Computer'],
   ['Wednesday','Chemistry','Mathematics','Hindi','English'],
   ['Thursday','Biology','Physics','History','Bengali'],
   ['Friday','Geography','Chemistry','Computer','Hindi']
  ]);
  assert.equal(await p.locator('#timetable a[href*="meet.google.com"]').count(),0);
  const address='Near B. Phari, Noongola Road, Bankura, West Bengal 722101';
  const locations=p.locator('#support address,footer address');
  assert.deepEqual(await locations.allTextContents(),[address,address]);
  for(const width of [...sizes,360,412]){
   await dimensions(p,'public landing',width);
   for(const location of await locations.all()){
    const box=await location.boundingBox();
    assert.ok(box&&box.x>=0&&box.x+box.width<=width+1,'address fits at '+width);
   }
   const price=await p.locator('#role-price').boundingBox(),cta=await register.boundingBox();
   assert.ok(price.y+price.height<=cta.y && cta.y+cta.height<=844,'student price and registration visible at '+width);
   assert.ok((await banner.boundingBox()).height>=44);
   for(const link of await p.locator('nav[aria-label="Explore"] a').all()){
    assert.equal(await link.isVisible(),true);assert.ok((await link.boundingBox()).height>=44);
   }
   for(const link of await p.locator('#guest-actions a').all())assert.ok((await link.boundingBox()).height>=44);
   for(const link of await p.locator('#support a.support-email,#support a.support-call,#contact-support,.footer-help a').all()){
    assert.ok((await link.boundingBox()).height>=44,'support tap target at '+width);
   }
   assert(await p.locator('#role-login').evaluate(a=>{
    const b=a.getBoundingClientRect();
    return a.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));
   }),'sign-in unobstructed at '+width);
   if(width===390||width===1280)await p.screenshot({path:'qa-output/phase21-landing-'+width+'.png'});
  }
  await p.setViewportSize({width:320,height:844});
  await p.locator('#timetable').screenshot({path:'qa-output/weekday-timetable.png'});
  await p.click('#role-teacher');
  assert.match(await p.innerText('#role-description'),/₹999\/year after approval/);
  assert.equal(await register.getAttribute('href'),'./account.html?mode=register&role=teacher');
  await p.click('#role-student');
  assert.match(await p.innerText('#role-description'),/Starting at ₹299\/month/);
  await banner.click();
  assert.equal(await p.evaluate(()=>location.hash),'#membership');
  await p.locator('nav[aria-label="Explore"] a[href="#tools"]').click();
  assert.equal(await p.evaluate(()=>location.hash),'#tools');
  assert.equal(await p.locator('#guest-actions a[href="./account.html?mode=register"]').count(),1);
  await p.setViewportSize({width:390,height:844});
  await p.evaluate(()=>scrollTo(0,0));
  await p.locator('#quick-chat').waitFor();
  assert.ok((await p.locator('#quick-chat').boundingBox()).height>=44);
  await p.click('nav a[href="#support"]');
  await p.locator('#quick-chat').waitFor({state:'hidden'});
  assert.equal(await p.innerText('#support .support-email'),'compchemie@gmail.com');
  await p.locator('#support-faq summary').first().click();
  assert(await p.isVisible('#support-faq details[open] p'));
  await p.evaluate(()=>document.getElementById('support').scrollIntoView());
  await p.screenshot({path:'qa-output/support-mobile.png'});
  await p.evaluate(()=>scrollTo(0,0));
  await p.click('#close-support');
  assert(!await p.isVisible('#quick-chat'));
  assert(await p.isVisible('#footer-chat'));
  await p.setViewportSize({width:320,height:568});
  await p.reload();
  assert.equal(await p.locator('#support-shortcut').evaluate(el=>getComputedStyle(el).position),'static');
  console.log('PASS: WhatsApp shortcut dismissal, call and email links, address, hours and mobile help');
  await guest.close();
  console.log('PASS: public section navigation, guest actions and membership boundary at six viewport widths');
  const member=await context(browser,true),page=await member.newPage();
  await page.goto(base+'index.html');
  await page.waitForFunction(()=>document.documentElement.dataset.ccAccess==='granted');
  const search=page.locator('#ccModuleSearch'), count=page.locator('#ccModuleCount');
  assert.equal(await page.locator('.cc-course').count(),12);
  assert.equal(await count.innerText(),'12 modules available');
  await search.fill('virtual lab');
  assert.equal(await page.locator('.cc-course:visible').count(),1);
  assert.match(await page.locator('.cc-course:visible').innerText(),/Virtual Chemistry Lab/);
  await search.fill('no-such-module-qa');
  assert.equal(await page.locator('.cc-course:visible').count(),0);
  assert.match(await count.innerText(),/No matching modules/);
  await page.locator('#ccModuleClear').click();
  assert.equal(await count.innerText(),'12 modules available');
  assert.equal(await search.evaluate(e=>document.activeElement===e),true);
  const menu=page.getByRole('button',{name:'Modules',exact:true}),dialog=page.getByRole('dialog',{name:'Study modules'});
  for(const width of sizes){
   await dimensions(page,'workspace',width);
   if(width===390||width===1280){await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:'qa-output/phase21-home-'+width+'.png'});}
   await menu.click();
   await dialog.waitFor();
   assert.equal(await menu.getAttribute('aria-expanded'),'true');
   const links=dialog.locator('a');
   assert.equal(await links.count(),17);
   assert.equal(await dialog.getByRole('link',{name:'Final Exam Booster',exact:true}).count(),1);
   assert.equal(await dialog.getByRole('link',{name:'NCERT Xtract',exact:true}).count(),1);
   assert.equal(await dialog.getByRole('link',{name:'Account and backup',exact:true}).count(),1);
   assert.ok(await dialog.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
   if(width===390||width===1280)await page.screenshot({path:'qa-output/phase21-menu-'+width+'.png'});
   await page.keyboard.press('Escape');
   await dialog.waitFor({state:'hidden'});
   // The native close event is queued after the dialog stops rendering.
   await page.waitForFunction(()=>{const button=document.querySelector('.cc-module-menu-button');return button?.getAttribute('aria-expanded')==='false'&&document.activeElement===button});
   assert.equal(await menu.getAttribute('aria-expanded'),'false');
   assert.equal(await menu.evaluate(e=>document.activeElement===e),true);
  }
  await page.setViewportSize({width:390,height:844});
  await menu.click();
  await dialog.getByRole('link',{name:'Practice',exact:true}).click();
  await page.waitForFunction(()=>location.hash==='#practice'&&document.activeElement?.id==='practice');
  assert.equal(await page.locator('.cc-bottom a[aria-current="location"]').innerText(),'Practice');
  await page.goto(base+'offline.html');
  await page.waitForFunction(()=>document.documentElement.dataset.ccAccess==='granted');
  assert.equal(await page.locator('.cc-bottom a[aria-current="location"]').innerText(),'Practice');
  await page.goto(base+'worksheet.html');
  await page.waitForFunction(()=>document.documentElement.dataset.ccAccess==='granted');
  assert.equal(await page.locator('nav[aria-label="Main navigation"] button').count(),5);
  assert.equal(await page.locator('.cc-bottom').count(),0);
  await member.close();
  console.log('PASS: 12 module search, clear/empty results, grouped navigation, keyboard focus, selected destination and worksheet controls');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
