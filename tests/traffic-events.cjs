'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');const src=fs.readFileSync('traffic.js','utf8');let consent=null,requests=[],clock=10000;const nav={onLine:true,userAgent:'Android',doNotTrack:'0'};const ctx={window:{},navigator:nav,location:{pathname:'/CompChemie/worksheet.html',protocol:'https:',hostname:'subhasischem.github.io'},localStorage:{getItem:()=>consent},document:{readyState:'loading',addEventListener(){}},Date:{now:()=>clock},fetch:(url,opts)=>{requests.push({url,opts});return Promise.resolve({ok:true})}};vm.runInNewContext(src,ctx);const record=ctx.window.CCTraffic.record;record('worksheet_generated');assert.equal(requests.length,0);consent='yes';assert.equal(record('worksheet_generated'),true);record('worksheet_generated');assert.equal(requests.length,1);clock+=1001;record('worksheet_generated');assert.equal(requests.length,2);const payload=JSON.parse(requests[0].opts.body);assert.deepEqual(payload,{p_platform:'android_browser',p_module:'worksheet',p_event:'worksheet_generated'});assert.equal(requests[0].opts.credentials,'omit');nav.globalPrivacyControl=true;clock+=1001;record('page_view');assert.equal(requests.length,2);nav.globalPrivacyControl=false;consent='no';record('page_view');assert.equal(requests.length,2);console.log('Traffic event consent, payload and duplicate suppression checks passed');

async function exerciseReach(){
 const values=new Map([['cc-traffic-consent-v1','yes']]), hits=[],handlers={},buttons=[];
 let day='2026-12-01',fail=false;
 const storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
 const doc={readyState:'complete',referrer:'https://private.example/path?name=secret',
   querySelector:()=>null,body:{append(){}},addEventListener(){},
   createElement(tag){const el={setAttribute(){},append(){}};if(tag==='button')buttons.push(el);return el}};
 const browser={onLine:true,userAgent:'test'};
 const context={window:{addEventListener:(k,v)=>handlers[k]=v},document:doc,localStorage:storage,navigator:browser,
   URL,URLSearchParams,Date:class extends Date{constructor(){super(day+'T10:00:00Z')}},
   location:{pathname:'/CompChemie/membership.html',protocol:'https:',hostname:'subhasischem.github.io',
    search:'?utm_source=whatsapp&token=private',hash:'#private'},
   fetch:async(url,opts)=>{assert.equal(opts.credentials,'omit');assert.equal(opts.referrerPolicy,'no-referrer');
    hits.push(JSON.parse(opts.body));return {ok:!fail,json:async()=>true}}};
 const flush=()=>new Promise(r=>setImmediate(r));
 vm.runInNewContext(src,context);await flush();
 assert.equal(hits.length,0);
 buttons[0].onclick();await flush();
 assert.deepEqual(hits,[{p_metric:'first_month',p_source:'whatsapp'}]);
 handlers.online();handlers['cc-pending-visit']();handlers['cc-pending-visit']();await flush();
 handlers['cc-active-visit']();handlers['cc-active-visit']();await flush();
 assert.deepEqual(hits.map(x=>x.p_metric),['first_month','pending','converted']);
 day='2026-12-02';handlers.online();handlers.online();await flush();
 assert.equal(hits.length,4);assert.equal(hits[3].p_metric,'return_day');
 day='2027-01-01';context.location.search='?utm_source=private';handlers.online();await flush();
 assert.deepEqual(hits[4],{p_metric:'first_month',p_source:'other'});
 assert.equal(values.get('cc-reach-v2'),'{"day":"2027-01-01"}');
 browser.doNotTrack='1';handlers.online();await flush();assert.equal(hits.length,5);
 browser.doNotTrack='0';buttons[1].onclick();await flush();
 assert(!values.has('cc-reach-v2'));handlers.online();await flush();assert.equal(hits.length,5);
 fail=true;buttons[0].onclick();await flush();assert.equal(values.get('cc-reach-v2'),'{}');
 fail=false;handlers.online();await flush();assert.equal(hits.length,7);
 assert(!JSON.stringify(hits).includes('private'));
 console.log('PASS fresh consent, source filtering, daily/monthly rollover, conversion, opt-out and failure recovery');
}
exerciseReach().catch(e=>{console.error(e);process.exitCode=1});
