'use strict';
/* Local aggregate practice evidence. No network, analytics or cloud backup calls. */
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.CCLearn=Object.assign({},api,api.createStore({
  getItem:key=>root.localStorage.getItem(key),setItem:(key,value)=>root.localStorage.setItem(key,value),removeItem:key=>root.localStorage.removeItem(key)
 },()=>root.CCAccess?.account()||null));
})(typeof window==='object'?window:globalThis,()=>{
 const modules={pyq:['Interactive PYQs','pyq.html'],organic:['Advanced Organic Chemistry','organic.html'],ncert:['NCERT Xtract','ncert.html'],physical:['Physical Numericals','physical.html'],exam:['Examination Centre','exam.html']};
 const goals=[10,20,30,50,100],limit=200;
 const text=(v,n=160)=>typeof v==='string'&&v.trim().length<=n?v.trim():'';
 const count=v=>Number.isSafeInteger(v)&&v>=0&&v<=10000;
 const day=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
 const iso=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))?new Date(v).toISOString():null;
 function chapter(v){
  if(!v||!count(v.total)||!v.total||!count(v.correct)||v.correct>v.total)return null;
  const name=text(v.chapter),id=text(String(v.chapterId??name));
  if(!name||!id||name==='Mixed chapters'||name==='Mixed exam')return null;
  return {chapter:name,chapterId:id,total:v.total,correct:v.correct};
 }
 function normalize(v){
  if(!v||!Object.hasOwn(modules,v.module)||!count(v.total)||!count(v.correct)||v.correct>v.total||!v.total||!iso(v.date))return null;
  const chapters=Array.isArray(v.chapters)?v.chapters.slice(0,100).map(chapter).filter(Boolean):[];
  if(chapters.reduce((n,x)=>n+x.total,0)>v.total||chapters.reduce((n,x)=>n+x.correct,0)>v.correct||chapters.reduce((n,x)=>n+x.total-x.correct,0)>v.total-v.correct)return null;
  const unique=new Set(chapters.map(x=>x.chapterId));if(unique.size!==chapters.length)return null;
  return {module:v.module,chapter:text(v.chapter)||'Mixed chapters',correct:v.correct,total:v.total,date:iso(v.date),seconds:count(v.seconds)?v.seconds:0,chapters};
 }
 function normalizeHistory(rows){return Array.isArray(rows)?rows.slice(0,limit).map(normalize).filter(Boolean):[]}
 function group(rows){
  const sums=new Map();for(const row of rows){const c=chapter({chapter:row.chapter,chapterId:row.chapterId,total:1,correct:row.correct===true?1:0});if(!c)continue;
   const old=sums.get(c.chapterId)||{...c,total:0,correct:0};old.total++;old.correct+=c.correct;sums.set(c.chapterId,old);
  }return [...sums.values()];
 }
 function href(m,id){return Object.hasOwn(modules,m)?'./'+modules[m][1]+(id?'?reviewChapter='+encodeURIComponent(id):''):'#practice'}
 function selectChapter(select,search=typeof location==='object'?location.search:''){
  const chosen=new URLSearchParams(search).get('reviewChapter');if(chosen===null||!select||![...select.options].some(o=>o.value===chosen))return false;
  select.value=chosen;select.dispatchEvent(new Event('change'));return true;
 }
 function summarize(history,now=new Date()){
  const rows=normalizeHistory(history).filter(r=>Date.parse(r.date)<=now.getTime()+60000).sort((a,b)=>b.date.localeCompare(a.date));const counts={total:0,correct:0,daily:0,streak:0,sessions:rows.length};
  const byModule=new Map(),byChapter=new Map(),days=new Set();
  for(const r of rows){counts.total+=r.total;counts.correct+=r.correct;const d=day(new Date(r.date));days.add(d);if(d===day(now))counts.daily+=r.total;
   const m=byModule.get(r.module)||{module:r.module,total:0,correct:0};m.total+=r.total;m.correct+=r.correct;byModule.set(r.module,m);
   for(const c of r.chapters){const key=JSON.stringify([r.module,c.chapterId]),v=byChapter.get(key)||{module:r.module,chapter:c.chapter,chapterId:c.chapterId,total:0,correct:0,last:r.date,sessions:0};v.total+=c.total;v.correct+=c.correct;v.sessions++;if(r.date>v.last)v.last=r.date;byChapter.set(key,v)}
  }
  const cursor=new Date(now);if(!days.has(day(cursor)))cursor.setDate(cursor.getDate()-1);while(days.has(day(cursor))){counts.streak++;cursor.setDate(cursor.getDate()-1)}
  const chapters=[...byChapter.values()].map(v=>{
   const accuracy=Math.round(100*v.correct/v.total),rate=v.correct/v.total;
   const band=v.total<10?'Build evidence':rate<.6?'Review priority':rate<.8?'Developing':'Strong practice';
   const interval=v.total<10?2:rate<.6?1:rate<.8?3:7,due=new Date(v.last);due.setDate(due.getDate()+interval);
   return {...v,accuracy,band,due:day(due),isDue:day(due)<=day(now),href:href(v.module,v.chapterId)};
  });
  const priority={'Review priority':0,'Build evidence':1,Developing:2,'Strong practice':3};
  chapters.sort((a,b)=>Number(b.isDue)-Number(a.isDue)||priority[a.band]-priority[b.band]||a.due.localeCompare(b.due)||a.accuracy-b.accuracy||a.chapter.localeCompare(b.chapter));
  return {...counts,history:rows,chapters,modules:[...byModule.values()],revision:chapters.slice(0,5),accuracy:counts.total?Math.round(100*counts.correct/counts.total):null};
 }
 function createStore(storage,identity,clock=()=>new Date()){
  function key(kind,owner=identity()){
   return typeof owner==='string'&&owner.length>0&&owner.length<=160&&owner===identity()?'cc-learning-v2:'+kind+':'+encodeURIComponent(owner):null;
  }
  function get(kind,def,owner){try{const k=key(kind,owner);return k?JSON.parse(storage.getItem(k)||'null')??def:def}catch{return def}}
  function set(kind,value,owner){try{const k=key(kind,owner);if(!k)return false;storage.setItem(k,JSON.stringify(value));return true}catch{return false}}
  function remove(kind,owner){try{const k=key(kind,owner);if(!k)return false;storage.removeItem(k);return true}catch{return false}}
  function read(){const v=get('progress',{});return {goal:goals.includes(v?.goal)?v.goal:20,history:normalizeHistory(v?.history)}}
  function record(owner,input){
   if(!owner||owner!==identity())return false;
   const entry=normalize({...input,date:clock().toISOString()});if(!entry)return false;
   const current=read();return set('progress',{goal:current.goal,history:[entry,...current.history].slice(0,limit)},owner);
  }
  function saveGoal(goal){if(!goals.includes(goal))return false;return set('progress',{...read(),goal})}
  function clearHistory(module){const v=read();return set('progress',{...v,history:module?v.history.filter(r=>r.module!==module):[]})}
  function bookmarks(){const v=get('bookmarks',[]);return Array.isArray(v)?v.slice(0,200).filter(q=>q&&Object.hasOwn(modules,q.module)&&text(q.id,200)&&text(q.title,300)):[]}
  function saveBookmarks(v){return Array.isArray(v)&&set('bookmarks',v.slice(0,200))}
  return {account:identity,read,record,saveGoal,clearHistory,bookmarks,saveBookmarks,scopeRead:get,scopeWrite:set,scopeRemove:remove};
 }
 return {modules,goals,group,summarize,href,selectChapter,normalize,createStore};
});
