const test=require('node:test'),assert=require('node:assert/strict');
const W=require('../classroom-workflow.js');
test('schedule validates chronology, preserves immediate assignments, and classifies release',()=>{
 const now=Date.parse('2026-12-29T10:00:00Z');
 assert.deepEqual(W.schedule('', '',now),{opens_at:null,due_at:null});
 assert.throws(()=>W.schedule('invalid','',now));
 assert.throws(()=>W.schedule('2026-12-31T00:00Z','2026-12-30T00:00Z',now));
 assert.throws(()=>W.schedule('','2026-12-28T00:00Z',now));
 const dates=W.schedule('2026-12-30T00:00Z','2026-12-31T00:00Z',now);
 assert.equal(W.state(dates,now),'Scheduled');assert.equal(W.state(dates,Date.parse(dates.opens_at)),'Open');
 assert.equal(W.state(dates,Date.parse(dates.due_at)+1),'Closed');
 assert.equal(W.dateLocal(new Date('2026-12-29T20:00:00Z')),'2026-12-30');
});
test('student scope excludes other students, classes, drafts and grades without submissions',()=>{
 const assignments=[{id:'a'}],members=[{student_id:'s'},{student_id:'other'}];
 const submissions=[{assignment_id:'a',student_id:'s'},{assignment_id:'a',student_id:'other'},{assignment_id:'other',student_id:'s'}];
 const grades=[{assignment_id:'a',student_id:'s',published:false},{assignment_id:'a',student_id:'other',published:true},{assignment_id:'other',student_id:'s',published:true}];
 const input={assignments,members,submissions,grades,id:'s'};
 assert.deepEqual(W.scope({...input,owner:false}),{submissions:[submissions[0]],grades:[]});
 assert.deepEqual(W.scope({...input,owner:true}),{submissions:submissions.slice(0,2),grades:grades.slice(0,2)});
});
test('dashboard excludes scheduled work from denominator and counts ungraded submissions',()=>{
 const assignments=[{id:'a'},{id:'b',opens_at:'2099-01-01T00:00Z'}],members=[{student_id:'s'}];
 assert.deepEqual(W.overview(assignments,[{assignment_id:'a',student_id:'s'}],members,[],0),{scheduled:1,open:1,closed:0,submitted:1,expected:1,ungraded:1});
});
test('account scope rejects stale pending responses and prevents deferred requests',async()=>{
 let valid=true,started=0,resolve;
 const q={eq(){return this},then(ok){started++;return new Promise(r=>{resolve=r}).then(ok)}};
 const db=W.scopedDb({from(){return q},rpc(){return q}},()=>valid);
 const pending=Promise.resolve(db.from('x').eq('id','a'));
 await new Promise(r=>setImmediate(r));assert.equal(started,1);
 const deferred=db.from('x');valid=false;resolve({data:'private'});
 await assert.rejects(pending,{code:'CC_STALE'});
 await assert.rejects(Promise.resolve(deferred),{code:'CC_STALE'});
 assert.throws(()=>db.rpc('write'),{code:'CC_STALE'});assert.equal(started,1);
});
