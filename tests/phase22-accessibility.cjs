'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const base='http://localhost:8765/';
const session="{user:{id:'qa-admin'},access_token:'qa-fake-token'}";
const mock="window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:"+session+"}}),onAuthStateChange(){}},rpc:async name=>({data:name==='cc_visible_notices'?[]:'admin'})})};";
const svg='<svg xmlns="http://www.w3.org/2000/svg" width="640" height="240"><rect width="640" height="240" fill="white"/><text x="30" y="80" font-size="24">Synthetic QA question</text></svg>';
const asset='data:image/svg+xml;base64,'+Buffer.from(svg).toString('base64');
const bank={records:[1,2].map(no=>({id:'QA-'+no,no,exam:'NEET',year:2026,chapter:'QA chemistry',kind:'single',layout:'isolated',answer_spec:['A'],assets:['qa'+no]})),assets:{qa1:asset,qa2:asset}};
function luminance(rgb){const v=rgb.match(/\d+/g).slice(0,3).map(Number).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return .2126*v[0]+.7152*v[1]+.0722*v[2]}
function contrast(a,b){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
async function focused(locator){await locator.page().waitForFunction(e=>document.activeElement===e,await locator.elementHandle());}
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',reducedMotion:'reduce'});
  await context.route('**/*',async r=>{
   const url=r.request().url();
   if(url.startsWith('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@'))return r.fulfill({body:mock,contentType:'application/javascript'});
   if(url.includes('/storage/v1/object/authenticated/cc-protected-content/')){
    const headers={'access-control-allow-origin':'*','access-control-allow-methods':'GET, OPTIONS','access-control-allow-headers':'apikey,authorization'};
    if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers});
    return r.fulfill({headers,contentType:'application/javascript',body:url.endsWith('/pyq-records.js')?'window.CC_PYQ='+JSON.stringify(bank):'/* synthetic QA shard */'});
   }
   if(url.startsWith(base))return r.continue();
   return r.abort();
  });
  const p=await context.newPage();
  await p.goto(base+'lab.html');await p.waitForFunction(()=>document.documentElement.dataset.ccAccess==='granted');
  const skip=p.getByRole('link',{name:'Skip to content',exact:true});
  await p.keyboard.press('Tab');await focused(skip);await p.keyboard.press('Enter');await focused(p.locator('main'));
  const element=p.locator('.lab-table button');
  assert.equal(await element.count(),118);assert.equal(await p.locator('.lab-table button[tabindex="0"]').count(),1);
  await element.first().focus();await p.keyboard.press('ArrowRight');await focused(element.nth(1));await p.keyboard.press('Enter');assert.match(await p.locator('#observation').innerText(),/Atomic number 2/);
  assert.equal(await element.nth(1).getAttribute('aria-pressed'),'true');
  await p.keyboard.press('End');await focused(element.last());await p.keyboard.press('Space');assert.match(await p.locator('#observation').innerText(),/Atomic number 118/);
  assert.equal(await p.locator('.lab-table button[tabindex="0"]').count(),1);
  for(const theme of ['light','dark']){
   await p.evaluate(t=>document.documentElement.dataset.ccTheme=t,theme);
   const select=p.getByLabel('Select experiment');await select.focus();
   const colors=await select.evaluate(e=>{const s=getComputedStyle(e);return {outline:s.outlineColor,border:s.borderTopColor,bg:s.backgroundColor,style:s.outlineStyle,width:s.outlineWidth}});
   assert.equal(colors.style,'solid');assert.equal(colors.width,'3px');assert.ok(contrast(colors.outline,colors.bg)>=3,theme+' focus contrast');assert.ok(contrast(colors.border,colors.bg)>=3,theme+' control boundary contrast');
  }
  await p.getByLabel('Select experiment').selectOption('gas');
  const amount=p.getByRole('slider',{name:'Amount',exact:true});
  assert.equal(await amount.getAttribute('aria-valuetext'),'1 mol');
  await amount.focus();await p.keyboard.press('ArrowRight');assert.equal(await amount.getAttribute('aria-valuetext'),'1.1 mol');await focused(amount);
  assert.match(await p.locator('#observation').innerText(),/Pressure =/);
  const chart=p.getByRole('img',{name:'Pressure (atm) by Volume (L)',exact:true});assert.equal(await chart.getAttribute('aria-describedby'),'observation');
  await p.getByText('View chart data table',{exact:true}).click();
  const rows=p.locator('.lab-chart-data tbody tr');assert.equal(await rows.count(),12);
  assert.equal(await rows.first().locator('td').first().innerText(),'1');
  const value=parseFloat(await rows.first().locator('td').last().innerText());assert.ok(Math.abs(value-1.1*.082057*300)<.01);
  await p.screenshot({path:'qa-output/phase22-lab-data.png',fullPage:true});
  for(const [id,name] of [['titration','pH by Base added (mL)'],['kinetics','Concentration (mol/L) by Time (s)']]){
   await p.getByLabel('Select experiment').selectOption(id);assert.equal(await p.getByRole('img',{name,exact:true}).count(),1);assert.ok(await p.locator('.lab-chart-data tbody tr').count()>=11)
  }
  await p.getByLabel('Select experiment').selectOption('molecules');assert.match(await p.locator('#observation').innerText(),/Bent/);
  await p.getByLabel('Select experiment').selectOption('cell');assert.match(await p.locator('#observation').innerText(),/Anode: Zn/);
  console.log('PASS Phase 2.2: skip link, periodic keyboard navigation, focus/control contrasts in both themes, stable slider names/value units, chart tables and diagram observations');
  await p.goto(base+'exam.html');await p.locator('#cc-bank-load[data-ready=true]').waitFor();
  await p.locator('#count').fill('2');await p.getByRole('button',{name:'Start timed mock'}).click();await focused(p.locator('#position'));
  const option=p.getByRole('button',{name:'Option A',exact:true});
  await option.focus();await p.keyboard.press('Space');await focused(option);assert.equal(await option.getAttribute('aria-pressed'),'true');
  assert.equal(await p.locator('#palette [aria-current="step"]').count(),1);
  const enlarge=p.getByRole('button',{name:'Enlarge image',exact:true}).first();await enlarge.waitFor();await p.locator('#pictures img').first().evaluate(e=>e.decode());await enlarge.focus();await p.keyboard.press('Enter');
  const dialog=p.getByRole('dialog',{name:'Question image viewer'});await dialog.waitFor();await focused(dialog.getByRole('button',{name:'Close',exact:true}));await dialog.getByRole('button',{name:'Zoom in',exact:true}).click();assert.match(await dialog.innerText(),/Zoom 150%/);await p.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});await focused(enlarge);
  await p.getByRole('button',{name:'Save & next'}).click();await focused(p.locator('#position'));assert.match(await p.locator('#position').innerText(),/Question 2/);
  assert.match(await p.locator('#palette [aria-current="step"]').getAttribute('aria-label'),/Question 2/);
  p.once('dialog',d=>d.accept());await p.getByRole('button',{name:'Submit test'}).click();await focused(p.locator('#result-heading'));assert.match(await p.locator('#summary').innerText(),/4 \/ 8 marks/);
  console.log('PASS Phase 2.2: exam answer focus retention, navigator current step, named zoom buttons, Escape restoration, question/result focus and scoring');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
