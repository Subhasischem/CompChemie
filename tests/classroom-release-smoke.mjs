import fs from 'node:fs';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
const config=JSON.parse(fs.readFileSync(process.env.RUNNER_TEMP+'/local.json','utf8'));
const base='http://127.0.0.1:54321',key=config.SERVICE_ROLE_KEY,pw=crypto.randomUUID()+'X#15';
if(!key||!config.ANON_KEY||config.API_URL!==base)throw Error('Local-only CLI settings required');
const post=async(path,body,type='application/json')=>{
  const r=await fetch(base+path,{method:'POST',redirect:'error',headers:{'content-type':type,apikey:key,authorization:'Bearer '+key},body});
  if(!r.ok)throw Error('Synthetic setup failed '+path+' '+r.status);
};
for(const n of ['teacher','member','outsider','revision','denied','admin'])await post('/auth/v1/admin/users',JSON.stringify({email:'cc-phase17-'+n+'@example.invalid',password:pw,email_confirm:true}));
for(const f of ['worksheet-engine.html','classes/10/worksheet-engine.html'])await post('/storage/v1/object/cc-protected-content/'+f,'<p>synthetic</p>','text/html');
execFileSync('psql',['-qX','-h','127.0.0.1','-p','54322','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1','-f','tests/classroom-release-seed.sql','-f','tests/classroom-release-rollback.sql','-f','supabase/classroom-phase2.5.sql']);
await new Promise(r=>setTimeout(r,3000));
const actors={};
for(const name of ['teacher','member','outsider','denied','admin']){
  const res=await fetch(base+'/auth/v1/token?grant_type=password',{method:'POST',headers:{'content-type':'application/json',apikey:config.ANON_KEY},body:JSON.stringify({email:'cc-phase17-'+name+'@example.invalid',password:pw})});
  assert.equal(res.status,200);
  const {user,access_token}=await res.json();
  actors[name]={id:user.id,token:access_token};
}
const call=async (name,path,body,status=200)=>{
  const r=await fetch(base+'/rest/v1/'+path,{method:body?'POST':'GET',redirect:'error',headers:{'content-type':'application/json',apikey:config.ANON_KEY,authorization:'Bearer '+actors[name].token},body:body&&JSON.stringify(body)});
  if(r.status!==status)throw Error(path.split('?')[0]+': expected '+status+' received '+r.status);
  return status===200?r.json():null;
};
const cid='74000000-0000-4000-8000-000000000001',sid=actors.member.id,day=new Date(Date.now()-86400000).toISOString().slice(0,10);
const attendance={cid,sid,day,mark:'present'};
await call('teacher','rpc/cc_record_attendance',attendance,204);
await call('outsider','rpc/cc_record_attendance',attendance,403);
assert.equal((await call('member','cc_class_attendance?select=status'))[0].status,'present');
assert.equal((await call('outsider','cc_class_attendance?select=status')).length,0);
console.log('PASS teacher attendance, own student view, unrelated account denied');
for(const [title,opens_at] of [['Scheduled',new Date(Date.now()+3600000).toISOString()],['Released',null]]){
  await call('teacher','cc_assignments',{class_id:cid,title,instructions:'Test exercise',due_at:new Date(Date.now()+86400000).toISOString(),opens_at,max_marks:10},201);
}
assert.equal((await call('teacher','cc_assignments?select=title')).length,3);
const rows=await call('member','cc_assignments?select=title');
assert.deepEqual(rows.map(x=>x.title).sort(),['Earlier','Released']);
const feed=await call('member','rpc/cc_notification_feed',{});
assert.ok(feed.some(r=>r.title==='Released')&&!feed.some(r=>r.title==='Scheduled'));
console.log('PASS scheduled assignment and private notification filtering');
await call('admin','rpc/cc_revoke_paid',{p_user:sid},204);
for(const path of ['cc_assignments?select=title','cc_classrooms?select=id','cc_class_attendance?select=status'])assert.equal((await call('member',path)).length,0);
console.log('PASS access revocation on an existing session');
