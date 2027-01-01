'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const {verify}=require('../scripts/verify-public-shell.cjs');
function fixture(t){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'cc-pages-test-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const out=path.join(root,'public-shell-preview');fs.mkdirSync(out);fs.mkdirSync(path.join(root,'scripts'));
 const names=Object.fromEntries(Array.from({length:146},(_,i)=>['protected-'+i+'.js',1]));
 fs.writeFileSync(path.join(root,'offline-files.js'),'globalThis.CC_OFFLINE_FILES='+JSON.stringify(names));
 const put=(name,body)=>{fs.writeFileSync(path.join(root,name),body);fs.writeFileSync(path.join(out,name),body);};
 const manifest=(names)=>{const files=names.map(name=>{const d=fs.readFileSync(path.join(out,name));return {name,bytes:d.length,sha256:crypto.createHash('sha256').update(d).digest('hex')}});fs.writeFileSync(path.join(root,'scripts/public-shell-allowlist.json'),JSON.stringify(names));fs.writeFileSync(path.join(root,'public-shell-report.json'),JSON.stringify({count:files.length,bytes:files.reduce((a,x)=>a+x.bytes,0),files}));};
 put('index.html','safe');fs.writeFileSync(path.join(out,'.nojekyll'),'');manifest(['index.html']);
 return {root,out,put,manifest,check:()=>verify(root)};
}
test('exact public shell accepted',t=>{const f=fixture(t);assert.deepEqual(f.check(),{allowlistedFiles:1,markerFiles:1,bytes:4,knownProtectedFiles:0});});
test('extra file rejected',t=>{const f=fixture(t);fs.writeFileSync(path.join(f.out,'extra.js'),'test');assert.throws(f.check,/Unexpected or missing/);});
test('missing file rejected',t=>{const f=fixture(t);fs.unlinkSync(path.join(f.out,'index.html'));assert.throws(f.check,/Unexpected or missing/);});
test('protected file rejected even if allowlisted',t=>{const f=fixture(t);f.put('protected-0.js','synthetic');f.manifest(['index.html','protected-0.js']);assert.throws(f.check,/Protected or invalid/);});
test('archive rejected even if allowlisted',t=>{const f=fixture(t);f.put('test.zip','synthetic');f.manifest(['index.html','test.zip']);assert.throws(f.check,/Unexpected public archive/);});
test('changed file rejected',t=>{const f=fixture(t);fs.writeFileSync(path.join(f.out,'index.html'),'evil');assert.throws(f.check);});
test('manifest regenerated on different bytes still rejected',t=>{const f=fixture(t);fs.writeFileSync(path.join(f.out,'index.html'),'evil');f.manifest(['index.html']);assert.throws(f.check,/differs from reviewed source/);});
test('symlink rejected',t=>{const f=fixture(t);fs.unlinkSync(path.join(f.out,'index.html'));fs.symlinkSync(path.join(f.root,'index.html'),path.join(f.out,'index.html'));assert.throws(f.check,/Nonregular or linked/);});

test('batch admission screens ship together without the private migrations or fixtures',()=>{
 const allow=new Set(require('../scripts/public-shell-allowlist.json'));
 for(const name of ['membership.html','membership.css','membership.js','admissions.js','admissions.css','account.html','cloud.js',
  'membership-admin.html','membership-admin.js','admin-studio.css','managed-roster.js','batch-planner.js']){
  assert(allow.has(name),'Missing admission asset '+name);
 }
 for(const name of allow)assert(!/^(?:supabase|tests)\/|\.sql$/i.test(name),'Private file '+name);
});

test('each board can be selected for availability, checkout, scheduling and admissions',()=>{
 for(const [name,fields] of Object.entries({'membership.html':['availability-board'],'account.html':['payment-board'],
  'membership-admin.html':['admission-board','batch-board','plan-board','managed-school']})){
  const html=fs.readFileSync(path.join(__dirname,'..',name),'utf8');
  for(const id of fields){
   const field=html.split('id="'+id+'"')[1]?.split('</select>')[0]||'';
   for(const code of ['wb','cb','ic'])assert(field.includes('value="'+code+'"'),id+' missing '+code);
  }
 }
});

test('board cards point to the live availability checker and match every option',()=>{
 const html=fs.readFileSync(path.join(__dirname,'..','membership.html'),'utf8');
 const cards=[...html.matchAll(/href="#availability-title" data-board="(\w+)"/g)].map(x=>x[1]);
 const selector=html.split('id="availability-board"')[1].split('</select>')[0];
 assert.deepEqual(cards,[...selector.matchAll(/value="(\w+)"/g)].map(x=>x[1]));
 assert.equal(cards.length,3);
 assert(html.includes('id="availability-title" tabindex="-1"'));
});

test('NEET and JEE display separate three-subject plans at the same monthly fee',()=>{
 const page=fs.readFileSync(path.join(__dirname,'..','membership.html'),'utf8').split('class="exam-plans"')[1].split('</div>')[0];
 assert.equal((page.match(/₹1,499 per month/g)||[]).length,2);
 for(const [exam,last] of [['NEET','Biology'],['JEE','Mathematics']]){
  const card=page.split('<h3>'+exam+'</h3>')[1].split('</article>')[0];
  assert(card.includes('5 PM · Physics<br>6 PM · Chemistry<br>7 PM · '+last));
 }
});
test('operations on member and staff screens only uses approved public assets',()=>{
 const root=path.resolve(__dirname,'..'),allowed=require('../scripts/public-shell-allowlist.json');
 for(const asset of ['operations.js','operations.css']){
  assert.ok(allowed.includes(asset));
  for(const page of ['account.html','membership.html','membership-admin.html']){
   const body=fs.readFileSync(path.join(root,page),'utf8');
   assert.ok(body.includes('./'+asset+'?v=ops33'));
  }
 }
 assert.ok(!allowed.some(x=>x.endsWith('.sql')));
});

test('only exam and grade select a competitive batch, school boards stay separate',()=>{
 const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
 for(const page of ['membership.html','account.html']){
  const html=read(page);
  assert.ok(!html.includes('entrance-board'));
  assert.ok(html.includes('id="entrance-grade"'));
  assert.match(html,/all (school )?boards/i);
 }
 const api={};
 require('node:vm').runInNewContext(read('admissions.js'),{window:api});
 assert.deepEqual(Object.keys(api.CCAdmission.boards),['wb','cb','ic']);
 for(const exam of ['neet','jee']){
  assert.ok(api.CCAdmission.exam(exam));
  assert.ok(read('membership.html').includes('batch='+exam+'&amp;grade=11'));
  for(const board of ['wb','cb','ic'])assert.ok(!api.CCAdmission.exam(exam+'-'+board));
 }
});
