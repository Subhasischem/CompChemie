'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const base='http://localhost:8765/';
const asset='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="180" height="50"><text y="30">QA sample</text></svg>');
const records=[false,true].map((provisional,i)=>({
 id:'QA-'+i,section:'Basic',layout:'individual',no:i+1,pages:[7],keyPages:[9],
 q:['img'],key:['img'],solution:[],numeric:.0025,unit:'mol',provisional
}));
const sample={chapter:'Stereochemistry',chapter_bn:'QA',part:1,id:'QA-org',pdfPages:[16],kind:'single',answer:'B',assets:['img'],layout:'individual',no:5};
const fixture={
 'physical-01.js':'PHYS_DATA[1]='+JSON.stringify(records)+';PHYS_IMAGES.img='+JSON.stringify(asset)+';',
 'organic-data.js':'window.CC_ORGANIC='+JSON.stringify({records:[sample],assets:{img:asset},review:[]})+';',
 'xtract-01.js':'NX_BANK[0]={directions:[],assets:{img:'+JSON.stringify(asset)+'},records:Array.from({length:NX_CATALOG[0].count},(_,i)=>({no:i+1,id:"QA-"+i,page:4,category:"Statement",kind:"single",answer:"B",question:["img"],solution:[]}))};',
 'worksheet-engine.html':`<script>const data=[];function go(){}const oldGo8=go;
 document.getElementById('generate').onclick=()=>{
  document.getElementById('preview').hidden=false;
  document.getElementById('paper').innerHTML='<h2>QA assessment</h2><div class="section4">Section A</div><div class="q"><span class="marks">[2]</span><p>1. Identify H<sub>2</sub>O</p><div class="opts"><div>A. Water</div><div>B. Oxygen</div></div><aside>PRIVATE HINT</aside></div><div class="key">PRIVATE ANSWER</div>';
 };</script>`
};
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const p=await browser.newPage({serviceWorkers:'block',viewport:{width:360,height:800}});
  p.setDefaultTimeout(8500);
  const errors=[];
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
  await p.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2',r=>r.fulfill({contentType:'application/javascript',body:`window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:{access_token:'qa-token',user:{id:'qa'}}}}),onAuthStateChange(){}},rpc:async()=>({data:'admin'})})};`}));
  let deny=false;
  await p.route('https://xocwzadyaiqqoavdfwtr.supabase.co/storage/v1/object/authenticated/cc-protected-content/**',r=>{
   const headers={'access-control-allow-origin':'*','access-control-allow-methods':'GET, OPTIONS','access-control-allow-headers':'apikey,authorization'};
   if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers});
   assert.equal(r.request().headers().authorization,'Bearer qa-token');
   const name=r.request().url().split('/').pop();
   return r.fulfill({headers,status:deny?403:200,body:deny?'':fixture[name]||'/* synthetic images */'});
  });
  async function open(module){
   await p.goto(base+module+'.html');
   await p.waitForSelector('html[data-cc-access="granted"]');
  }
  await open('physical');
  await p.selectOption('#order','source');await p.click('#start');
  await p.click('#cc-study-guide summary');
  assert.match(await p.innerText('#cc-study-guide'),/QA-0 · PDF page 7/);
  assert.match(await p.getAttribute('.cc-formula','aria-label'),/Concentration/);
  await p.fill('#answer','2.5 × 10⁻³');await p.click('#check');
  assert.match(await p.innerText('#verdict'),/Marked correct/);
  await p.click('#next');await p.fill('#answer','1/400');await p.click('#check');
  assert.match(await p.innerText('#verdict'),/Unscored/);
  await p.click('#finish');assert.equal(await p.innerText('#unmarked'),'1');
  await open('ncert');
  await p.selectOption('#mode','test');await p.fill('#count','1');await p.click('#start');
  await p.locator('#quiz').waitFor();
  assert.equal(await p.isVisible('#cc-study-guide'),false);
  await p.click('#finish');await p.locator('#cc-study-guide').waitFor();
  assert.match(await p.innerText('#cc-study-guide'),/moles/);
  await open('organic');
  await p.locator('#cc-bank-load[data-ready=true]').waitFor();await p.click('#start');
  await p.click('#cc-study-guide summary');
  assert.match(await p.innerText('#cc-study-guide'),/QA-org · PDF page 16/);
  assert.match(await p.getAttribute('.cc-formula','aria-label'),/carbon–oxygen/);
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  console.log('PASS Chapter guides, test isolation, accessible notation and provisional scoring');
  await open('worksheet');
  await p.locator('#ccEngineBody').waitFor();
  await p.click('#generate');await p.click('#cc-print-options summary');
  await p.fill('#cc-objective','<img src=x> বাংলা');
  await p.click('#cc-preview-copy');
  const dialog=p.locator('#cc-student-preview');
  await dialog.waitFor();
  assert.equal(await dialog.locator('img').count(),0);
  assert.match(await dialog.innerText(),/বাংলা/);
  assert.equal(await dialog.locator('sub').innerText(),'2');
  assert.equal(await dialog.locator('hr').count(),3);
  assert.doesNotMatch(await dialog.innerText(),/PRIVATE/);
  await p.evaluate(()=>{window.print=()=>{}});
  await p.getByRole('button',{name:'Print student copy'}).click();
  await p.emulateMedia({media:'print'});
  assert.equal(await p.isVisible('#paper'),false);
  assert.equal(await dialog.isVisible(),false);
  assert.match(await p.innerText('body'),/Identify/);
  assert.doesNotMatch(await p.innerText('body'),/PRIVATE/);
  const pdf=await p.pdf({format:'A4'});
  assert.ok(pdf.length>1000);
  await p.emulateMedia({media:'screen'});
  await p.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
  assert.equal(await p.locator('.cc-student-paper').count(),0);
  assert.match(await p.innerText('#paper'),/PRIVATE ANSWER/);
  await p.evaluate(()=>document.querySelector('#paper .q p').append(document.createElement('img')));
  await p.click('#cc-preview-copy');
  assert.match(await p.innerText('#cc-print-status'),/Cannot prepare/);
  deny=true;await open('worksheet');
  await p.getByText(/This worksheet bank is unavailable/).waitFor();
  assert.equal(await p.isVisible('#cc-preview-copy'),false);
  assert.deepEqual(errors,[]);
  console.log('PASS Student print isolation, notation, PDF rendering, unsupported content and storage denial');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
