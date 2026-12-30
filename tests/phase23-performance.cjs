'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),{PNG}=require('pngjs');
const base='http://localhost:8765/',version='compchemie-shell-2.8.2';
const mock=signed=>"window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:"+ (signed?"{access_token:'qa-token',user:{id:'qa-student'}}":"null")+"}}),onAuthStateChange(){}},rpc:async name=>({data:name==='cc_workspace_role'?'reviewed_student':name==='cc_paid_track'?'12':name==='cc_visible_notices'?[]:'active'})})};";
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function browserRoute(c,signed,privateHandler){
 await c.route('**/*',r=>{
  const u=r.request().url();
  if(u.startsWith('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@'))return r.fulfill({contentType:'application/javascript',body:mock(signed)});
  if(u.includes('/storage/v1/object/authenticated/cc-protected-content/')&&privateHandler)return privateHandler(r);
  if(u.startsWith(base))return r.continue();
  return r.abort();
 });
}
(async()=>{
 const browser=await chromium.launch({headless:true});
 const result={};
 try{
  const mobile=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:'block',reducedMotion:'reduce'});
  await browserRoute(mobile,false);
  await mobile.addInitScript(()=>{window.qaPerf={lcp:0,cls:0,eventDuration:0};for(const type of ['largest-contentful-paint','layout-shift','event'])try{new PerformanceObserver(list=>{for(const e of list.getEntries()){if(type==='largest-contentful-paint')window.qaPerf.lcp=e.startTime;else if(type==='layout-shift'&&!e.hadRecentInput)window.qaPerf.cls+=e.value;else if(type==='event'&&e.interactionId)window.qaPerf.eventDuration=Math.max(window.qaPerf.eventDuration,e.duration)}}).observe({type,buffered:true,...(type==='event'?{durationThreshold:16}:{})})}catch{}});
  const p=await mobile.newPage(),cdp=await mobile.newCDPSession(p);
  await cdp.send('Network.enable');await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:150,downloadThroughput:200000,uploadThroughput:93750});await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
  await p.goto(base+'membership.html',{waitUntil:'load'});await p.locator('#guest-actions').waitFor();await p.waitForFunction(()=>window.qaPerf.lcp>0);await delay(700);
  const before=await p.locator('#compound').innerText();await p.getByRole('button',{name:'Next molecule'}).click();assert.notEqual(await p.locator('#compound').innerText(),before);await delay(400);
  result.mobile=await p.evaluate(()=>({...window.qaPerf,resources:performance.getEntriesByType('resource').length,documentMs:performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd,modelFilter:getComputedStyle(document.querySelector('#molecule')).filter}));
  assert.equal(result.mobile.modelFilter,'none');assert.ok(result.mobile.lcp>0&&result.mobile.lcp<5000,'synthetic LCP regression budget');assert.ok(result.mobile.cls<.25,'synthetic CLS regression budget');
  console.log('PASS Phase 2.3 mobile laboratory measurement',JSON.stringify(result.mobile));await p.screenshot({path:'qa-output/phase23-mobile.png'});await mobile.close();

  const c=await browser.newContext({serviceWorkers:'block'});let inFlight=0,maxInFlight=0,delayed=false,overlap=false,deny=false,requests=[];
  await browserRoute(c,true,async r=>{
   const req=r.request(),headers={'access-control-allow-origin':'*','access-control-allow-methods':'GET, OPTIONS','access-control-allow-headers':'apikey,authorization'};
   if(req.method()==='OPTIONS')return r.fulfill({status:204,headers});
   assert.equal(req.headers().authorization,'Bearer qa-token');assert.ok(req.url().includes('/classes/12/'));
   const name=req.url().split('/').pop();requests.push(name);inFlight++;maxInFlight=Math.max(maxInFlight,inFlight);
   if(name==='organic-images-01.js'){delayed=true;await delay(450);delayed=false}
   if(name==='organic-images-03.js'&&delayed)overlap=true;
   const body=name==='organic-data.js'?"window.qaShardOrder=['organic-data.js'];window.CC_ORGANIC={records:[{chapter:'QA chemistry',id:'QA',kind:'single',assets:[]}],assets:{},review:[]};":"window.qaShardOrder.push("+JSON.stringify(name)+");";
   inFlight--;return r.fulfill({status:deny&&name==='organic-images-01.js'?403:200,headers,contentType:'application/javascript',body});
  });
  await c.route(base+'organic-ui.js',r=>r.fulfill({contentType:'application/javascript',body:"window.qaInitialized=true;document.getElementById('chapter').replaceChildren(new Option('QA chemistry'))"}));
  const bank=await c.newPage();await bank.goto(base+'organic.html');await bank.locator('#cc-bank-load[data-ready=true]').waitFor();
  const order=await bank.evaluate(()=>window.qaShardOrder);assert.equal(order.length,17);assert.deepEqual(order,['organic-data.js',...Array.from({length:16},(_,i)=>'organic-images-'+String(i+1).padStart(2,'0')+'.js')]);assert.equal(requests.length,17);assert.ok(maxInFlight<=3);assert.ok(overlap,'next shard starts before the prior batch finishes');assert.equal(await bank.evaluate(()=>window.qaInitialized),true);
  result.bank={shards:order.length,maxInFlight,overlap};const png=new PNG({width:320,height:120});png.data.fill(255);const src='data:image/png;base64,'+PNG.sync.write(png).toString('base64');
  const img=await bank.evaluate(src=>{const q=CCQ.image(src,'Synthetic QA','QA','qa');document.querySelector('main').append(q);return {width:q.getAttribute('width'),height:q.getAttribute('height'),decoding:q.decoding,unchanged:q.getAttribute('src')===src}},src);
  assert.deepEqual(img,{width:'320',height:'120',decoding:'async',unchanged:true});
  deny=true;await bank.reload();await bank.locator('#cc-bank-load[data-failed=true]').waitFor();assert.equal(await bank.locator('#chapter').isEnabled(),false);assert.equal(await bank.evaluate(()=>Boolean(window.qaInitialized)),false);await c.close();
  console.log('PASS Phase 2.3: bounded ordered shard loading, online authorization, fail-closed initialization, unchanged PNG data and reserved image geometry',JSON.stringify(result.bank));

  const cache=await browser.newContext();await browserRoute(cache,true);const page=await cache.newPage();
  await page.goto(base+'membership.html');
  await page.evaluate(async()=>{await (await caches.open('compchemie-shell-1.7.15')).put(new URL('premium.css',location.href),new Response('old'));const old=await caches.open('compchemie-data-v1');await old.put(new URL('pyq-records.js',location.href),new Response('synthetic protected sentinel'));await old.put(new URL('qa-unrelated.bin',location.href),new Response('retained'));localStorage.setItem('qa-phase23','retained')});
  await page.goto(base+'pwa.html');await page.waitForFunction(()=>navigator.serviceWorker.controller&&document.querySelector('#shellState').textContent.includes('Current shell files cached'),{},{timeout:120000});
  const state=await page.evaluate(async version=>{const names=await caches.keys(),shell=await caches.open(version),data=await caches.open('compchemie-data-v1'),keys=(await shell.keys()).map(r=>new URL(r.url).pathname.split('/').pop());return {names,keys,expected:CCOfflineCore.shellFiles,blocked:(await fetch('./pyq-records.js')).status,oldProtected:!!await data.match(new URL('pyq-records.js',location.href)),retained:await (await data.match(new URL('qa-unrelated.bin',location.href))).text(),local:localStorage.getItem('qa-phase23')}},version);
  assert.deepEqual(state.keys.sort(),state.expected.sort());assert.equal(state.keys.length,59);assert.ok(!state.names.includes('compchemie-shell-1.7.15'));assert.ok(!state.keys.includes('index.html')&&!state.keys.includes('access-gate.js')&&!state.keys.includes('membership.html'));assert.equal(state.blocked,403);assert.equal(state.oldProtected,false);assert.equal(state.retained,'retained');assert.equal(state.local,'retained');
  result.cache={oldEntries:83,newEntries:state.keys.length};const manifest=JSON.parse(fs.readFileSync('public-shell-report.json','utf8'));const files=JSON.parse(JSON.stringify(manifest.files));const original=fs.readFileSync('sw.js','utf8').match(/const core=\[([^\]]+)\]/)[1].match(/'[^']+'/g).map(x=>x.slice(1,-1));result.cache.allCoreBytes=files.filter(f=>original.includes(f.name)).reduce((sum,f)=>sum+f.bytes,0);result.cache.precacheBytes=files.filter(f=>state.keys.includes(f.name)).reduce((sum,f)=>sum+f.bytes,0);console.log('PASS Phase 2.3: precache allowlist, old shell retirement, protected-content denial, retained learning storage',JSON.stringify(result.cache));await cache.close();
  fs.writeFileSync('qa-output/phase23-performance.json',JSON.stringify(result,null,2));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
