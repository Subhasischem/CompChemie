'use strict';
(()=>{const $=id=>document.getElementById(id),status=$('status'),rows=$('rows');if(!window.supabase){status.textContent='Account service unavailable.';return}const c=window.supabase.createClient('https://xocwzadyaiqqoavdfwtr.supabase.co','sb_publishable_PHdWh-OsGkPZtietctKbBA_SGaXJmbi');let rev=0,offset=0,busy=false;const el=(tag,t,cls)=>{const x=document.createElement(tag);x.textContent=t;if(cls)x.className=cls;return x};
let version=0;
const roster=$('recipients'),notice=$('notice');
function invalidate(){
 version++;roster.replaceChildren();notice.textContent='';
}
let catalog=[],weeklyTicket=0;
const weeklySubject=$('weekly-subject'),weeklyList=$('weekly-list');
function populate(select,grade){
 select.replaceChildren(new Option('Choose subject',''));
 for(const row of catalog)if(row.grade===grade)select.add(new Option(row.subject,row.subject));
 select.disabled=select.options.length<2;
}
$('grade').onchange=()=>{invalidate();populate(weeklySubject,$('grade').value)};
$('meeting').oninput=invalidate;
$('invites').ontoggle=()=>{invalidate();if($('invites').open)listWeekly()};
$('weekly-reload').onclick=()=>{invalidate();listWeekly()};
async function eligible(slot){
 const {data,error}=await c.rpc('cc_weekly_recipients',{p_slot:slot});
 if(error||!Array.isArray(data))throw Error();
 return data;
}
async function recipients(item){
 invalidate();
 const ticket=version,label=timeLabel(item.starts);
 const message='CompChemie | Class '+item.grade+' • Weekly '+item.topic+' class\n'+label+'\nJoin on Google Meet\n'+item.meet+'\nPlease keep the link private. You can stop invitations in Account → Weekly class.';
 notice.textContent='Checking memberships…';
 try{
  const people=await eligible(item.id);
  if(ticket!==version)return;
  notice.textContent=item.topic+' · '+people.length+' eligible contacts · '+label;
  for(const person of people){
   const row=el('div','','member-row'),button=el('button','Open WhatsApp draft');
   row.append(el('strong',person.email),el('p','+'+person.digits),button);roster.append(row);
   button.onclick=async()=>{
    button.disabled=true;
    try{
     const fresh=await eligible(item.id);
     if(ticket!==version)return;
     if(Date.parse(item.starts)<=Date.now()||!fresh.some(x=>x.user_id===person.user_id&&x.digits===person.digits)){
      invalidate();notice.textContent='Time or eligibility changed. Check the recipients again.';return;
     }
     location.assign('https://wa.me/'+person.digits+'?text='+encodeURIComponent(message));
    }catch{if(ticket===version){invalidate();notice.textContent='Unable to verify recipients. Retry online.'}}
    finally{button.disabled=false}
   };
  }
 }catch{if(ticket===version)notice.textContent='Unable to load recipients. Check administrator access.'}
}
async function listWeekly(){
 const ticket=++weeklyTicket;
 weeklyList.textContent='Checking schedule…';
 try{
  const {data,error}=await c.rpc('cc_weekly_schedule');
  if(ticket!==weeklyTicket)return;
  if(error||!Array.isArray(data))throw Error();
  weeklyList.textContent=data.length?'':'No upcoming weekly classes.';
  for(const item of data){
   const row=el('div','','member-row'),title='Class '+item.grade+' · '+item.topic+' · '+timeLabel(item.starts);
   const invite=el('button','Show recipients'),cancel=el('button','Cancel weekly class','danger');
   row.append(el('strong',title),el('p',item.meet));
   if(Date.parse(item.starts)>Date.now())row.append(invite,cancel);
   weeklyList.append(row);
   invite.onclick=()=>recipients(item);
   cancel.onclick=async()=>{
    if(ticket!==weeklyTicket||!confirm('Cancel '+title+' for everyone?'))return;
    invalidate();cancel.disabled=true;
    try{
     const r=await c.rpc('cc_cancel_weekly',{p_slot:item.id});
     if(ticket!==weeklyTicket)return;
     if(r.error)throw Error();
     invalidate();notice.textContent='Weekly class cancelled.';listWeekly();
    }catch{if(ticket===weeklyTicket){cancel.disabled=false;notice.textContent='Unable to cancel. Refresh the schedule.'}}
   };
  }
 }catch{if(ticket===weeklyTicket)weeklyList.textContent='Unable to load weekly classes.'}
}
$('meeting').onsubmit=async e=>{
 e.preventDefault();invalidate();
 const grade=$('grade').value,subject=weeklySubject.value,link=$('meet').value.trim(),time=new Date($('when').value+'+05:30');
 if(!subject||!/^https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/.test(link)||!(time>Date.now())){
  notice.textContent='Choose a subject, standard Google Meet link and a future time in India.';return;
 }
 if(!confirm('Schedule Class '+grade+' · '+subject+' on '+timeLabel(time)+' for covered students?'))return;
 const button=$('meeting').querySelector('button'),ticket=rev;
 button.disabled=true;
 try{
  const r=await c.rpc('cc_book_weekly',{p_class:grade,p_subject:subject,p_starts:time.toISOString(),p_meet:link,p_minutes:Number($('weekly-minutes').value)});
  if(ticket!==rev)return;
  if(r.error){notice.textContent=r.error.code==='23P01'?'This class already has a lesson at that time. Choose another time.':r.error.code==='23505'?'Already scheduled this week. Cancel the existing future session to move it.':'Unable to schedule. Refresh and check the list.';return}
  invalidate();notice.textContent='Class scheduled. Select Show recipients to prepare invitations.';listWeekly();
 }catch{if(ticket===rev)notice.textContent='Refresh the schedule before retrying.'}
 finally{button.disabled=false}
};
const booking=$('booking'),gradeInput=$('lesson-grade'),teacher=$('lesson-teacher'),student=$('lesson-student');
const feedback=$('booking-status'),schedule=$('lesson-list');
const timeLabel=value=>new Date(value).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'})+' IST';
let choiceId=0,scheduleId=0,saving=false;
const subject=$('lesson-subject'),topicInput=$('lesson-topic'),suggestions=$('lesson-subject-options');
function resetSubjects(expertise=''){
 // Existing applications may contain free-form descriptions. Keep the suggestions editable.
 const names=[...new Set(expertise.split(/[,;、，]/).map(s=>s.trim()).filter(Boolean))];
 suggestions.replaceChildren(...names.map(name=>new Option(name,name)));
 subject.disabled=topicInput.disabled=!teacher.value;
 subject.value=names.length===1&&names[0].length<=subject.maxLength?names[0]:'';
 topicInput.value='';
}
teacher.onchange=()=>resetSubjects(teacher.selectedOptions[0]?.dataset.expertise);
function clearChoices(){
 choiceId++;
 for(const select of [teacher,student]){
  select.replaceChildren(new Option(select===teacher?'Choose teacher':'Choose student',''));select.disabled=true;
 }
 resetSubjects();
 $('book').disabled=true;
}
gradeInput.onchange=async()=>{
 clearChoices();feedback.textContent='';
 if(!gradeInput.value)return;
 const ticket=choiceId;
 feedback.textContent='Checking active memberships…';
 try{
  const {data,error}=await c.rpc('cc_lesson_choices',{p_grade:Number(gradeInput.value)});
  if(ticket!==choiceId)return;
  if(error||!Array.isArray(data))throw Error();
  for(const person of data){
   const select=person.kind==='teacher'?teacher:student;
   const option=new Option([person.mail,person.description].filter(Boolean).join(' · '),person.person);
   if(select===teacher)option.dataset.expertise=person.description||'';
   select.add(option);
   select.disabled=false;
  }
  $('book').disabled=teacher.disabled||student.disabled||saving;
  feedback.textContent=[teacher.disabled?'No eligible teachers for this class.':'',student.disabled?'No active students in this class.':''].join(' ').trim();
 }catch{if(ticket===choiceId)feedback.textContent='Could not load accounts. Choose the class again.'}
};
async function listLessons(){
 const ticket=++scheduleId;
 schedule.textContent='Checking schedule…';
 try{
  const {data,error}=await c.rpc('cc_lesson_schedule');
  if(ticket!==scheduleId)return;
  if(error||!Array.isArray(data))throw Error();
  schedule.textContent=data.length?'':'No scheduled sessions.';
  for(const item of data){
   const row=el('div','','member-row'),cancel=el('button','Cancel session','danger');
   const title='Class '+item.grade+' · '+item.topic+' · '+timeLabel(item.starts)+' · '+item.minutes+' min';
   row.append(el('strong',title),el('p','Teacher · '+item.teacher_label),el('p','Student · '+item.student_label));
   if(!item.eligible)row.append(el('p','Unavailable to participants. Check eligibility or cancel this session.'));
   if(item.meet)row.append(el('p',item.meet));
   row.append(cancel);schedule.append(row);
   cancel.onclick=async()=>{
    if(ticket!==scheduleId||!confirm('Cancel '+title+' for '+item.student_label+'?'))return;
    cancel.disabled=true;
    try{
     const r=await c.rpc('cc_cancel_lesson',{p_id:item.id});
     if(ticket!==scheduleId)return;
     if(r.error)throw Error();
     feedback.textContent='Session cancelled.';await listLessons();
    }catch{if(ticket===scheduleId){cancel.disabled=false;feedback.textContent='Unable to cancel. Refresh the schedule.'}}
   };
  }
 }catch{if(ticket===scheduleId)schedule.textContent='Could not load sessions. Refresh to try again.'}
}
$('reload-lessons').onclick=listLessons;
$('lessons').ontoggle=()=>{if($('lessons').open)listLessons()};
booking.onsubmit=async e=>{
 e.preventDefault();
 if(saving||$('book').disabled)return;
 const start=new Date($('lesson-time').value+'+05:30'),meet=$('lesson-meet').value.trim();
 const title=[subject.value.trim(),topicInput.value.trim()].filter(Boolean).join(' · ');
 if(!subject.value.trim()||[...title].length>100){
  feedback.textContent='Enter a subject and keep the full lesson title within 100 characters.';return;
 }
 if(!(start>Date.now())||(meet&&!/^https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/.test(meet))){
  feedback.textContent='Enter a future time in India and a valid Google Meet URL or leave the link blank.';return;
 }
 const args={p_grade:Number(gradeInput.value),p_teacher:teacher.value,p_student:student.value,p_topic:title,p_starts:start.toISOString(),p_minutes:Number($('lesson-minutes').value),p_meet:meet};
 if(!confirm('Assign '+teacher.selectedOptions[0].text+' to '+student.selectedOptions[0].text+' for '+title+' in Class '+args.p_grade+' on '+timeLabel(start)+'?'))return;
 const ticket=rev;saving=true;$('book').disabled=true;feedback.textContent='Saving session…';
 try{
  const {error}=await c.rpc('cc_assign_lesson',args);
  if(ticket!==rev)return;
  if(error){feedback.textContent=/^(Teacher or student|Both memberships|Choose a future)/.test(error.message)?error.message:'Unable to assign. Refresh the schedule before retrying.';return}
  booking.reset();clearChoices();feedback.textContent='Session assigned. Both participants can see it in My account.';await listLessons();
 }catch{if(ticket===rev)feedback.textContent='Check the schedule before retrying.'}
 finally{saving=false;$('book').disabled=teacher.disabled||student.disabled}
};
const records=$('records'),recordList=$('record-list'),recordStatus=$('record-status');
const outcomes={pending:'Awaiting attendance',completed:'Present · class completed',incomplete:'Present · class incomplete',absent:'Teacher absent'};
let past=[],historyVersion=0;
function clearRecords(){
 historyVersion++;past=[];recordList.replaceChildren();recordStatus.textContent='';$('record-counts').textContent='';
}
function renderRecords(){
 const query=$('record-search').value.trim().toLowerCase(),filter=$('record-filter').value;
 const shown=past.filter(x=>['Class '+x.grade,x.teacher_email,x.student_email,x.topic].join(' ').toLowerCase().includes(query)&&
 (!filter||(filter==='rated'?x.rating:x.outcome===filter)));
 const count=state=>shown.filter(x=>x.outcome===state).length;
 const rated=shown.filter(x=>x.rating);
 $('record-counts').textContent=shown.length+' sessions · '+count('pending')+' pending · '+(count('completed')+count('incomplete'))+' present · '+count('absent')+' absent · '+count('completed')+' completed · '+(rated.length?(rated.reduce((sum,x)=>sum+x.rating,0)/rated.length).toFixed(1)+'/5 from '+rated.length+' ratings':'No ratings');
 recordList.replaceChildren();
 const version=historyVersion;
 for(const x of shown){
  const row=el('article','','member-row'),choice=el('select',''),save=el('button','Save attendance');
  const title='Class '+x.grade+' · '+x.topic+' · '+timeLabel(x.starts);
  row.append(el('strong',title),el('p','Teacher · '+x.teacher_email),el('p','Student · '+x.student_email),
   el('p',outcomes[x.outcome]+(x.recorded_at?' · Recorded '+timeLabel(x.recorded_at):'')));
  if(x.rating)row.append(el('p','Private student feedback · '+x.rating+'/5'+(x.comment_text?' · '+x.comment_text:'')));
  choice.setAttribute('aria-label','Attendance for '+title);
  for(const [value,label] of Object.entries(outcomes))choice.add(new Option(label,value));
  choice.options[0].disabled=true;choice.value=x.outcome;
  save.disabled=true;choice.onchange=()=>{save.disabled=choice.value===x.outcome};
  save.onclick=async()=>{
   if(version!==historyVersion||!confirm(title+' — '+x.teacher_email+' — '+outcomes[choice.value]+'?'+(x.rating?' Existing feedback stays private and is hidden until marked completed again.':'')))return;
   save.disabled=choice.disabled=true;
   try{
    const {error}=await c.rpc('cc_record_class',{p_id:x.id,p_outcome:choice.value,p_previous:x.recorded_at});
    if(version!==historyVersion)return;
    if(error)throw Error();
    await loadRecords('Attendance saved.');
   }catch{if(version===historyVersion){recordStatus.textContent='Unable to save. Refresh records and try again.';save.disabled=choice.disabled=false}}
  };
  row.append(choice,save);recordList.append(row);
 }
}
async function loadRecords(message=''){
 clearRecords();const version=historyVersion;recordStatus.textContent='Loading records…';
 try{
  const {data,error}=await c.rpc('cc_class_history');
  if(version!==historyVersion)return;
  if(error||!Array.isArray(data))throw Error();
  past=data;recordStatus.textContent=message;renderRecords();
 }catch{if(version===historyVersion)recordStatus.textContent='Cannot load records. Refresh to retry.'}
}
$('record-search').oninput=renderRecords;$('record-filter').onchange=renderRecords;
$('record-refresh').onclick=()=>loadRecords();
records.ontoggle=()=>{if(records.open)loadRecords();else clearRecords()};
const noticePanel=$('notice-admin'),published=$('published'),noticeForm=$('post-notice'),noticeResult=$('notice-result');
let noticeRev=0;
function clearPublished(){noticeRev++;published.replaceChildren();noticeResult.textContent=''}
const audienceLabel=v=>v==='public'?'Public · everyone':v==='teacher'?'Active teachers':'Active students · Class '+v;
async function loadPublished(message=''){
 clearPublished();const ticket=noticeRev;
 noticeResult.textContent=message+' Checking published notices…';
 try{
  const {data,error}=await c.rpc('cc_visible_notices');
  if(ticket!==noticeRev)return;
  if(error||!Array.isArray(data))throw Error();
  noticeResult.textContent=message+' '+data.length+' published.';
  for(const x of data){
   const row=el('article','','member-row'),withdraw=el('button','Withdraw notice','danger');
   row.append(el('strong',x.title),el('small',audienceLabel(x.audience)+' · '+timeLabel(x.posted_at)+(x.expires_at?' · Until '+timeLabel(x.expires_at):'')),el('p',x.body,'notice-text'),withdraw);
   published.append(row);
   withdraw.onclick=async()=>{
    if(ticket!==noticeRev||!confirm('Withdraw “'+x.title+'” from '+audienceLabel(x.audience)+'?'))return;
    withdraw.disabled=true;
    try{
     const r=await c.rpc('cc_withdraw_notice',{p_id:x.id});
     if(ticket!==noticeRev)return;
     if(r.error)throw Error();
     await loadPublished('Notice withdrawn.');
    }catch{if(ticket===noticeRev){withdraw.disabled=false;noticeResult.textContent='Could not withdraw. Refresh the list.'}}
   };
  }
 }catch{if(ticket===noticeRev)noticeResult.textContent=message+' Could not load notices. Refresh to retry.'}
}
noticePanel.ontoggle=()=>{if(noticePanel.open)loadPublished();else clearPublished()};
$('reload-notices').onclick=()=>loadPublished();
noticeForm.onsubmit=async e=>{
 e.preventDefault();
 const submit=$('publish-notice'),ticket=rev;
 if(submit.disabled)return;
 const audience=$('audience').value,title=$('notice-title').value.trim(),body=$('notice-body').value.trim();
 const value=$('notice-expiry').value,expiry=value?new Date(value+'+05:30'):null;
 if(!audience||!title||!body||expiry&&!(expiry>Date.now())){noticeResult.textContent='Choose an audience, enter a title and message, and use a future expiry or leave it blank.';return}
 if(!confirm('Publish to '+audienceLabel(audience)+'?\n\n'+title+'\n'+body+(expiry?'\nUntil '+timeLabel(expiry):'\nNo expiry')))return;
 submit.disabled=true;
 try{
  const r=await c.rpc('cc_post_notice',{p_audience:audience,p_title:title,p_body:body,p_expiry:expiry?expiry.toISOString():null});
  if(ticket!==rev)return;
  if(r.error)throw Error();
  noticeForm.reset();await loadPublished('Notice published.');
 }catch{if(ticket===rev)noticeResult.textContent='Could not confirm publication. Refresh before retrying.'}
 finally{submit.disabled=false}
};
function clear(){weeklyTicket++;catalog=[];weeklyList.replaceChildren();$('meeting').reset();populate(weeklySubject,'');clearPublished();noticeForm.reset();clearRecords();$('record-search').value='';$('record-filter').value='';invalidate();clearChoices();booking.reset();scheduleId++;schedule.replaceChildren();feedback.textContent='';rows.replaceChildren();$('members').hidden=true}async function load(){const n=++rev;clear();status.textContent='Checking administrator access…';try{const {data:s,error:e}=await c.auth.getSession();if(n!==rev)return;if(e||!s.session){status.textContent='Sign in first.';return}const list=await c.rpc('cc_study_classes');
if(list.error||!Array.isArray(list.data))throw list.error||new Error();
const {data,error}=await c.rpc('cc_paid_list',{p_offset:offset});if(n!==rev)return;if(error)throw error;
const result=await c.rpc('cc_teacher_applicants',{p_ids:data.map(u=>u.user_id)});
if(n!==rev)return;
const roles=await c.rpc('cc_teacher_accounts_for_admin',{p_ids:data.map(u=>u.user_id)});
if(n!==rev)return;
if(roles.error){status.textContent='Cannot verify account types. Refresh to try again.';return}
const [available,plans]=await Promise.all([c.rpc('cc_subject_catalog'),c.rpc('cc_subject_plans',{p_users:data.map(u=>u.user_id)})]);
if(n!==rev)return;
if(!available.error&&Array.isArray(available.data))catalog=available.data;
const plansReady=!plans.error&&Array.isArray(plans.data)&&catalog.length>0;
const teachers=new Set(roles.data||[]);
const applicants=new Set(Array.isArray(result.data)?result.data:[]);
for(const u of data){const d=el('div','','member-row');d.append(el('strong',u.email||'No email'),el('p',u.is_admin?'Administrator':!u.verified?'Email unverified':u.approved?(u.expires_at&&Date.parse(u.expires_at)<=Date.now()?'Expired':'Approved · '+(u.expires_at?new Date(u.expires_at).toLocaleString():'No expiry')):'Not approved'));if(!u.is_admin){const actions=el('div','','member-actions');
const grade=el('select','');
grade.setAttribute('aria-label','Paid class');
if(teachers.has(u.user_id)){
 d.append(el('p',applicants.has(u.user_id)?'Teacher · application received':'Teacher · awaiting application and CV'));
 grade.add(new Option('Teacher · All classes','teacher'));
}else{
grade.add(new Option('Select class',''));
for(let i=6;i<=12;i++)grade.add(new Option('Class '+i,String(i)));
}
grade.value=teachers.has(u.user_id)?'teacher':u.paid_track||'';
const current=u.approved&&(!u.expires_at||Date.parse(u.expires_at)>Date.now());
const keep=el('button','Assign only · keep expiry'),pay=el('button','Confirm ₹99 · add one month'),annual=el('button','Confirm ₹999 · add one year'),revoke=el('button','Revoke','danger');
const subject=el('select',''),bundle=el('button','All 9 subjects · ₹999 for one month');
subject.setAttribute('aria-label','Paid weekly subject');
const coverage=plansReady&&plans.data.find(x=>x.user_id===u.user_id);
if(coverage)d.append(el('p',coverage.plan==='all'?'All subjects · monthly':coverage.subject+' · '+({legacy:'Existing plan',year:'Annual',month:'Monthly'}[coverage.plan])));
if(!plansReady&&!teachers.has(u.user_id))d.append(el('p','Subject plans unavailable. Student payment confirmation is paused.'));
let reviewed=false;
if(applicants.has(u.user_id)){
 const review=el('button','Review teacher application'),info=el('div','');
 d.append(review,info);
 review.onclick=async()=>{
  if(n!==rev||busy)return;
  review.disabled=true;info.textContent='Loading…';reviewed=false;check();
  try{
   const {data:a,error}=await c.rpc('cc_teacher_application',{p_user:u.user_id});
   if(n!==rev)return;
   if(error||!a)throw Error();
   info.replaceChildren();
   for(const [label,value] of [
    ['Expertise',a.expertise],['Boards',a.boards],['Online classes',a.grades.join(', ')],
    ['Teaching devices',a.devices.join(', ')],['Calling','+'+a.calling],['WhatsApp','+'+a.whatsapp]
   ])info.append(el('p',label+' · '+value));
   info.append(el('p','Online teaching readiness confirmed by applicant.'));
   const download=el('button','Download private CV (PDF)');
   info.append(download);
   download.onclick=async()=>{
    download.disabled=true;
    try{
     const cv=await c.rpc('cc_teacher_cv',{p_user:u.user_id,p_submitted:a.submitted_at});
     if(n!==rev)return;
     if(cv.error||!cv.data)throw Error();
     const link=document.createElement('a');
     const bytes=Uint8Array.from(atob(cv.data),ch=>ch.charCodeAt(0));
     const url=URL.createObjectURL(new Blob([bytes],{type:'application/octet-stream'}));
     link.href=url;link.download='teacher-cv.pdf';link.click();
     setTimeout(()=>URL.revokeObjectURL(url),60000);
    }catch{download.textContent='CV unavailable. Reload and review again.'}
    finally{download.disabled=false}
   };
   reviewed=!!a.reviewed_at;
   grade.value='teacher';check();
   if(reviewed)info.append(el('strong','Eligibility approved. Verify payment before granting access.'));
   else{
    const accept=el('button','Approve eligibility · enable payment');
    info.append(accept);
    accept.onclick=async()=>{
     if(n!==rev||busy||!confirm('Approve '+u.email+' to pay for the teacher plan? This does not grant access.'))return;
     busy=true;accept.disabled=true;
     try{
      const r=await c.rpc('cc_review_teacher',{p_user:u.user_id,p_submitted:a.submitted_at});
      if(r.error)throw r.error;
      if(n===rev)await load();
     }catch{if(n===rev)info.textContent='Could not approve. Refresh and review the latest application.'}
     finally{busy=false}
    };
   }
  }catch{if(n===rev)info.textContent='Cannot load application. Try again.'}
  finally{review.disabled=false}
 };
}
function check(){
 const teacher=grade.value==='teacher';
 const switching=current&&(u.paid_track==='teacher')!==teacher;
 const valid=plansReady&&list.data.includes(grade.value)&&u.verified&&!switching&&!teacher&&!!grade.value;
 const locked=current&&(!coverage||coverage.grade!==grade.value||!u.expires_at);
 pay.textContent='One subject · ₹99 for one month';
 annual.textContent=teacher?'Confirm teacher payment · ₹999 for one year':'One subject · ₹999 for one year';
 keep.disabled=!valid||!current;
 pay.disabled=!valid||locked||!subject.value||coverage?.plan==='all';
 annual.disabled=teacher?!reviewed||switching||!u.verified:pay.disabled;
 bundle.disabled=!valid||locked||subject.options.length!==10||!!subject.value||!!coverage&&coverage.plan!=='all';
}
grade.onchange=()=>{
 populate(subject,grade.value);
 if(coverage){subject.value=coverage.subject||'';subject.disabled=true}
 check();
};
subject.onchange=check;grade.onchange();
async function set(mode){
 if(busy||n!==rev)return;
 const track=grade.value;
 if(track==='teacher'&&mode!=='revoke'&&!reviewed)return;
 const plan=mode==='annual'?'year':mode==='pay'?'month':mode;
 const chosen=plan==='all'||plan==='keep'?null:subject.value;
 const action=mode==='revoke'?'Revoke access':track==='teacher'?'I verified eligibility and a new ₹999 teacher payment for one year':
  'Class '+track+' · '+(mode==='keep'?'Change class only and keep the current expiry and coverage':
  plan==='all'?'I verified ₹999 for ALL 9 subjects for ONE MONTH':
  'I verified '+(plan==='year'?'₹999 for ONE YEAR':'₹99 for ONE MONTH')+' for '+chosen+' only');
 if(!confirm(action+' for '+u.email+'?'))return;
 busy=true;
 try{
  const {error}=mode==='revoke'?await c.rpc('cc_revoke_paid',{p_user:u.user_id}):
    mode==='annual'&&track==='teacher'?await c.rpc('cc_confirm_teacher',{p_user:u.user_id,p_teacher_verified:true}):
    await c.rpc('cc_confirm_student_plan',{p_user:u.user_id,p_track:track,p_plan:plan,p_subject:chosen,p_expected_expiry:u.expires_at||null});
  if(error)throw error;
  await load();
 }catch{if(n===rev)status.textContent='Could not confirm the change. Refresh and check the expiry before retrying.'}
 finally{busy=false}
}
keep.onclick=()=>set('keep');pay.onclick=()=>set('pay');annual.onclick=()=>set('annual');revoke.onclick=()=>set('revoke');
bundle.onclick=()=>set('all');
if(teachers.has(u.user_id))actions.append(grade,annual,revoke);
else actions.append(grade,el('p','Choose a subject for single-subject access. Leave it blank for all nine.'),subject,pay,annual,bundle,keep,revoke);
d.append(actions)}rows.append(d)}$('prev').disabled=offset===0;$('next').disabled=data.length<100;$('members').hidden=false;if($('lessons').open)listLessons();if($('invites').open)listWeekly();if(records.open)loadRecords();if(noticePanel.open)loadPublished();status.textContent=(result.error?'Teacher applications unavailable. Refresh. ':'')+'Administrator verified · '+data.length+' accounts shown. Classes ready for payment · '+(list.data.join(', ')||'None. Check the study sets and offer settings.')}catch(e){if(n===rev)status.textContent=e.code==='42501'?'Administrator access required.':e.code==='PGRST202'?'Membership migration required.':'Unable to load memberships.'}}$('refresh').onclick=load;$('prev').onclick=()=>{offset=Math.max(0,offset-100);load()};$('next').onclick=()=>{offset+=100;load()};let owner=null;c.auth.onAuthStateChange((event,session)=>{const id=session?.user?.id;if(!id||id!==owner)$('meeting').reset();owner=id;rev++;clear();offset=0;setTimeout(load,0)});load()})();