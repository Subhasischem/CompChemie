'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),E=require('../exam-engine.js').CCExam,A=require('../assessment-learning.js');
const q=(id,chapter='Solutions',kind='single',answer_spec=['A'],assets=[id])=>({id,chapter,kind,answer_spec,assets,layout:'isolated'});
const state=(choice=[],numeric='',bad=false,seconds=0)=>({choice,numeric,bad,mark:false,seconds});
test('strict numerical input and publisher keys including ordered pairs, ranges and alternatives',()=>{
 for(const [v,k,yes] of [['2,3','2&3',true],['3,2','2&3',false],['0x2,3','2&3',false],['1.5','1:2',true],['1','1:2:3',false],['0','0|1',true],['0','0|',false],['1e-3','.001',true],['−2','-2',true],['Infinity','Infinity',false],['','0',false]])assert.equal(E.numeric(v,k),yes,v+' / '+k);
 assert.equal(E.validKey(q('x','A','single',['AB'])),false);assert.equal(E.validKey(q('x','A','multiple',['AA'])),false);assert.equal(E.validKey(q('x','A','multiple',[3])),false);
});
test('existing scoring compatibility and opt-in proportional credit',()=>{
 const r=q('m','Bonding','multiple',['ABC']);
 assert.deepEqual(E.grade(r,state(['A']),'JEE Advanced'),{max:4,score:-2,status:'Incorrect'});
 assert.deepEqual(E.grade(r,state(['A']),'JEE Advanced',true),{max:4,score:1.33,status:'Partial'});
 assert.deepEqual(E.grade(r,state(['A','B']),'JEE Advanced',true),{max:4,score:2.67,status:'Partial'});
 assert.equal(E.grade(r,state(['D']),'JEE Advanced',true).score,-2);
 assert.equal(E.grade(r,state(['A','D']),'JEE Advanced',true).score,-2);
 assert.equal(E.grade(r,state(['A','A']),'JEE Advanced',true).score,-2);
 assert.equal(E.grade(r,state(['C','B','A']),'JEE Advanced',true).score,4);
 assert.equal(E.grade(r,state([]),'JEE Advanced',true).score,0);
 assert.deepEqual(E.grade(r,state(['A'],'',true),'JEE Advanced',true),{max:0,score:0,status:'Excluded'});
 assert.equal(E.grade(q('broken','X','single',['XX']),state(['A']),'Mixed').status,'Excluded');
});
test('quality screening excludes invalid keys, duplicate IDs, conflicting image keys and missing assets',()=>{
 const rows=[q('good'),q('missing'),q('dupe'),q('dupe'),q('bad','Solutions','single',['AB']),q('same1','A','single',['A'],['same']),q('same2','A','single',['A'],['same']),q('conflict1','A','single',['A'],['conflict']),q('conflict2','A','single',['B'],['conflict']),{...q('excerpt'),layout:'excerpt'}];
 const assets=Object.fromEntries(['good','dupe','bad','same','conflict','excerpt'].map(x=>[x,'data:'+x]));
 const r=A.candidates(rows,assets,E,x=>x.layout==='isolated');
 assert.deepEqual(r.pool.map(x=>x.id),['good','same1']);assert.equal(r.invalid,3);assert.equal(r.duplicates,5);
});
const record=(items)=>({mode:'Mixed',date:'2026-12-29T00:00:00Z',score:0,max:12,correct:0,partial:0,wrong:1,blank:0,excluded:0,items});
test('balanced selection and adaptive/revision/confidence strategies use distinct local outcomes and no duplicates',()=>{
 const pool=[q('a','Solutions'),q('b','Solutions'),q('c','Bonding'),q('d','Kinetics')],h=[record([{id:'a',chapter:'Solutions',status:'Incorrect',seconds:5},{id:'c',chapter:'Bonding',status:'Correct',seconds:5}])];
 const stable=()=>.9999;
 assert.equal(new Set(A.choose(pool,3,'balanced',[],stable).map(x=>x.chapter)).size,3);
 assert.equal(A.choose(pool,1,'adaptive',h,stable)[0].id,'a');assert.equal(A.choose(pool,1,'revision',h,stable)[0].id,'a');assert.equal(A.choose(pool,1,'confidence',h,stable)[0].id,'c');
 const high=[record([{id:'a',chapter:'Solutions',status:'Correct',seconds:5},{id:'c',chapter:'Bonding',status:'Correct',seconds:5}])];
 assert.ok(['b','d'].includes(A.choose(pool,1,'adaptive',high,stable)[0].id));
 assert.equal(new Set(A.choose(pool,4,'adaptive',h,stable).map(x=>x.id)).size,4);
 assert.equal(A.evidence([...h,...h]).latest.size,2);
});
test('mistake and pacing summary excludes incomplete questions from denominator; no raw answers stored',()=>{
 const rows=[{r:q('a'),s:state(['A'],'',false,4),g:{status:'Correct',score:4,max:4}},{r:q('b'),s:state(['B'],'secret answer',false,6),g:{status:'Incorrect',score:-1,max:4}},{r:q('c','Bonding'),s:state([], '',false,2),g:{status:'Unanswered',score:0,max:4}},{r:q('d','Bonding'),s:state(['A'],'',true,3),g:{status:'Excluded',score:0,max:0}}];
 const s=A.summary(rows);assert.equal(s.score,3);assert.equal(s.max,12);assert.equal(s.excluded,1);assert.equal(s.chapters[0].chapter,'Bonding');assert.equal(s.chapters[0].total,1);assert.ok(!JSON.stringify(s.items).includes('secret answer'));
});
test('account-scoped assessment storage rejects stale writes, does not import legacy storage, and clears only active account',()=>{
 const db=new Map([['cc-exam-active-v1','{"private":"old"}']]);let id='A';const store=A.store({getItem:k=>db.get(k),setItem:(k,v)=>db.set(k,v),removeItem:k=>db.delete(k)},()=>id);
 assert.equal(store.read('active',null),null);assert.ok(store.write('active',{secret:'A'},'A'));id='B';assert.equal(store.read('active',null),null);assert.equal(store.write('active',{secret:'A'},'A'),false);assert.equal(store.remove('active','A'),false);store.write('active',{secret:'B'},'B');store.remove('active','B');id='A';assert.equal(store.read('active',null).secret,'A');assert.ok(db.has('cc-exam-active-v1'));
});
test('resume validates index, unique eligible IDs, timer, types and answer data',()=>{
 const now=Date.now(),r=q('a'),map=new Map([['a',r]]),base={mode:'Mixed',strategy:'adaptive',partial:false,ids:['a'],states:[state(['A'])],i:0,start:now,deadline:now+60000};
 assert.ok(A.validSession(base,map,E,now));assert.ok(A.validSession({...base,start:now-120000,deadline:now-60000},map,E,now));
 for(const x of [{i:1},{ids:['a','a'],states:[state(),state()]},{ids:['missing']},{deadline:now+200*60000},{states:[{...state(),choice:['A','B']}]},{states:[{...state(),seconds:-1}]},{mode:'__proto__'}])assert.equal(A.validSession({...base,...x},map,E,now),false);
});
