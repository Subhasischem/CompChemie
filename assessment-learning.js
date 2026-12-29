'use strict';
/* Account-local self-study data and question selection. No network or cloud sync. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.CCAssess=api})(typeof window==='object'?window:globalThis,()=>{
 const modes=['Mixed','NEET','JEE Main','JEE Advanced','WBJEE'],strategies=['random','balanced','adaptive','revision','confidence'];
 const bounded=(v,n)=>typeof v==='string'&&v.trim()&&v.length<=n;
 const statuses=['Correct','Partial','Incorrect','Unanswered','Excluded'];
 const isCount=x=>Number.isSafeInteger(x)&&x>=0&&x<=100;
 const maxTime=180*60;
 const presets={Mixed:[20,30],NEET:[45,45],'JEE Main':[25,40],'JEE Advanced':[20,45],WBJEE:[30,40]};
 function candidates(records,assets,E,quality){
   const byId=new Map(),byImage=new Map();let invalid=0,duplicates=0;
   for(const r of records){if(!r||!bounded(r.id,200)||!bounded(r.chapter,160)||!quality(r)||!Array.isArray(r.assets)||!r.assets.length||!r.assets.every(a=>typeof a==='string'&&typeof assets[a]==='string'&&assets[a])||!E.validKey(r)){invalid++;continue}
     if(!byId.has(r.id))byId.set(r.id,[]);byId.get(r.id).push(r);
   }
   for(const rows of byId.values()){if(rows.length!==1){duplicates+=rows.length;continue}const r=rows[0],key=JSON.stringify(r.assets);if(!byImage.has(key))byImage.set(key,[]);byImage.get(key).push(r)}
   const pool=[];for(const rows of byImage.values()){const signature=r=>JSON.stringify([r.kind,r.kind==='numerical'?r.answer_spec:E.keys(r).slice().sort()]);if(rows.some(r=>signature(r)!==signature(rows[0]))){duplicates+=rows.length;continue}pool.push(rows[0]);duplicates+=rows.length-1}
   return {pool,invalid,duplicates};
 }
 function readHistory(raw){if(!Array.isArray(raw))return [];return raw.slice(0,50).filter(x=>x&&modes.includes(x.mode)&&Number.isFinite(Date.parse(x.date))&&Number.isFinite(x.score)&&Number.isFinite(x.max)&&x.max>=0&&statuses.every((_,i)=>isCount(x[['correct','partial','wrong','blank','excluded'][i]]))&&Array.isArray(x.items)&&x.items.length<=100).map(x=>({mode:x.mode,date:x.date,score:x.score,max:x.max,correct:x.correct,partial:x.partial,wrong:x.wrong,blank:x.blank,excluded:x.excluded,items:x.items.filter(i=>i&&bounded(i.id,200)&&bounded(i.chapter,160)&&statuses.includes(i.status)&&Number.isFinite(i.seconds)&&i.seconds>=0&&i.seconds<=maxTime).map(i=>({id:i.id,chapter:i.chapter,status:i.status,seconds:i.seconds}))}))}
 function evidence(history){
   const latest=new Map(),chapters=new Map();
   for(const h of readHistory(history))for(const x of h.items){if(x.status==='Excluded'||latest.has(x.id))continue;latest.set(x.id,x);const c=chapters.get(x.chapter)||{chapter:x.chapter,total:0,correct:0,missed:0};c.total++;if(x.status==='Correct')c.correct++;else c.missed++;chapters.set(x.chapter,c)}
   return {latest,chapters};
 }
 function shuffle(a,random){a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.max(0,Math.min(i,Math.floor(random()*(i+1))));[a[i],a[j]]=[a[j],a[i]]}return a}
 function choose(pool,count,strategy,history,random=Math.random){
   const rows=shuffle(pool,random);if(!strategies.includes(strategy)||strategy==='random')return rows.slice(0,count);
   const {latest,chapters}=evidence(history);
   const groups=new Map();for(const r of rows){if(!groups.has(r.chapter))groups.set(r.chapter,[]);groups.get(r.chapter).push(r)}
   const order=[...groups.keys()];
   if(strategy==='balanced'){const result=[];while(result.length<count&&order.some(k=>groups.get(k).length))for(const k of order){if(result.length===count)break;if(groups.get(k).length)result.push(groups.get(k).shift())}return result}
   const missed=r=>latest.has(r.id)&&latest.get(r.id).status!=='Correct',known=r=>latest.has(r.id)&&latest.get(r.id).status==='Correct';
   const priority=r=>{const c=chapters.get(r.chapter);return c?c.missed/c.total:0.5};
   if(strategy==='revision')return rows.sort((a,b)=>Number(missed(b))-Number(missed(a))||priority(b)-priority(a)||Number(known(a))-Number(known(b))).slice(0,count);
   if(strategy==='confidence')return rows.sort((a,b)=>Number(known(b))-Number(known(a))||Number(missed(a))-Number(missed(b))).slice(0,count);
   // Adaptive practice: choose missed questions if prior distinct accuracy is low,
   // otherwise prefer unseen questions. No claim of calibrated item difficulty.
   const values=[...latest.values()],accuracy=values.length?values.filter(x=>x.status==='Correct').length/values.length:null;
   if(accuracy===null)return choose(rows,count,'balanced',[],random);
   const rank=r=>accuracy<.7?(missed(r)?2:known(r)?0:1):(!latest.has(r.id)?2:missed(r)?1:0);
   return rows.sort((a,b)=>rank(b)-rank(a)||priority(b)-priority(a)).slice(0,count);
 }
 function summary(rows){const chapters=new Map(),counts={correct:0,partial:0,wrong:0,blank:0,excluded:0};let score=0,max=0;
   const items=rows.map(({r,s,g})=>{const {status}=g,k={Correct:'correct',Partial:'partial',Incorrect:'wrong',Unanswered:'blank',Excluded:'excluded'}[status];counts[k]++;score+=g.score;max+=g.max;const seconds=Math.max(0,Math.min(maxTime,Math.round(Number(s.seconds)||0)));if(status!=='Excluded'){const c=chapters.get(r.chapter)||{chapter:r.chapter,total:0,correct:0,partial:0,wrong:0,blank:0,seconds:0};c.total++;c[k]++;c.seconds+=seconds;chapters.set(r.chapter,c)}return {id:r.id,chapter:r.chapter,status,seconds}});
   return {...counts,score:Math.round(score*100)/100,max,items,chapters:[...chapters.values()].sort((a,b)=>(b.wrong+b.blank+b.partial)/b.total-(a.wrong+a.blank+a.partial)/a.total)};
 }
 function validSession(s,map,E,now=Date.now()){if(!s||!modes.includes(s.mode)||!strategies.includes(s.strategy)||typeof s.partial!=='boolean'||!Array.isArray(s.ids)||!s.ids.length||s.ids.length>100||new Set(s.ids).size!==s.ids.length||!Array.isArray(s.states)||s.states.length!==s.ids.length||!Number.isInteger(s.i)||s.i<0||s.i>=s.ids.length||!Number.isFinite(s.start)||!Number.isFinite(s.deadline)||s.start>now+60000||s.deadline<=s.start||s.deadline-s.start>maxTime*1000)return false;
 return s.ids.every((id,i)=>{const r=map.get(id),x=s.states[i];return r&&E.validKey(r)&&x&&E.choices(x.choice)&&(r.kind==='multiple'||x.choice.length<=1)&&typeof x.numeric==='string'&&x.numeric.length<=100&&typeof x.mark==='boolean'&&typeof x.bad==='boolean'&&Number.isFinite(x.seconds)&&x.seconds>=0&&x.seconds<=maxTime})}
 function store(storage,account){const key=(id,type)=>'cc-assessment-v2:'+encodeURIComponent(id)+':'+type;return {read(type,fallback){const id=account();if(!id)return fallback;try{return JSON.parse(storage.getItem(key(id,type))||'null')??fallback}catch{return fallback}},write(type,value,id){if(!id||account()!==id)return false;try{storage.setItem(key(id,type),JSON.stringify(value));return true}catch{return false}},remove(type,id){if(!id||account()!==id)return false;try{storage.removeItem(key(id,type));return true}catch{return false}}}}
 return {modes,strategies,presets,candidates,readHistory,evidence,choose,summary,validSession,store};
});
