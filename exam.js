'use strict';
(()=>{
 const $=id=>document.getElementById(id),E=window.CCExam,A=window.CCAssess,D=window.CC_PYQ,auth=window.CCAssessAccount;
 if(!D||!E||!A||!auth||!window.CCQ){$('available').textContent='Question bank or account service unavailable. Open online and retry.';return}
 const quality=A.candidates(D.records,D.assets,E,r=>CCQ.eligible(r,'isolated'));
 const map=new Map(quality.pool.map(r=>[r.id,r])),storage=A.store({getItem:k=>localStorage.getItem(k),setItem:(k,v)=>localStorage.setItem(k,v),removeItem:k=>localStorage.removeItem(k)},auth.account);
 let session=null,owner=null,timer=null,visit=null,onlyWrong=false,reviewRows=[];
 const hist=()=>A.readHistory(storage.read('history',[]));
 function pool(){return quality.pool.filter(r=>($('exam').value==='Mixed'||r.exam===$('exam').value)&&(!$('chapter').value||r.chapter===$('chapter').value)&&(!$('kind').value||r.kind===$('kind').value))}
 function filters(){const old=$('chapter').value;$('chapter').replaceChildren(new Option('All chapters',''));for(const c of [...new Set(quality.pool.filter(r=>($('exam').value==='Mixed'||r.exam===$('exam').value)&&(!$('kind').value||r.kind===$('kind').value)).map(r=>r.chapter))].sort())$('chapter').add(new Option(c,c));if([...$('chapter').options].some(x=>x.value===old))$('chapter').value=old;availability()}
 function availability(){const n=pool().length;$('available').textContent=n+' eligible question cards · '+quality.invalid+' invalid/incomplete and '+quality.duplicates+' duplicate/conflicting entries withheld across bank';$('start').disabled=!n||!auth.account();$('scheme').textContent=Object.entries(E.schemes[$('exam').value]).map(([k,v])=>k+': +'+v[0]+' / '+v[1]).join(' · ')+' · unanswered 0'+($('partial').checked?' · optional proportional partial credit':'');$('selectionNote').textContent=$('strategy').value==='adaptive'?'Based on your prior distinct question outcomes: weaker accuracy prioritizes missed questions; stronger accuracy prioritizes unseen questions. No calibrated difficulty.':$('strategy').value==='revision'?'Previously missed or partial questions are prioritised; remaining slots use the available pool.':$('strategy').value==='confidence'?'Previously correct questions are prioritised; remaining slots use the available pool.':'The question set is fixed at the start. No calibrated difficulty ratings.'}
 const validOwner=()=>!!owner&&auth.account()===owner;
 function persist(){if(validOwner()&&!storage.write('active',session,owner))$('imagewarning').textContent='Storage unavailable: keep this page open to avoid losing the test.'}
 function fresh(){return {choice:[],numeric:'',mark:false,bad:false,seconds:0}}
 function flush(){if(visit!==null&&session){const now=Math.min(Date.now(),session.deadline);session.states[session.i].seconds=Math.min(10800,session.states[session.i].seconds+Math.max(0,now-visit)/1000)}visit=null}
 function enter(){visit=document.hidden?null:Math.min(Date.now(),session.deadline)}
 function saved(){const available=!!storage.read('active',null);$('resume').hidden=!available;$('discard').hidden=!available}
 function start(){
  owner=auth.account();if(!owner)return;
  const count=Number($('count').value),min=Number($('minutes').value);
  if(!Number.isInteger(count)||count<1||count>100||!Number.isInteger(min)||min<1||min>180){alert('Choose valid whole-number question count and duration.');return}
  const a=pool();if(a.length<count){alert('Only '+a.length+' eligible questions. Reduce the count.');return}
  if(storage.read('active',null)&&!confirm('Replace your existing saved mock?'))return;
  const strategy=$('strategy').value,now=Date.now(),chosen=A.choose(a,count,strategy,hist());
  session={ids:chosen.map(r=>r.id),states:chosen.map(fresh),i:0,mode:$('exam').value,strategy,partial:$('partial').checked,start:now,deadline:now+min*60000};persist();open();
 }
 function open(){if(!validOwner())return;$('setup').hidden=true;$('result').hidden=true;$('test').hidden=false;enter();render();$('position').focus();tick();clearInterval(timer);if(!$('test').hidden)timer=setInterval(tick,250)}
 function tick(){if(!validOwner()||!session||$('test').hidden)return;const n=Math.max(0,Math.ceil((session.deadline-Date.now())/1000));$('clock').textContent=Math.floor(n/60)+':'+String(n%60).padStart(2,'0');$('clock').classList.toggle('urgent',n<=60);if(!n)finish(true)}
 function active(){if(!validOwner()||!session||$('test').hidden)return false;if(Date.now()>=session.deadline){finish(true);return false}return true}
 function go(i){if(!active()||i<0||i>=session.ids.length)return;flush();session.i=i;enter();persist();render();$('position').focus()}
 function palette(){const box=$('palette');box.replaceChildren();let n=0,m=0,b=0;session.ids.forEach((id,i)=>{const s=session.states[i],r=map.get(id),a=E.answered(r,s);if(a&&!s.bad)n++;if(s.mark)m++;if(s.bad)b++;const x=document.createElement('button');x.type='button';x.textContent=(i+1)+(s.bad?' !':s.mark?' ★':a?' ✓':' ○');x.className=s.bad?'flagged':s.mark?'marked':a?'answered':'';if(i===session.i){x.classList.add('current');x.setAttribute('aria-current','step')}x.setAttribute('aria-label','Question '+(i+1)+', '+(s.bad?'flagged incomplete':s.mark?'marked for review':a?'answered':'unanswered'));x.onclick=()=>go(i);box.append(x)});$('counts').textContent=n+' answered · '+m+' review · '+b+' incomplete'}
 function render(){
  if(!validOwner())return;const i=session.i,r=map.get(session.ids[i]),s=session.states[i];
  $('position').textContent='Question '+(i+1)+' / '+session.ids.length;$('meta').textContent=[r.exam,r.year,r.chapter,'Source Q'+r.no,r.kind].join(' · ');$('pictures').replaceChildren();$('imagewarning').textContent='';
  for(const a of r.assets){const im=CCQ.image(D.assets[a],'Source question '+r.no,r.id,a);im.addEventListener('ccq-image-error',()=>{if(!validOwner()||!session||session.ids[session.i]!==r.id||!im.isConnected)return;s.bad=true;persist();palette();$('bad').setAttribute('aria-pressed','true');$('imagewarning').textContent='Image failed to load. This question is flagged and excluded unless you remove the flag.'});$('pictures').append(im)}
  $('opts').replaceChildren();$('numberwrap').hidden=r.kind!=='numerical';$('numeric').value=s.numeric;
  if(r.kind!=='numerical')for(const c of 'ABCD'){const x=document.createElement('button');x.type='button';x.textContent=c;x.setAttribute('aria-label','Option '+c);x.setAttribute('aria-pressed',String(s.choice.includes(c)));x.onclick=()=>{if(!active())return;s.choice=r.kind==='multiple'?(s.choice.includes(c)?s.choice.filter(k=>k!==c):[...s.choice,c]):[c];persist();for(const button of $('opts').children)button.setAttribute('aria-pressed',String(s.choice.includes(button.textContent)));palette()};$('opts').append(x)}
  $('mark').setAttribute('aria-pressed',String(s.mark));$('bad').setAttribute('aria-pressed',String(s.bad));$('prev').disabled=i===0;$('next').disabled=i===session.ids.length-1;palette()
 }
 function history(){const h=hist();$('history').replaceChildren();for(const r of h.slice(0,10)){const p=document.createElement('p');p.textContent=r.mode+' · '+r.score+' / '+r.max+' · '+r.correct+' correct, '+r.partial+' partial · '+new Date(r.date).toLocaleString();$('history').append(p)}if(!$('history').children.length)$('history').textContent='No completed mocks for this account yet.';saved()}
 function showSetup(){clearInterval(timer);visit=null;session=null;reviewRows=[];$('test').hidden=true;$('result').hidden=true;$('setup').hidden=false;for(const k of ['review','chapters','revision','pictures','opts','palette'])$(k).replaceChildren();$('numeric').value='';$('summary').textContent='';$('timeSummary').textContent='';history();availability()}
 function review(){ $('review').replaceChildren();if(!validOwner())return;for(const [i,x] of reviewRows.entries()){if(onlyWrong&&['Correct','Excluded'].includes(x.g.status))continue;const d=document.createElement('details'),s=document.createElement('summary');s.textContent='Q'+(i+1)+' · '+x.g.status+' · '+x.g.score+' marks · '+x.r.chapter+' · '+Math.round(x.s.seconds)+' s visible';d.append(s);d.addEventListener('toggle',()=>{if(!validOwner()||!d.open||d.children.length>1)return;for(const a of x.r.assets)d.append(CCQ.image(D.assets[a],'Review question',x.r.id,a));const p=document.createElement('p');const key=x.r.kind==='numerical'?x.r.answer_spec:E.keys(x.r).map(k=>k.split('').join(', ')).join(' or ');p.textContent='Your answer: '+(x.r.kind==='numerical'?x.s.numeric:x.s.choice.join(', '))+' · Publisher key: '+key;d.append(p)});$('review').append(d)}if(!$('review').children.length)$('review').textContent='No questions in this review filter.'}
 function finish(auto){
  if(!validOwner()||!session||$('test').hidden)return;if(!auto&&!confirm('Submit now? You cannot change answers after submission.'))return;
  flush();clearInterval(timer);$('test').hidden=true;
  reviewRows=session.ids.map((id,i)=>{const r=map.get(id),s=session.states[i];return {r,s,g:E.grade(r,s,session.mode,session.partial)}});
  const stats=A.summary(reviewRows),{chapters,...record}=stats,rec={...record,mode:session.mode,date:new Date().toISOString()};
  const total=chapters.reduce((n,c)=>n+c.total,0);
  if(total&&window.CCLearn?.account()===owner)CCLearn.record(owner,{module:'exam',chapter:chapters.length===1?chapters[0].chapter:'Mixed exam',correct:stats.correct,total,seconds:Math.min(10000,Math.max(0,Math.round((Date.now()-session.start)/1000))),chapters});
  const savedOK=storage.write('history',[rec,...hist()].slice(0,50),owner);storage.remove('active',owner);
  $('result').hidden=false;const attempts=stats.correct+stats.partial+stats.wrong;
  $('summary').textContent=(auto?'Time expired · ':'')+stats.score+' / '+stats.max+' marks · '+stats.correct+' correct · '+stats.partial+' partial · '+stats.wrong+' incorrect · '+stats.blank+' unanswered · '+stats.excluded+' excluded · exact attempt accuracy '+(attempts?Math.round(100*stats.correct/attempts)+'%':'—')+(savedOK?'':' · History not saved (storage unavailable)');
  $('chapters').replaceChildren();for(const c of chapters){const p=document.createElement('p');p.textContent=c.chapter+' · '+c.correct+'/'+c.total+' fully correct · '+c.partial+' partial · '+c.wrong+' incorrect · '+c.blank+' unanswered';$('chapters').append(p)}
  const seconds=stats.items.filter(x=>x.status!=='Excluded').reduce((n,x)=>n+x.seconds,0);$('timeSummary').textContent='Approximate visible question time: '+seconds+' s · '+(chapters.length?'Use per-question time in review to identify pacing issues.':'No scorable questions.')+' The timer continues while away.';
  $('revision').replaceChildren();for(const c of chapters.filter(c=>c.wrong+c.partial+c.blank>0).slice(0,5)){const p=document.createElement('p'),b=document.createElement('button');p.textContent=c.chapter+' · '+(c.wrong+c.partial+c.blank)+' of '+c.total+' to revisit';b.type='button';b.textContent='Revise '+c.chapter;b.onclick=()=>{if(!validOwner())return;$('exam').value=session.mode;$('kind').value='';filters();$('chapter').value=c.chapter;$('strategy').value='revision';$('count').value=Math.max(1,Math.min(10,pool().length));showSetup()};$('revision').append(p,b)}if(!$('revision').children.length)$('revision').textContent='No missed questions in this attempt. Try another chapter.';
  onlyWrong=false;$('wrongonly').textContent='Show missed / partial / unanswered';review();history();$('result-heading').focus()
 }
 $('exam').onchange=filters;$('kind').onchange=filters;$('chapter').onchange=availability;$('strategy').onchange=availability;$('partial').onchange=availability;
 $('preset').onclick=()=>{const [n,m]=A.presets[$('exam').value];$('count').value=Math.min(n,Math.max(pool().length,1));$('minutes').value=m};
 $('start').onclick=start;$('resume').onclick=()=>{owner=auth.account();if(!owner)return;const r=storage.read('active',null);if(!A.validSession(r,map,E)){alert('Saved mock is unavailable. Start a new one.');return}session=r;open()};
 $('discard').onclick=()=>{const id=auth.account();if(id&&confirm('Discard your saved mock?')){storage.remove('active',id);saved()}};
 $('erase').onclick=()=>{const id=auth.account();if(id&&confirm('Clear your saved mock and assessment history on this browser?')){storage.remove('active',id);storage.remove('history',id);showSetup()}};
 $('numeric').oninput=()=>{if(!active())return;session.states[session.i].numeric=$('numeric').value.slice(0,100);persist();palette()};
 $('clear').onclick=()=>{if(!active())return;const s=session.states[session.i];s.numeric='';s.choice=[];persist();render()};
 $('mark').onclick=()=>{if(!active())return;const s=session.states[session.i];s.mark=!s.mark;persist();render()};
 $('bad').onclick=()=>{if(!active())return;const s=session.states[session.i];s.bad=!s.bad;persist();render()};
 $('prev').onclick=()=>go(session.i-1);$('next').onclick=()=>go(session.i+1);$('submit').onclick=()=>finish(false);$('again').onclick=showSetup;
 $('wrongonly').onclick=()=>{if(!validOwner())return;onlyWrong=!onlyWrong;$('wrongonly').textContent=onlyWrong?'Show all questions':'Show missed / partial / unanswered';review()};
 document.addEventListener('visibilitychange',()=>{if(validOwner()&&session&&!$('test').hidden){flush();persist();tick();if(!$('test').hidden)enter()}});
 window.addEventListener('pagehide',()=>{if(validOwner()&&session&&!$('test').hidden){flush();persist()}});
 window.addEventListener('pageshow',e=>{if(e.persisted&&validOwner()&&session&&!$('test').hidden){tick();if(!$('test').hidden)enter()}});
 window.addEventListener('cc-assessment-account-changed',()=>{clearInterval(timer);session=null;owner=null;reviewRows=[];visit=null;$('history').replaceChildren();$('review').replaceChildren();$('pictures').replaceChildren();$('numeric').value='';$('summary').textContent=''});
 $('start').disabled=true;$('resume').hidden=true;$('erase').disabled=true;
 auth.ready.then(id=>{if(!id||auth.account()!==id)return;owner=id;$('erase').disabled=false;filters();const chapter=new URLSearchParams(location.search).get('reviewChapter');if(chapter&&[...$('chapter').options].some(o=>o.value===chapter)){$('chapter').value=chapter;availability()}history()});
})();
