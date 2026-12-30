'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const base='http://localhost:8765/',id='12345678-1234-4234-8234-123456789abc',api='https://xocwzadyaiqqoavdfwtr.supabase.co/rest/v1/rpc/';
const fixture={title:'<img src=x onerror=alert(1)>',subtitle:'Class 12',meta:['Time: 30','Marks: 1','Questions: 1'],questions:[{prompt:'1. প্রশ্ন',marks:'[1]',options:['A. option'],section:''}]};
(async()=>{const b=await chromium.launch({headless:true});try{
 const p=await b.newPage({serviceWorkers:'block'});let calls=[],mode='active';await p.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0',r=>r.fulfill({contentType:'application/javascript',body:"window.supabase={createClient(){return {auth:{getSession:async()=>({data:{session:{access_token:'test-token',user:{id:'qa-admin'}}}}),onAuthStateChange(fn){setTimeout(()=>fn('INITIAL_SESSION',{user:{id:'qa-admin'}}),0)}},rpc:async()=>({data:'admin'})}}};"}));
 await p.route(api+'**',async r=>{const req=r.request(),name=req.url().slice(api.length),headers={'access-control-allow-origin':'*','access-control-allow-methods':'POST, OPTIONS','access-control-allow-headers':'apikey,content-type,authorization'};
 if(req.method()==='OPTIONS'){await r.fulfill({status:204,headers});return}
 assert.equal(req.headers().authorization,'Bearer test-token');calls.push({name,body:req.postDataJSON()});
 if(mode==='legacy'&&name==='cc_read_worksheet_v2'){await r.fulfill({status:404,json:{code:'PGRST202'},headers});return}
 if(mode==='error'){await r.fulfill({status:403,json:{code:'42501'},headers});return}
 await r.fulfill({json:mode==='revoked'?null:fixture,headers});});
 async function open(hash=id){await p.goto('about:blank');await p.goto(base+'share.html#'+hash)}
 await open();await p.locator('#paper').waitFor({state:'visible'});assert.deepEqual(calls,[{name:'cc_read_worksheet_v2',body:{share_id:id}}]);assert.equal(await p.locator('#paper img').count(),0);assert.match(await p.locator('#paper').innerText(),/প্রশ্ন/);assert.equal(await p.locator('#print').isVisible(),true);
 mode='revoked';calls=[];await open();await p.getByText('Worksheet unavailable, expired or revoked.').waitFor();assert.equal(await p.locator('#paper').isVisible(),false);assert.equal(await p.locator('#print').isVisible(),false);assert.equal(calls.length,1);
 mode='error';calls=[];await open();await p.getByText('Unable to load this worksheet.',{exact:false}).waitFor();assert.equal(calls.length,1);
 mode='legacy';calls=[];await open();await p.locator('#paper').waitFor({state:'visible'});assert.deepEqual(calls.map(x=>x.name),['cc_read_worksheet_v2','cc_read_worksheet']);
 calls=[];await open('invalid');await p.getByText('Invalid worksheet link.').waitFor();assert.equal(calls.length,0);
 await p.close();
 const d=await b.newPage({viewport:{width:390,height:844},serviceWorkers:'block'});
 await d.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0',r=>r.fulfill({contentType:'application/javascript',body:`window.supabase={createClient(){window.qaUser ||= 'A';return {auth:{getSession:async()=>({data:{session:window.qaUser?{user:{id:window.qaUser}}:null}}),onAuthStateChange(fn){(window.qaAuthCallbacks ||= []).push(fn);window.switchAccount=id=>{window.qaUser=id;for(const cb of window.qaAuthCallbacks)cb('SIGNED_IN',id?{user:{id}}:null)};}},rpc:async(name)=>({data:name==='cc_workspace_role'?'revision_student':name==='cc_membership_status'?'active':window.qaUser==='A'?[{id:'12345678-1234-4234-8234-123456789abc',title:'Teacher A worksheet',created_at:'2026-01-01T00:00:00Z',expires_at:'2099-01-01T00:00:00Z',view_count:1}]:[]})}}};`}));
 await d.goto(base+'shared-worksheets.html');await d.getByText('Teacher A worksheet').waitFor();const expected=base+'share.html#'+id;assert.equal(await d.getByRole('link',{name:'Open worksheet'}).getAttribute('href'),expected);
 await d.getByRole('button',{name:'Show QR'}).click();await d.locator('canvas').waitFor();
 const png=await d.locator('canvas').evaluate(c=>c.toDataURL('image/png'));const {PNG}=require('pngjs'),jsQR=require('jsqr'),pixels=PNG.sync.read(Buffer.from(png.split(',')[1],'base64'));const decoded=jsQR(new Uint8ClampedArray(pixels.data),pixels.width,pixels.height);assert.equal(decoded?.data,expected);
 await d.evaluate(()=>window.switchAccount('B'));await d.getByText('Account changed. Select Refresh.').waitFor();assert.equal(await d.locator('.share-card').count(),0);assert.equal(await d.locator('canvas').count(),0);await d.getByRole('button',{name:'Refresh dashboard'}).click();await d.getByText('No matching worksheets.').waitFor();assert.equal(await d.locator('.share-card').count(),0);
 console.log('PASS: v2 and legacy viewer, blocked access, no unsafe markup, decoded QR matches link, account switch clears private dashboard (mock API).');
 }finally{await b.close()}})().catch(e=>{console.error(e);process.exit(1)});
