'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),L=require('../learning-progress.js');
const date='2026-12-29T10:00:00.000Z',now=new Date(date);
const row=(module,chapter,correct,total,id=chapter,when=date)=>({module,chapter,correct,total,date:when,seconds:15,chapters:[{chapter,chapterId:id,correct,total}]});
test('mixed chapter evidence, weighted rates, sparse evidence, revision dates and due ordering',()=>{
 const input=[row('pyq','Equilibrium',2,10),row('pyq','Equilibrium',1,5),row('organic','Carbonyls',8,10),row('ncert','Solutions',0,2,'0'),row('physical','Kinetics',7,10,'3'),row('exam','Ionic',4,5)];
 const s=L.summarize(input,now);assert.equal(s.total,42);assert.equal(s.correct,22);assert.equal(s.daily,42);assert.equal(s.sessions,6);assert.equal(s.streak,1);
 const eq=s.chapters.find(x=>x.chapter==='Equilibrium');assert.equal(eq.total,15);assert.equal(eq.correct,3);assert.equal(eq.accuracy,20);assert.equal(eq.band,'Review priority');assert.equal(eq.due,'2026-12-30');assert.equal(s.revision[0].chapter,'Equilibrium');
 const sparse=s.chapters.find(x=>x.chapter==='Solutions');assert.equal(sparse.band,'Build evidence');assert.equal(sparse.href,'./ncert.html?reviewChapter=0');
 assert.equal(s.chapters.find(x=>x.chapter==='Carbonyls').band,'Strong practice');assert.equal(s.chapters.find(x=>x.chapter==='Kinetics').band,'Developing');
 assert.deepEqual(L.group([{chapter:'A',correct:true},{chapter:'A',correct:false},{chapter:'B',correct:false}]),[{chapter:'A',chapterId:'A',total:2,correct:1},{chapter:'B',chapterId:'B',total:1,correct:0}]);
 const later=L.summarize(input,new Date('2026-12-31T10:00:00Z'));assert.equal(later.chapters.find(x=>x.chapter==='Equilibrium').isDue,true);assert.equal(later.chapters.find(x=>x.chapter==='Carbonyls').isDue,false);
});
test('zero, inconsistent, duplicate, malformed data cannot manufacture mastery',()=>{
 assert.equal(L.normalize(row('pyq','Bad',5,2)),null);assert.equal(L.normalize(row('unknown','Bad',1,1)),null);assert.equal(L.normalize(row('pyq','Bad',0,0)),null);
 const broken=row('pyq','Bad',1,2);broken.chapters=[{chapter:'A',chapterId:'A',correct:2,total:2}];assert.equal(L.normalize(broken),null);
 const mixed={...row('pyq','Mixed chapters',1,2),chapters:[]};assert.equal(L.summarize([mixed],now).chapters.length,0);assert.equal(L.summarize([mixed,null,{module:'pyq'}],now).total,2);
 assert.equal(L.href('unknown','javascript:alert(1)'),'#practice');assert.equal(L.href('pyq','A&B'),'./pyq.html?reviewChapter=A%26B');
});
test('account-scoped aggregate storage, goals, bookmarks, reset, cap, and preserved legacy data',()=>{
 const data=new Map([['cc-premium-history-v1','legacy'],['cc-pro-goal-v1','50']]);let owner=null;
 const storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)},S=L.createStore(storage,()=>owner,()=>now);
 assert.equal(S.record('A',row('pyq','A',1,2)),false);owner='A';assert.equal(S.read().goal,20);assert.equal(S.saveGoal(30),true);assert.equal(S.saveGoal(999),false);
 for(let i=0;i<210;i++)assert(S.record('A',row('pyq','A',1,2)));
 assert.equal(S.read().history.length,200);assert.equal(S.saveBookmarks([{id:'qa',title:'chapter question',module:'pyq'}]),true);
 assert(S.scopeWrite('exam',{fake:'A'},'A'));owner='B';assert.equal(S.read().history.length,0);assert.equal(S.read().goal,20);assert.equal(S.bookmarks().length,0);assert.equal(S.scopeRead('exam',null,'A'),null);assert.equal(S.record('A',row('pyq','A',1,2)),false);
 assert(S.record('B',row('exam','B',1,1)));owner=null;assert.equal(S.read().history.length,0);assert.equal(S.clearHistory(),false);owner='A';assert.equal(S.read().goal,30);assert.equal(S.bookmarks().length,1);assert(S.clearHistory('pyq'));assert.equal(S.read().history.length,0);assert.equal(data.get('cc-premium-history-v1'),'legacy');assert.equal(data.get('cc-pro-goal-v1'),'50');owner='B';assert.equal(S.read().history.length,1);
 const denied=L.createStore({getItem:()=>{throw Error('blocked')},setItem:()=>{throw Error('blocked')}},()=>owner,()=>now);assert.equal(denied.read().history.length,0);assert.equal(denied.record(owner,row('pyq','A',1,2)),false);
});
