'use strict';
// Public examples are self-contained and do not read learning records or question banks.
(()=>{
  const $=id=>document.getElementById(id);
  const samples=[
    ['Which gas forms when zinc reacts with dilute hydrochloric acid?',
      ['Oxygen','Hydrogen','Carbon dioxide','Nitrogen'],1,
      'Zinc displaces hydrogen from the acid. The reaction is Zn + 2HCl → ZnCl₂ + H₂.'],
    ['A solution contains 0.25 mol of NaCl in 500 mL of solution. What is its molarity?',
      ['0.125 M','0.25 M','0.50 M','2.00 M'],2,
      'Divide moles of solute by litres of solution. 500 mL is 0.500 L, so 0.25 ÷ 0.500 = 0.50 M.'],
    ['Which molecule is linear even though its central atom has three lone pairs?',
      ['XeF₂','H₂O','NH₃','BF₃'],0,
      'In XeF₂ the three lone pairs occupy equatorial positions. The two Xe–F bonds point in opposite directions, 180° apart.']
  ];
  const levels=document.querySelectorAll('.levels button');
  function showSample(n){
    const [prompt,options,answer,reason]=samples[n];
    levels.forEach((button,i)=>button.setAttribute('aria-pressed',String(i===n)));
    $('prompt').textContent=prompt;
    $('explain').textContent='';
    $('options').replaceChildren();
    options.forEach((label,i)=>{
      const choice=document.createElement('button');
      choice.textContent=label;
      choice.onclick=()=>{
        for(const b of $('options').children)b.className='';
        choice.className=i===answer?'correct':'wrong';
        $('explain').textContent=i===answer?'Correct! '+reason:'Try again. '+label+' is not the answer.';
      };
      $('options').append(choice);
    });
  }
  levels.forEach((button,i)=>button.onclick=()=>showSample(i));
  showSample(0);

  // Orthographic ball-and-stick illustrations. The last field is the bonded parent.
  const models=[
    ['Ethanol','C₂H₅OH',[
      ['carbon',167,195,55],['carbon',292,134,57,0],['oxygen',400,212,49,1],
      ['hydrogen',86,115,30,0],['hydrogen',70,249,27,0],['hydrogen',195,303,33,0],
      ['hydrogen',279,43,27,1],['hydrogen',310,231,31,1],['hydrogen',472,153,27,2]]],
    ['Water','H₂O',[['oxygen',260,140,83],['hydrogen',119,249,50,0],['hydrogen',401,249,50,0]]],
    ['Carbon dioxide','CO₂',[['carbon',260,181,69],['oxygen',101,181,62,0],['oxygen',419,181,62,0]]]
  ];
  let current=0;
  function draw(n){
    current=(n+models.length)%models.length;
    const [name,formula,atoms]=models[current],layer=$('atoms');
    layer.replaceChildren();
    function add(type,attrs){
      const el=document.createElementNS('http://www.w3.org/2000/svg',type);
      for(const [key,v] of Object.entries(attrs))el.setAttribute(key,v);
      layer.append(el);
    }
    atoms.forEach(([,x,y,,parent])=>{
      if(parent===undefined)return;
      const [,x1,y1]=atoms[parent];
      for(const dy of current===2?[-13,13]:[0]){
        for(const [width,color,offset] of [[17,'#59898c',0],[13,'#93bec0',-1],[6,'#dffcf6',-3]]){
          add('line',{x1,y1:y1+dy+offset,x2:x,y2:y+dy+offset,stroke:color,'stroke-width':width});
        }
      }
    });
    atoms.forEach(([element,cx,cy,r])=>{
      add('circle',{cx,cy,r,fill:'url(#'+element+')'});
      add('ellipse',{cx:cx-r*.32,cy:cy-r*.49,rx:r*.18,ry:r*.095,fill:'white',opacity:'.58',
        transform:'rotate(-30 '+(cx-r*.32)+' '+(cy-r*.49)+')'});
    });
    $('molecule').setAttribute('aria-label','Ball-and-stick model of '+name);
    $('formula').textContent=formula;
    $('compound').textContent=name;
  }
  $('earlier').onclick=()=>draw(current-1);
  $('later').onclick=()=>draw(current+1);
  draw(0);
})();
(()=>{const $=id=>document.getElementById(id),status=$('member-status');const guestNote='Verify your email and get administrator approval for revision access.';
// This shortcut is optional. Help and the footer stay available after dismissal.
const shortcut=$('support-shortcut');
let clearance;
function positionShortcut(){
 if(clearance)clearance.disconnect();
 shortcut.classList.remove('obstructed');
 if(shortcut.hidden||getComputedStyle(shortcut).position!=='fixed'||!window.IntersectionObserver)return;
 // Watch just the area occupied by the shortcut, including a small touch margin.
 const {left,top}=shortcut.getBoundingClientRect(),overlaps=new Set();
 clearance=new IntersectionObserver(entries=>{
  for(const {target,isIntersecting} of entries){
   if(isIntersecting)overlaps.add(target);else overlaps.delete(target);
  }
  shortcut.classList.toggle('obstructed',overlaps.size>0);
 },{rootMargin:(4-top)+'px 0px 0px '+(4-left)+'px'});
 const controls='#guest-actions,#boards,#entrance,.exam-list,.admission-controls,#member-links,#expired-renew,#member-retry,figcaption,#study,#notice-board,.booster-link,#preview,#membership a,#membership details,#support,footer';
 document.querySelectorAll(controls).forEach(el=>clearance.observe(el));
}
$('close-support').hidden=false;
positionShortcut();
window.addEventListener('resize',positionShortcut);
$('close-support').onclick=()=>{
 shortcut.hidden=true;
 if(clearance)clearance.disconnect();
 window.removeEventListener('resize',positionShortcut);
 document.querySelector('nav a[href="#support"]').focus({preventScroll:true});
};
function chooseRole(teaching){
 const label=teaching?'Teacher':'Student';
 $('role-student').setAttribute('aria-pressed',String(!teaching));
 $('role-teacher').setAttribute('aria-pressed',String(teaching));
 $('role-price').textContent=teaching?'₹999/year after approval':'Starting at ₹99/month';
 $('role-detail').textContent=teaching?'Apply with a PDF CV to teach assigned students.':'Two 1-hour classes per subject each week.';
 $('role-login').setAttribute('aria-label',label+' sign in');
 $('role-login').href=teaching?'./account.html?role=teacher':'./account.html';
 $('role-signup').setAttribute('aria-label','Register for a '+label.toLowerCase()+' account');
 $('role-signup').href='./account.html?mode=register'+(teaching?'&role=teacher':'');
 if(!$('guest-actions').hidden)$('account-link').href=$('role-login').href;
}
$('role-student').onclick=()=>chooseRole(false);
$('role-teacher').onclick=()=>chooseRole(true);
function display(signedIn,approved){
 $('teacher-join').hidden=signedIn;
 if(!signedIn)$('account-link').href=$('role-login').href;
  $('guest-actions').hidden=signedIn;
  $('member-links').hidden=!approved;
  $('member-retry').hidden=!signedIn||approved;
  $('join').hidden=signedIn;
  $('account-link').textContent=signedIn?'My account':'Sign in ↗';
}
// Board cards only change the public preview, never a student's paid plan.
const boardSelect=$('availability-board'),boardCards=document.querySelectorAll('#boards [data-board]');
const entranceBoard=$('entrance-board'),entranceGrade=$('entrance-grade');
let previewVersion=0,previewClient;
function examLinksState(){
 if(!previewClient)return;
 const token=++previewVersion,grade=entranceGrade.value;
 for(const type of ['neet','jee']){
  const cohort=type+'-'+entranceBoard.value,tag=$(type+'-state');
  tag.textContent='Checking availability…';
  (async()=>{
   try{
    const {data,error}=await previewClient.rpc('cc_exam_info',{p_group:cohort,p_grade:grade});
    if(token!==previewVersion)return;
    if(error||data?.cohort!==cohort||data.grade!==grade||data.fee!==1499)throw Error();
    const label={soon:'Starting soon · Waiting list open',full:'Full · Waiting list open',available:'Seats available',conflict:'Timetable conflict'}[data.state];
    if(!label)throw Error();
    tag.textContent=Date.parse(data.expires_at)>Date.now()?'Your active batch':label;
   }catch{if(token===previewVersion)tag.textContent='Check availability in your account.'}
  })();
 }
}
function examLinks(){
 examLinksState();
 for(const type of ['neet','jee']){
  const link=$('choose-'+type),cohort=type+'-'+entranceBoard.value,grade=entranceGrade.value;
  link.href='./account.html?batch='+cohort+'&grade='+grade+'#entrance';
  link.textContent='Check '+type.toUpperCase()+' seats →';
  link.setAttribute('aria-label','Check '+type.toUpperCase()+' seats for '+entranceBoard.selectedOptions[0].text+', Class '+grade);
 }
}
entranceBoard.onchange=entranceGrade.onchange=examLinks;
examLinks();
function syncBoardCards(){
 entranceBoard.value=boardSelect.value;
 if(['11','12'].includes($('availability-grade').value))entranceGrade.value=$('availability-grade').value;
 examLinks();
 for(const card of boardCards){
  if(card.dataset.board===boardSelect.value)card.setAttribute('aria-current','true');
  else card.removeAttribute('aria-current');
 }
}
boardSelect.addEventListener('change',syncBoardCards);
for(const card of boardCards)card.addEventListener('click',event=>{
 if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
 boardSelect.value=card.dataset.board;
 boardSelect.dispatchEvent(new Event('change',{bubbles:true}));
});
if(!window.supabase){for(const x of ['neet-state','jee-state'])$(x).textContent='Availability unavailable. Retry online.';status.textContent='Account service unavailable. Retry online.';return}const c=window.supabase.createClient('https://xocwzadyaiqqoavdfwtr.supabase.co','sb_publishable_PHdWh-OsGkPZtietctKbBA_SGaXJmbi');if(window.CCAdmission){CCAdmission.landing(c,$);previewClient=c;examLinksState()}
const pages=new Set(['index.html','worksheet.html','pyq.html','organic.html','ncert.html','physical.html','exam.html','lab.html','offline.html','ai.html','classroom.html','pwa.html','shared-worksheets.html','share.html']);let rev=0;const next=new URLSearchParams(location.search).get('next');if(pages.has(next)){$('enter').href='./'+next;if(next==='share.html'){try{const h=sessionStorage.getItem('cc-member-share-hash');if(/^#[0-9a-f-]{36}$/i.test(h||''))$('enter').hash=h}catch{}}}
// Study records stay in memory only for the current verified session.
let teacher=false,studyRequest=0,allGrades=false;
const panel=$('study'),picker=$('study-grade'),topic=$('study-topic'),studyStatus=$('study-state');
for(let i=6;i<=12;i++)picker.add(new Option('Class '+i,String(i)));
function emptyStudy(){
 ++studyRequest;
 $('study-body').hidden=true;
 $('study-refresh').hidden=true;
 $('study-lesson').replaceChildren();
 $('study-questions').replaceChildren();
 topic.replaceChildren();
 topic.onchange=null;
 $('study-next').onclick=null;
 studyStatus.textContent='';
}
function closeStudy(){
 emptyStudy();
 panel.hidden=true;
 teacher=false;allGrades=false;
 $('study-picker').hidden=true;
}
function part(tag,value){
 const node=document.createElement(tag);
 node.textContent=value;
 return node;
}
async function readStudy(){
 emptyStudy();
 const request=studyRequest;
 studyStatus.textContent='Loading your notes…';
 try{
  let grade=picker.value;
  if(!allGrades){
   const result=await c.rpc('cc_paid_track');
   if(request!==studyRequest)return;
   if(result.error||!/^([6-9]|1[012])$/.test(result.data))throw Error();
   grade=result.data;
  }
  const {data:units,error}=await c.from('cc_study_units')
   .select('grade,unit,title,notes,example,items').eq('grade',Number(grade)).order('unit');
  if(request!==studyRequest)return;
  if(error||units?.length!==5||!units.every((u,i)=>u.grade===Number(grade)&&u.unit===i+1&&
    u.title&&u.notes&&u.example&&Array.isArray(u.items)&&u.items.length===5&&
    u.items.every(q=>Array.isArray(q)&&q.length===2&&q.every(v=>typeof v==='string'&&v))))throw Error();
  studyStatus.textContent='Class '+grade+' · 5 topics · 25 questions';
  units.forEach((u,i)=>topic.add(new Option(u.unit+'. '+u.title,String(i))));
  function show(){
   if(request!==studyRequest)return;
   const u=units[topic.selectedIndex];
   $('study-lesson').replaceChildren(part('h3',u.title),part('p',u.notes),part('strong','Worked example'),part('p',u.example));
   $('study-questions').replaceChildren(...u.items.map(([q,a])=>{
    const li=part('li',q),d=part('details','');
    d.append(part('summary','Check answer'),part('p',a));li.append(d);return li;
   }));
   $('study-next').textContent=u.unit===5?'Back to topic 1':'Next topic →';
  }
  topic.onchange=show;
  $('study-next').onclick=()=>{topic.selectedIndex=(topic.selectedIndex+1)%units.length;show();topic.focus();panel.scrollIntoView()};
  show();$('study-body').hidden=false;
 }catch{
  if(request!==studyRequest)return;
  studyStatus.textContent='Notes unavailable. Check your membership and internet connection.';
  $('study-refresh').hidden=false;
 }
}
$('study-open').onclick=()=>{
 panel.hidden=false;
 $('study-picker').hidden=!allGrades;
 readStudy();
 panel.scrollIntoView();
};
picker.onchange=readStudy;
$('study-refresh').onclick=readStudy;
window.addEventListener('offline',closeStudy);
window.addEventListener('online',()=>load());
window.addEventListener('pagehide',closeStudy);
window.addEventListener('pageshow',e=>{if(e.persisted)load()});
document.addEventListener('visibilitychange',()=>{if(document.hidden)closeStudy();else load()});
setInterval(async()=>{
 if(panel.hidden||document.hidden)return;
 const current=studyRequest;
 try{
  const res=await c.rpc('cc_membership_status');
  if(current!==studyRequest)return;
  if(res.error||res.data!==(allGrades&&!teacher?'admin':'active')){load();return}
  if(!allGrades||teacher){
   const course=await c.rpc('cc_paid_track');
   if(current===studyRequest&&(course.error||(teacher?course.data!=='teacher':!studyStatus.textContent.startsWith('Class '+course.data+' ·'))))load();
  }
 }catch{if(current===studyRequest)closeStudy()}
},60000);

const board=$('notice-board'),items=$('notice-items');
let noticeVersion=0,noticeKey='',expiryTimer;
function resetNotices(){
 noticeVersion++;clearTimeout(expiryTimer);noticeKey='';items.replaceChildren();board.hidden=true;
}
const stamp=value=>new Date(value).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'})+' IST';
async function refreshNotices(){
 const version=++noticeVersion;
 try{
  const {data,error}=await c.rpc('cc_visible_notices');
  if(version!==noticeVersion)return;
  if(error||!Array.isArray(data)||!data.length){resetNotices();return}
  const live=data.filter(x=>!x.expires_at||Date.parse(x.expires_at)>Date.now());
  const key=live.map(x=>x.id).join(',');
  if(key===noticeKey)return;
  clearTimeout(expiryTimer);
  const opened=new Set(Array.from(items.querySelectorAll('details[open]'),node=>node.dataset.id));
  items.replaceChildren();
  for(const x of live){
   const card=document.createElement('details'),title=document.createElement('summary');
   card.dataset.id=x.id;card.open=opened.has(x.id)||(!noticeKey&&x===live[0]);
   const audience=x.audience==='public'?'Public':x.audience==='teacher'?'Teachers':'Class '+x.audience;
   title.textContent=x.title;
   const meta=document.createElement('small'),body=document.createElement('p');
   meta.textContent=audience+' · '+stamp(x.posted_at)+(x.expires_at?' · Until '+stamp(x.expires_at):'');
   body.textContent=x.body;card.append(title,meta,body);items.append(card);
  }
  board.hidden=!live.length;noticeKey=key;
  const until=Math.min(...live.filter(x=>x.expires_at).map(x=>Date.parse(x.expires_at)));
  if(Number.isFinite(until))expiryTimer=setTimeout(()=>{resetNotices();refreshNotices()},Math.min(2147483647,Math.max(0,until-Date.now())));
 }catch{if(version===noticeVersion)resetNotices()}
}
setInterval(()=>{if(!document.hidden)refreshNotices()},60000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshNotices()});
window.addEventListener('pagehide',resetNotices);
window.addEventListener('pageshow',e=>{if(e.persisted)refreshNotices()});
const hero=document.querySelector('.hero');
let termTimer,refreshTimer,dashVersion=0;
const indiaDay=new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'short'});
const dashboardOps=CCOperations.centre(c,$('dash-ops'));
function sessionInfo(node,lesson,teaching,now){
 const start=Date.parse(lesson.starts);
 const when=start<=now?'In progress':indiaDay.format(start)===indiaDay.format(now)?'Today':'Upcoming';
 node.replaceChildren(part('strong','Class '+lesson.grade+' · '+lesson.topic),
  part('p',when+' · '+stamp(lesson.starts)+' · '+lesson.minutes+'\u00a0min'));
 if(teaching&&lesson.student_label)node.append(part('p','Student · '+lesson.student_label));
 if(/^https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/.test(lesson.meet)){
  const join=part('a','Join Google Meet ↗');
  join.href=lesson.meet;join.target='_blank';join.rel='noopener noreferrer';join.className='meet-now';
  join.setAttribute('aria-label','Join Google Meet for '+lesson.topic+' at '+stamp(lesson.starts));
  node.append(join);if(!teaching)CCOperations.bindJoin(c,join,lesson);
 }
}
function clearToday(){
 const today=$('dash-today');
 today.open=false;today.hidden=true;
 today.querySelector('summary').textContent='';
 today.querySelector('div').replaceChildren();
}
function resetDashboard(){
 dashboardOps.clear();
 clearToday();
 $('enter').after($('study-open'));
 $('study-open').textContent='Notes & question bank';
 for(const id of ['dash-classroom','dash-progress','dash-worksheet'])$(id).hidden=true;
 dashVersion++;clearTimeout(termTimer);clearTimeout(refreshTimer);
 hero.classList.remove('has-dashboard');
 $('dashboard').hidden=true;$('expired-renew').hidden=true;
 for(const id of ['dash-next','dash-history','dash-expiry','dash-track','dash-title'])$(id).replaceChildren();
 $('dash-renew').hidden=true;$('dash-term').classList.remove('due');
 $('account-link').href='./account.html';
}
const accountFor=track=>'./account.html'+(track==='teacher'?'?role=teacher':'');
async function showDashboard(n,track,schoolBoard){
 if(n!==rev)return;
 const ticket=++dashVersion;
 clearTimeout(refreshTimer);
 const isTeacher=track==='teacher',account=accountFor(track);
 dashboardOps.open('dashboard');hero.classList.add('has-dashboard');$('dashboard').hidden=false;
 $('dash-track').textContent=isTeacher?'Classes 6–12 · Assigned boards':'Class '+track+(schoolBoard?' · '+schoolBoard:'');
 const help=$('dash-support');
 help.href='https://wa.me/919635614109?text='+encodeURIComponent('Hello CompChemie, I need help with '+(isTeacher?'teaching or assigned lessons':'classes or study materials')+'.');
 $('dash-title').textContent=isTeacher?'Teacher Studio':'Student Studio';
 if($('study-open').parentNode!==$('dash-shortcuts'))$('dash-shortcuts').prepend($('study-open'));
 $('study-open').textContent=isTeacher?'Browse class notes':'Study Class '+track+' notes';
 $('dash-worksheet').hidden=!isTeacher;
 $('dash-progress').hidden=isTeacher||$('enter').hidden;
 $('dash-classroom').hidden=$('enter').hidden;
 $('dash-actions').textContent=isTeacher?'Teaching tools':'Study tools';
 $('dash-records').textContent=isTeacher?'View attendance →':'Review past classes →';
 $('account-link').href=account;
 $('dash-schedule').href=account+'#my-lessons';
 $('dash-records').href=account+'#class-history';
 $('dash-renew').href=account+'#renew';
 const next=$('dash-next'),history=$('dash-history'),expiry=$('dash-expiry');
 if(!next.childElementCount)next.textContent=history.textContent=expiry.textContent='Loading…';
 const read=async name=>{try{const r=await c.rpc(name);return r.error?null:r.data}catch{return null}};
 const [privateRows,rows,term,weekly]=await Promise.all(['cc_lesson_schedule','cc_class_history','cc_my_term','cc_weekly_schedule'].map(read));
 const sessions=[...(Array.isArray(privateRows)?privateRows:[]),...(Array.isArray(weekly)?weekly.map(x=>({...x,topic:x.topic+' · Weekly'+(x.board?' · '+CCAdmission.boardName(x.board):'')})):[])];
 if(n!==rev||ticket!==dashVersion)return;
 if(!term?.track){
  const status=await read('cc_membership_status');
  if(n!==rev||ticket!==dashVersion)return;
  if(status!=='active'){resetDashboard();return}
 }
 if(term?.track&&term.track!==track){load();return}
 const show=(node,title,info)=>node.replaceChildren(part('strong',title),part('p',info));
 const now=Date.now();
 const upcoming=Array.isArray(sessions)?sessions.filter(x=>x.eligible!==false&&Date.parse(x.starts)+x.minutes*60000>now)
  .sort((a,b)=>Date.parse(a.starts)-Date.parse(b.starts)):[];
 const later=upcoming.slice(1).filter(x=>indiaDay.format(Date.parse(x.starts))===indiaDay.format(now));
 if(!later.length)clearToday();
 else{
  const today=$('dash-today');
  today.hidden=false;
  today.querySelector('summary').textContent=later.length+' more today';
  today.querySelector('div').replaceChildren(...later.map(item=>{
   const node=part('div','');sessionInfo(node,item,isTeacher,now);return node;
  }));
 }
 if(!Array.isArray(privateRows)&&!Array.isArray(weekly))next.textContent='Schedule unavailable. Try refreshing.';
 else if(!upcoming.length)show(next,'No upcoming classes','Assigned sessions will appear here.');
 else sessionInfo(next,upcoming[0],isTeacher,now);
 if(!Array.isArray(privateRows)||!Array.isArray(weekly))next.append(part('p','Some sessions could not load. Refresh to retry.'));
 if(!Array.isArray(rows))history.textContent='History unavailable. Try refreshing.';
 else{
  const count=outcome=>rows.filter(x=>x.outcome===outcome).length;
  const missing=rows.filter(x=>x.can_rate&&!x.rating).length;
  show(history,count('completed')+' completed',isTeacher?(count('completed')+count('incomplete'))+' present · '+count('absent')+' absent · '+count('pending')+' pending':
   (missing?missing+' awaiting your feedback':'No feedback pending')+' · '+count('pending')+' awaiting attendance');
 }
 clearTimeout(termTimer);$('dash-term').classList.remove('due');$('dash-renew').hidden=true;
 if(term?.track!==track)expiry.textContent='Expiry unavailable. Refresh to retry.';
 else if(!term.expires_at)show(expiry,'Active','No expiry date set.');
 else{
  const seconds=term.seconds_left;
  if(seconds<=0){load();return}
  const days=Math.ceil(seconds/86400),due=days<=7;
  $('dash-term').classList.toggle('due',due);$('dash-renew').hidden=false;
  show(expiry,due?(seconds<=86400?'Expires within 24 hours':days+' days left'):'Active','Until '+stamp(term.expires_at)+(due?'. Renew before expiry to keep access.':''));
  if(seconds<=86400)termTimer=setTimeout(load,seconds*1000+250);
 }
 refreshTimer=setTimeout(()=>{if(!document.hidden&&n===rev)showDashboard(n,track,schoolBoard)},60000);
}
$('dash-refresh').onclick=()=>load();
window.addEventListener('pagehide',resetDashboard);
window.addEventListener('offline',resetDashboard);
const clear=()=>{if($('choose-neet').hash==='#my-lessons'||$('choose-jee').hash==='#my-lessons')examLinks();resetDashboard();resetNotices();closeStudy();$('share-membership').hidden=true;$('study-booster').hidden=true;$('enter').hidden=true;$('member-links').hidden=true;$('manage').hidden=true;$('guest-actions').hidden=true;$('join').hidden=true;$('teacher-join').hidden=true};async function load(){const n=++rev;clear();refreshNotices();status.textContent='Checking membership…';try{const {data:s,error:e}=await c.auth.getSession();if(n!==rev)return;if(e||!s.session){display(false,false);status.textContent=guestNote;return}display(true,false);const {data,error}=await c.rpc('cc_membership_status');if(n!==rev)return;if(error)throw error;const messages={unassigned:'Ask your administrator to assign your paid class.',admin:'Administrator access confirmed.',active:'Membership active.',pending:'Your account is awaiting administrator approval.',unverified:'Verify your email before requesting access.',revoked:'Your membership has been suspended.',expired:'Your membership has expired.'};status.textContent=messages[data]||'Access unavailable.';if(data==='expired'){
 const term=await c.rpc('cc_my_term');
 if(n!==rev)return;
 if(!term.error&&term.data?.track){
  status.textContent='Membership expired on '+stamp(term.data.expires_at)+'. Renew to resume access.';
  $('expired-renew').href=accountFor(term.data.track)+'#renew';$('expired-renew').hidden=false;
 }
}
if(['pending','expired','active','unassigned'].includes(data)){
 try{
  const e=(await c.rpc('cc_exam_info')).data;
  if(n!==rev)return;
  if(CCAdmission.exam(e?.cohort)&&Date.parse(e.expires_at)>Date.now()){
   const link=$('choose-'+e.cohort.split('-')[0]);
   entranceBoard.value=e.cohort.slice(-2);entranceGrade.value=e.grade;examLinks();
   link.href='./account.html#my-lessons';link.textContent='Open my '+e.cohort.split('-')[0].toUpperCase()+' classes →';link.removeAttribute('aria-label');
   if(data!=='active'){status.textContent=CCAdmission.boardName(e.cohort)+' · Class '+e.grade+' · Active';$('account-link').href=link.href}
  }
 }catch{if(n!==rev)return}
}
if(data==='admin'||data==='active'){allGrades=data==='admin';
if(allGrades){$('enter').hidden=false}
else{
 let schoolBoard='';const track=await c.rpc('cc_paid_track');
 if(n!==rev)return;
 if(!track.error&&track.data==='teacher'){
  teacher=true;allGrades=true;$('share-membership').hidden=false;
  status.textContent='Teacher membership active · All classes and boards';
  $('enter').hidden=false;
  $('study-booster').href='./booster.html';
  $('study-booster').hidden=false;
 }else{
 if(track.error||!/^([6-9]|1[012])$/.test(track.data))throw Error();
 const grade=track.data;
 $('share-membership').hidden=false;
 let code='';
 try{
  const plans=await c.rpc('cc_subject_plans',{p_users:[s.session.user.id]});
  if(n!==rev)return;
  code=plans.data?.find(p=>p.user_id===s.session.user.id&&p.grade===grade)?.board;
  schoolBoard=CCAdmission.boardName(code);
 }catch{if(n!==rev)return}
 status.textContent='Revision membership active · Class '+grade+(schoolBoard?' · '+schoolBoard:'');
 if(['10','12'].includes(grade)){
  $('study-booster').href=schoolBoard?'./booster.html?track='+code+grade+'&paper=1':'./booster.html';
  $('study-booster').hidden=false;
 }
 const full=await c.rpc('cc_open_courses');
 if(n!==rev)return;
 $('enter').hidden=!!full.error||!Array.isArray(full.data)||!full.data.includes(grade);
 }
 showDashboard(n,track.data,schoolBoard);
}
display(true,true);$('member-links').hidden=false;$('manage').hidden=data!=='admin'}}catch(e){if(n!==rev)return;display(false,false);$('member-retry').hidden=false;status.textContent=e.code==='PGRST202'?'Membership database setup required.':'Cannot verify access. Retry online.'}}$('member-retry').onclick=load;c.auth.onAuthStateChange(()=>{rev++;clear();setTimeout(load,0)});load()})();
