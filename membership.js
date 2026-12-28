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
function display(signedIn,approved){
  $('guest-actions').hidden=signedIn;
  $('member-links').hidden=!approved;
  $('member-retry').hidden=!signedIn||approved;
  $('join').hidden=signedIn;
  $('account-link').textContent=signedIn?'My account':'Sign in ↗';
}
if(!window.supabase){status.textContent='Account service unavailable. Retry online.';return}const c=window.supabase.createClient('https://xocwzadyaiqqoavdfwtr.supabase.co','sb_publishable_PHdWh-OsGkPZtietctKbBA_SGaXJmbi');const pages=new Set(['index.html','worksheet.html','pyq.html','organic.html','ncert.html','physical.html','exam.html','lab.html','offline.html','ai.html','classroom.html','pwa.html','shared-worksheets.html','share.html']);let rev=0;const next=new URLSearchParams(location.search).get('next');if(pages.has(next)){$('enter').href='./'+next;if(next==='share.html'){try{const h=sessionStorage.getItem('cc-member-share-hash');if(/^#[0-9a-f-]{36}$/i.test(h||''))$('enter').hash=h}catch{}}}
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
const clear=()=>{resetNotices();closeStudy();$('share-membership').hidden=true;$('study-booster').hidden=true;$('enter').hidden=true;$('member-links').hidden=true;$('manage').hidden=true;$('guest-actions').hidden=true;$('join').hidden=true};async function load(){const n=++rev;clear();refreshNotices();status.textContent='Checking membership…';try{const {data:s,error:e}=await c.auth.getSession();if(n!==rev)return;if(e||!s.session){display(false,false);status.textContent=guestNote;return}display(true,false);const {data,error}=await c.rpc('cc_membership_status');if(n!==rev)return;if(error)throw error;const messages={unassigned:'Ask your administrator to assign your paid class.',admin:'Administrator access confirmed.',active:'Membership active.',pending:'Your account is awaiting administrator approval.',unverified:'Verify your email before requesting access.',revoked:'Your membership has been suspended.',expired:'Your membership has expired.'};status.textContent=messages[data]||'Access unavailable.';if(data==='admin'||data==='active'){allGrades=data==='admin';
if(allGrades){$('enter').hidden=false}
else{
 const track=await c.rpc('cc_paid_track');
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
 status.textContent='Revision membership active · Class '+grade+' · All boards';
 if(['10','12'].includes(grade)){
  $('study-booster').href='./booster.html?track=cb'+grade+'&paper=1';
  $('study-booster').hidden=false;
 }
 const full=await c.rpc('cc_open_courses');
 if(n!==rev)return;
 $('enter').hidden=!!full.error||!Array.isArray(full.data)||!full.data.includes(grade);
 }
}
display(true,true);$('member-links').hidden=false;$('manage').hidden=data!=='admin'}}catch(e){if(n!==rev)return;display(false,false);$('member-retry').hidden=false;status.textContent=e.code==='PGRST202'?'Membership database setup required.':'Cannot verify access. Retry online.'}}$('member-retry').onclick=load;c.auth.onAuthStateChange(()=>{rev++;clear();setTimeout(load,0)});load()})();
