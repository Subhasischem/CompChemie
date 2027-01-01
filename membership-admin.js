'use strict';
(()=>{const $=id=>document.getElementById(id),status=$('status'),rows=$('rows');if(!window.supabase){status.textContent='Account service unavailable.';return}const c=window.supabase.createClient('https://xocwzadyaiqqoavdfwtr.supabase.co','sb_publishable_PHdWh-OsGkPZtietctKbBA_SGaXJmbi');let rev=0,offset=0,busy=false;const el=(tag,t,cls)=>{const x=document.createElement(tag);x.textContent=t;if(cls)x.className=cls;return x};
let version=0;
const roster=$('recipients'),notice=$('notice');
function invalidate(){
 version++;roster.replaceChildren();notice.textContent='';
}
let catalog=[],weeklyTicket=0;
const weeklyList=$('weekly-list');
function populate(select,grade){
 select.replaceChildren(new Option('Choose subject',''));
 for(const row of catalog)if(row.grade===grade)select.add(new Option(row.subject,row.subject));
 select.disabled=select.options.length<2;
}
const batchBoard=$('batch-board'),batchDate=$('batch-date'),batchGrade=$('grade'),batchGrid=$('slot-grid'),saveWeekly=$('save-weekly');
CCAdmission.addExams(batchBoard);
const weekdaySlots=[['Mathematics','Biology','English','History'],['Physics','Geography','Bengali','Computer'],['Chemistry','Mathematics','Hindi','English'],['Biology','Physics','History','Bengali'],['Geography','Chemistry','Computer','Hindi']];
let upcoming=null,savingBatch=false;
// Date inputs represent calendar days in India. Use UTC for calendar arithmetic
// and apply the India offset only when converting a slot to an instant.
function batchMonday(day){
 const date=new Date(day+'T00:00:00Z');
 date.setUTCDate(date.getUTCDate()-(date.getUTCDay()+6)%7);
 return date;
}
const quickTeacher=$('batch-teacher');
let quickTicket=0;
function resetQuick(label){
 quickTicket++;saveWeekly.disabled=quickTeacher.disabled=true;
 quickTeacher.replaceChildren(new Option(label,''));
}
quickTeacher.onchange=()=>{saveWeekly.disabled=savingBatch||!quickTeacher.value};
async function loadQuick(grade,subject,first,start){
 resetQuick('Checking availability…');
 const ticket=quickTicket;
 try{
  const {data,error}=await c.rpc('cc_batch_week',{p_board:batchBoard.value,p_monday:first});
  if(ticket!==quickTicket)return;
  if(error)throw error;
  const slot=data.find(s=>s.board===batchBoard.value&&s.grade===grade&&s.subject===subject&&Date.parse(s.starts)===start.getTime()&&!s.id);
  if(!slot?.choices.length)return resetQuick('No available teacher');
  resetQuick('Choose teacher');
  for(const t of slot.choices)quickTeacher.add(new Option(t.label,t.id));
  quickTeacher.disabled=false;
 }catch{if(ticket===quickTicket)resetQuick('Refresh to retry')}
}
function drawBatches(){
 resetQuick('Select a class and time');
 const grade=batchGrade.value,day=batchDate.value;
 batchGrid.replaceChildren();$('batch-slots').hidden=true;
 $('batch-preview').textContent='';$('meet').value='';saveWeekly.disabled=true;
 if(!grade||!day||!batchDate.validity.valid||!upcoming)return;
 const monday=batchMonday(day),first=monday.toISOString().slice(0,10);
 const offered=new Set(catalog.filter(row=>row.grade===grade).map(row=>row.subject));
 $('batch-week').textContent=CCAdmission.boardName(batchBoard.value)+' · Class '+grade+' · Week of '+formatDay(first,{day:'numeric',month:'short',year:'numeric'})+' · IST';
 $('batch-slots').hidden=false;
 const days=CCAdmission.exam(batchBoard.value)?Array(5).fill(CCAdmission.examSubjects(batchBoard.value)):weekdaySlots;
 for(const row of days){
  const iso=monday.toISOString().slice(0,10);
  const date=formatDay(iso,{weekday:'long',day:'numeric',month:'short'});
  batchGrid.append(el('strong',date));
  row.forEach((name,index)=>{
   const start=new Date(iso+'T'+(17+index)+':00:00+05:30');
   const hours=(5+index)+'–'+(6+index)+' PM';
   const scheduled=upcoming.some(row=>String(row.grade)===grade&&row.topic===name&&
    Date.parse(row.starts)===start.getTime());
   const reason=scheduled?'Scheduled':start<=Date.now()?'Past':!offered.has(name)?'Unavailable':'';
   const label=el('label',''),radio=el('input',''),caption=el('span',name);
   radio.type='radio';radio.name='batch-subject';radio.value=name;radio.disabled=!!reason;
   radio.dataset.starts=start.toISOString();
   radio.setAttribute('aria-label',name+' · '+date+' · '+hours+' IST'+(reason?' · '+reason:''));
   caption.append(el('small',hours+(reason?' · '+reason:'')));
   label.append(radio,caption);batchGrid.append(label);
   radio.onchange=()=>{
    invalidate();$('meet').value='';
    $('batch-preview').textContent=CCAdmission.boardName(batchBoard.value)+' · Class '+grade+' · '+name+' · '+date+' · '+hours+' IST';
    loadQuick(grade,name,first,start);
   };
  });
  monday.setUTCDate(monday.getUTCDate()+1);
 }
}
batchBoard.onchange=()=>{CCAdmission.limitGrades(batchGrade,batchBoard.value);$('meet').value='';batchGrade.onchange()};
batchGrade.onchange=()=>{invalidate();resetQuick('Choose a class time');listWeekly()};
batchDate.onchange=()=>{invalidate();drawBatches()};
$('meeting').oninput=invalidate;
$('invites').ontoggle=()=>{
 invalidate();
 if($('invites').open){
  if(!batchDate.value){
   const start=batchMonday(today());
   // After Friday's last start time, default to the next teaching week.
   const friday=new Date(start);friday.setUTCDate(start.getUTCDate()+4);
   if(Date.now()>=Date.parse(friday.toISOString().slice(0,10)+'T19:00:00+05:30'))start.setUTCDate(start.getUTCDate()+7);
   batchDate.value=start.toISOString().slice(0,10);
  }
  listWeekly();
 }
};
$('weekly-reload').onclick=()=>{invalidate();listWeekly()};
async function eligible(slot){
 const {data,error}=await c.rpc('cc_weekly_recipients',{p_slot:slot});
 if(error||!Array.isArray(data))throw Error();
 return data;
}
async function recipients(item){
 invalidate();
 const ticket=version,label=timeLabel(item.starts);
 const message='CompChemie | '+CCAdmission.boardName(item.board)+' · Class '+item.grade+' • Weekly '+item.topic+' class\n'+label+'\nJoin on Google Meet\n'+item.meet+'\nPlease keep the link private. You can stop invitations in Account → Weekly class.';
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
 const ticket=++weeklyTicket,grade=batchGrade.value;
 upcoming=null;drawBatches();
 $('weekly-heading').textContent='Upcoming weekly classes · '+CCAdmission.boardName(batchBoard.value)+' · '+(grade?'Class '+grade:'All batches');
 weeklyList.textContent='Checking schedule…';
 try{
  const {data,error}=await c.rpc('cc_weekly_schedule');
  if(ticket!==weeklyTicket)return;
  if(error||!Array.isArray(data))throw Error();
  upcoming=data.filter(row=>row.board===batchBoard.value&&(!grade||String(row.grade)===grade));
  drawBatches();
  weeklyList.textContent=upcoming.length?'':'No upcoming weekly classes.';
  for(const item of upcoming){
   const row=el('div','','member-row'),title=CCAdmission.boardName(item.board)+' · Class '+item.grade+' · '+item.topic+' · '+timeLabel(item.starts);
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
     invalidate();notice.textContent='Weekly class cancelled.';listWeekly();loadAgenda();
    }catch{if(ticket===weeklyTicket){cancel.disabled=false;notice.textContent='Unable to cancel. Refresh the schedule.'}}
   };
  }
 }catch{if(ticket===weeklyTicket)weeklyList.textContent='Unable to load weekly classes.'}
}
$('meeting').onsubmit=async e=>{
 e.preventDefault();invalidate();
 if(savingBatch)return;
 const slot=batchGrid.querySelector('input:checked:enabled');
 const grade=batchGrade.value,subject=slot?.value,link=$('meet').value.trim(),time=new Date(slot?.dataset.starts);
 if(!quickTeacher.value||!subject||!/^https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/.test(link)||!(time>Date.now())){
  notice.textContent='Choose a future batch and enter a standard Google Meet link.';return;
 }
 if(!confirm('Schedule '+CCAdmission.boardName(batchBoard.value)+' · Class '+grade+' · '+subject+' on '+timeLabel(time)+' (60 minutes) with '+quickTeacher.selectedOptions[0].text+'?'))return;
 const ticket=rev;
 savingBatch=true;saveWeekly.disabled=true;
 try{
  const r=await c.rpc('cc_staff_week',{p_board:batchBoard.value,p_monday:batchMonday(batchDate.value).toISOString().slice(0,10),p_rows:[{grade,subject,starts:time.toISOString(),teacher:quickTeacher.value,meet:link}]});
  if(ticket!==rev)return;
  if(r.error){notice.textContent=r.error.code==='22023'?'Use a separate Meet link for each grade and subject.':r.error.code==='23P01'?'Teacher or time unavailable. Refresh the schedule.':r.error.code==='23505'?'Already scheduled at this time. Cancel the existing future session to move it.':'Unable to schedule. Refresh and check the list.';return}
  invalidate();notice.textContent=CCAdmission.boardName(batchBoard.value)+' · Class '+grade+' · '+subject+' scheduled. Select Show recipients to prepare invitations.';
  if(view==='calendar'){listWeekly();loadAgenda()}
 }catch{if(ticket===rev)notice.textContent='Refresh the schedule before retrying.'}
 finally{if(ticket===rev){savingBatch=false;saveWeekly.disabled=!quickTeacher.value||!batchGrid.querySelector('input:checked:enabled')}}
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
     feedback.textContent='Session cancelled.';await listLessons();loadAgenda();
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
  if(error){feedback.textContent=error.code==='23P01'?'Timetable conflict. Check student bookings and teacher availability.':/^(Teacher or student|Both memberships|Choose a future)/.test(error.message)?error.message:'Unable to assign. Refresh the schedule before retrying.';return}
  booking.reset();clearChoices();feedback.textContent='Session assigned. Both participants can see it in My account.';await listLessons();loadAgenda();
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
// Studio sections use the existing public links, including #invites and #lessons.
// Only loaded after the server has confirmed Admin Studio access.
function createAdmissions(){
 const ui=id=>$('admission-'+id),board=ui('board'),grade=ui('grade'),form=ui('form'),subject=ui('subject'),mode=ui('mode');
 const limit=ui('limit'),status=ui('status'),grid=ui('grid'),queue=ui('queue');
 let version=0,offset=0,slots=[],writing=false;
 for(let g=6;g<=12;g++)grade.add(new Option('Class '+g,g));
 function clear(){
  version++;offset=0;slots=[];writing=false;form.reset();form.hidden=true;grade.value='6';
  board.disabled=grade.disabled=ui('reload').disabled=form.inert=false;
  for(const id of ['grid','queue','summary','status','total'])ui(id).replaceChildren();
  ui('nav').hidden=true;subject.replaceChildren();
 }
 subject.onchange=()=>{
  const slot=slots.find(x=>x.subject===subject.value);
  mode.value=slot?.mode||'open';limit.value=slot?.capacity??30;
 };
 function render(){
  const count=slots.filter(x=>x.state==='available').length;
  ui('summary').textContent=count+' of 10 available · '+(count===10?'Bundle open':'Bundle closed');
  subject.replaceChildren();
  for(const r of slots){
   subject.add(new Option(r.subject,r.subject));
   const card=el('article','','card');
   card.append(CCAdmission.badge(r.state),el('strong',r.subject),el('div',r.reason),
    el('p',r.enrolled+' enrolled · '+r.held+' held · Limit '+(r.capacity??30)));
   if(r.starts)card.append(el('small',timeLabel(r.starts)));
   const edit=el('button','Edit '+r.subject,'secondary');
   edit.onclick=()=>{if(!writing){subject.value=r.subject;subject.onchange();subject.focus();form.scrollIntoView({block:'center'})}};
   card.append(edit);grid.append(card);
  }
  subject.add(new Option('All 10 subjects','*'));
  subject.onchange();form.hidden=false;
 }
 async function requests(){
  const ticket=version,page=offset;
  queue.replaceChildren();ui('total').textContent='Checking requests…';ui('nav').hidden=true;
  try{
   const {data,error}=await c.rpc('cc_admission_queue',{p_board:board.value,p_grade:grade.value,p_offset:page});
   if(ticket!==version||page!==offset)return;
   if(error||!Array.isArray(data?.people))throw Error();
   if(!data.people.length&&page){offset=0;return requests()}
   ui('total').textContent=data.total?data.total+' waiting · Oldest first. Contact students privately.':'No requests for this class.';
   ui('prev').disabled=!page;ui('next').disabled=page+20>=data.total;ui('nav').hidden=data.total<=20;
   for(const r of data.people){
    const row=el('article','','line'),who=el('div',''),close=el('button','Close request','secondary');
    who.append(el('strong',r.email),el('p',(r.subject||'All subjects')+' · '+(r.plan==='year'?'Annual':'Monthly')),el('small',timeLabel(r.requested_at)));
    row.append(who,close);queue.append(row);
    close.onclick=async()=>{
     if(!confirm('Remove this waiting list request? No message or membership will be issued.'))return;
     close.disabled=true;
     try{
      const {error}=await c.rpc('cc_close_request',{p_id:r.id});
      if(ticket!==version||page!==offset)return;
      if(error)throw error;
      requests();
     }catch{if(ticket===version){close.disabled=false;ui('total').textContent='Could not close request. Refresh and retry.'}}
    };
   }
  }catch{if(ticket===version)ui('total').textContent='Waiting list unavailable. Refresh to retry.'}
 }
 async function open(note=''){
  if(writing)return;
  const ticket=++version;
  form.hidden=true;offset=0;grid.replaceChildren();ui('summary').textContent='';
  status.textContent='Checking availability…';requests();
  try{
   const data=await CCAdmission.read(c,grade.value,board.value);
   if(ticket!==version)return;
   if(!data.rows.every(r=>['soon','closed','open'].includes(r.mode)))throw Error();
   slots=data.rows;render();status.textContent=note;
  }catch{if(ticket===version)status.textContent='Could not load settings. Refresh to retry.'}
 }
 form.onsubmit=async e=>{
  e.preventDefault();
  if(writing||form.hidden)return;
  const all=subject.value==='*';
  const changes=slots.filter(r=>all||r.subject===subject.value).map(r=>({
   subject:r.subject,mode:mode.value,capacity:limit.valueAsNumber,revision:r.revision
  }));
  if(!changes.length||all&&!confirm('Replace admission settings for all 10 subjects in '+CCAdmission.boardName(board.value)+' Class '+grade.value+'?'))return;
  const ticket=version;
  writing=board.disabled=grade.disabled=ui('reload').disabled=form.inert=true;status.textContent='Saving…';
  try{
   const {error}=await c.rpc('cc_set_admissions',{p_board:board.value,p_grade:grade.value,p_changes:changes});
   if(ticket!==version)return;
   if(error)throw error;
   writing=false;open('Settings saved. Availability reflects current bookings.');
  }catch{if(ticket===version)status.textContent='Could not save. Refresh and check limits before retrying.'}
  finally{if(ticket===version||!writing)writing=board.disabled=grade.disabled=ui('reload').disabled=form.inert=false}
 };
 board.onchange=grade.onchange=ui('reload').onclick=()=>open();
 ui('prev').onclick=()=>{offset=Math.max(0,offset-20);requests()};
 ui('next').onclick=()=>{offset+=20;requests()};
 return {open,clear};
}
const admissions=createAdmissions();
const managed=window.createManagedRoster({c,$,el,subjects:()=>[...new Set(catalog.map(x=>x.subject))]});
const titles={admissions:'Admissions',managed:'Managed roster',batches:'Teacher & batch planner',overview:'Overview',members:'People',calendar:'Calendar',payments:'Payments',records:'Attendance',analytics:'Analytics','notice-admin':'Notices',more:'More'};
const aliases={teachers:'members',students:'members',pending:'members',review:'members',expiring:'members',invites:'calendar',lessons:'calendar'};
const form=$('filters'),panels=['lessons','invites','records','notice-admin'];
const money=n=>'₹'+Number(n).toLocaleString('en-IN');
const indiaDate=value=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(value))
 .filter(x=>['year','month','day'].includes(x.type)).sort((a,b)=>['year','month','day'].indexOf(a.type)-['year','month','day'].indexOf(b.type)).map(x=>x.value).join('-');
const today=()=>indiaDate(Date.now());
const adminOps=CCOperations.centre(c,$('admin-ops'));
const planner=window.createBatchPlanner({c,$,el,today,batchMonday,timeLabel});
const formatDay=(day,style)=>new Date(day+'T12:00:00+05:30').toLocaleDateString('en-IN',{...style,timeZone:'Asia/Kolkata'});
const monthName=day=>formatDay(day,{month:'long',year:'numeric'});
let ready=false,view='',directory=null,peopleTicket=0,reportTicket=0,agendaTicket=0,attendanceTicket=0;
let payOffset=0,events=[],selectedDay=today(),request=null;
const metrics=['students-total','teachers-total','review-total','review-count','pending-total','expiring-total'];
const link=(label,to)=>{const a=el('a',label);a.href=to;return a};
function line(label,value){
 const row=el('div','','line');row.append(el('span',label),el('b',value));return row;
}
function resetPayment(){
 request=null;$('confirm-form').reset();$('payment-error').textContent='';$('confirm-info').textContent='';
 if($('verify').open)$('verify').close();
}
function clearStudio(){
 adminOps.clear();planner.clear();managed.clear();admissions.clear();
 ready=false;view='';peopleTicket++;reportTicket++;agendaTicket++;attendanceTicket++;
 directory=null;events=[];offset=payOffset=0;selectedDay=today();
 $('studio').hidden=true;document.body.classList.remove('ready');
 resetPayment();$('period').value='';
 for(const id of panels)$(id).open=false;
 for(const id of [...metrics,'next-events','income','mix','month','dates','agenda-title','agenda','receipts','gross','trend','attendance','by-teacher','verified-note','result-count'])$(id).replaceChildren();
 $('view-title').textContent='Admin Studio';$('today').textContent='';
}
function setFilters(route){
 form.reset();offset=0;
 $('kind').value=({students:'student',pending:'student',teachers:'teacher',review:'teacher'})[route]||'';
 if(['pending','review','expiring'].includes(route))$('state').value=route;
}
const routeName=()=>location.hash.slice(1);
function navigate(initial=false){
 if(!ready)return;
 const route=routeName();
 const name=Object.prototype.hasOwnProperty.call(aliases,route)?aliases[route]:route;
 const next=Object.prototype.hasOwnProperty.call(titles,name)?name:'overview';
 const previous=view;
 if(previous==='batches'&&next==='batches')return;
 if(previous==='batches')planner.clear();
 if(previous==='managed')managed.clear();
 if(previous==='admissions')admissions.clear();
 view=next;
 if(view==='calendar')adminOps.open('admin');else adminOps.clear();
 $('verified-note').hidden=true;
 $('verified-note').textContent='';
 resetPayment();reportTicket++;agendaTicket++;attendanceTicket++;
 for(const section of document.querySelectorAll('[data-view]'))section.hidden=section.dataset.view!==view;
 for(const a of document.querySelectorAll('nav a')){
  const current=a.hash==='#'+(view==='managed'?'members':view);
  a.classList.toggle('more-active',a.hash==='#more'&&['records','analytics','notice-admin','batches','admissions'].includes(view));
  if(current)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
 }
 $('view-title').textContent=titles[view];$('view-title').focus({preventScroll:true});
 for(const id of panels)$(id).open=route===id;
 window.scrollTo(0,0);
 if(panels.includes(route))$(route).scrollIntoView({block:'start'});
 if(previous==='calendar'&&view!=='calendar'){invalidate();weeklyTicket++;scheduleId++;weeklyList.replaceChildren();upcoming=null;drawBatches();schedule.replaceChildren()}
 if(previous==='members'&&view!=='members'){peopleTicket++;rows.replaceChildren();form.reset()}
 if(view==='admissions')admissions.open();
 else if(view==='managed')managed.open();
 else if(view==='batches')planner.open();
 else if(view==='members'){
  if(!initial){setFilters(route);getPeople()}
 }else if(view==='overview'||view==='calendar'){
  selectedDay=today();loadAgenda();
  if(view==='overview')loadReport();
 }else if(view==='payments'){
  $('period').value=$('period').max=today().slice(0,7);payOffset=0;loadReport();
 }else if(view==='analytics'){loadReport();loadAttendance()}
}
window.addEventListener('hashchange',()=>navigate());
$('studio').onclick=e=>{
 const item=e.target.closest('a');
 if(item&&item.getAttribute('href')?.startsWith('#')&&location.hash===item.hash){e.preventDefault();navigate()}
};
function accessLost(error){
 if(error?.code!=='42501')return false;
 rev++;clear();form.reset();status.textContent='Administrator access required.';
 return true;
}
function showCounts(){
 for(const key of ['students','teachers','review','pending','expiring'])$(key+'-total').textContent=directory[key];
 $('review-count').textContent=directory.review;
 $('mix').replaceChildren(...Object.entries(directory.mix).map(([k,v])=>line(k,v)));
}
async function getPeople(){
 const ticket=++peopleTicket,n=rev;
 rows.replaceChildren();$('result-count').textContent='Searching…';$('prev').disabled=$('next').disabled=true;
 try{
  const result=await fetchDirectory();
  if(n!==rev||ticket!==peopleTicket)return;
  directory=result;showCounts();renderPeople(n);
 }catch(e){
  if(n!==rev||ticket!==peopleTicket)return;
  if(!accessLost(e))$('result-count').textContent='Unable to load accounts. Retry search.';
 }
}
function search(){offset=0;$('verified-note').hidden=true;getPeople()}
form.onsubmit=e=>{e.preventDefault();search()};

form.querySelector('button[type=reset]').onclick=e=>{e.preventDefault();setFilters('members');search()};
for(const id of ['kind','state','filter-grade'])$(id).onchange=search;
$('prev').onclick=()=>{offset=Math.max(0,offset-20);getPeople();form.scrollIntoView()};
$('next').onclick=()=>{offset+=20;getPeople();form.scrollIntoView()};
async function fetchDirectory(includePeople=true){
 const {data,error}=await c.rpc('cc_studio_directory',{p_search:$('search').value.trim(),p_role:$('kind').value,
  p_state:$('state').value,p_grade:$('filter-grade').value,p_offset:offset,p_people:includePeople});
 if(error||!Array.isArray(data?.people))throw error||Error();
 return data;
}

// No account data is persisted in the browser. Keep only dates and session labels in the agenda.
function renderDays(){
 const first=selectedDay.slice(0,7)+'-01';
 $('month').textContent=monthName(first);
 const start=new Date(first+'T00:00:00Z'),end=new Date(start);end.setUTCMonth(end.getUTCMonth()+1);
 const grid=$('dates');grid.replaceChildren(...['Mo','Tu','We','Th','Fr','Sa','Su'].map(day=>el('small',day)));
 for(let i=0;i<(start.getUTCDay()+6)%7;i++)grid.append(el('span',''));
 for(let date=start;date<end;date.setUTCDate(date.getUTCDate()+1)){
  const day=date.toISOString().slice(0,10),count=events.filter(x=>x.day===day).length;
  const b=el('button',String(date.getUTCDate()),count?'has-event':'');
  b.setAttribute('aria-pressed',String(day===selectedDay));
  if(day===today())b.setAttribute('aria-current','date');
  b.setAttribute('aria-label',formatDay(day,{dateStyle:'long'})+' · '+count+' sessions');
  b.onclick=()=>{selectedDay=day;renderDays();grid.querySelector('[aria-pressed=true]').focus({preventScroll:true})};
  grid.append(b);
 }
 $('agenda-title').textContent=formatDay(selectedDay,{weekday:'short',day:'numeric',month:'short'});
 renderEvents($('agenda'),events.filter(x=>x.day===selectedDay));
}
function shiftMonth(by){
 const d=new Date(selectedDay.slice(0,7)+'-01T00:00:00Z');d.setUTCMonth(d.getUTCMonth()+by);
 selectedDay=d.toISOString().slice(0,10);renderDays();
}
$('earlier').onclick=()=>shiftMonth(-1);$('later').onclick=()=>shiftMonth(1);
$('today-button').onclick=()=>{selectedDay=today();renderDays()};
function renderEvents(target,list){
 target.replaceChildren();
 if(!list.length)target.append(el('p','No upcoming classes.'));
 for(const item of list){
  const row=el('article','','event');
  row.append(el('small',timeLabel(item.starts)+' · '+item.minutes+' min'),
   el('strong',item.kind+' · Class '+item.grade+' · '+item.topic));
  if(!item.eligible)row.append(el('p','Check participant eligibility.'));
  else if(/^https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/.test(item.meet)){
   const a=link('Open Google Meet ↗',item.meet);a.target='_blank';a.rel='noopener noreferrer';row.append(a);
  }
  target.append(row);
 }
}
async function loadAgenda(){
 const token=++agendaTicket;
 events=[];$('dates').replaceChildren();$('month').textContent='';$('agenda-title').textContent='';
 $('next-events').textContent=$('agenda').textContent='Loading classes…';
 try{
  const both=await Promise.all(['cc_weekly_schedule','cc_lesson_schedule'].map(fn=>c.rpc(fn)));
  if(token!==agendaTicket)return;
  if(both.some(x=>accessLost(x.error)))return;
  if(both.some(x=>x.error||!Array.isArray(x.data)))throw Error();
  events=both.flatMap(({data},i)=>data.map(({board,grade,topic,starts,minutes,meet,eligible})=>({
   kind:i?'Private':'Weekly · '+CCAdmission.boardName(board),day:indiaDate(starts),grade,topic,starts,minutes,meet,eligible:eligible!==false
  }))).sort((a,b)=>Date.parse(a.starts)-Date.parse(b.starts));
  renderEvents($('next-events'),events.slice(0,3));
  if(view==='calendar')renderDays();
 }catch{if(token===agendaTicket)$('next-events').textContent=$('agenda').textContent='Schedule unavailable. Refresh to retry.'}
}
function renderTrends(trends){
 const table=el('table',''),head=table.createTHead().insertRow();
 const labels=['Month','Registrations','Payments','Renewals','Gross'];
 for(const title of labels){const th=el('th',title);th.scope='col';head.append(th)}
 const body=table.createTBody(),max=Math.max(1,...trends.map(x=>x.gross));
 for(const x of trends){
  const row=body.insertRow();
  [monthName(x.month_start),x.registrations,x.payments,x.renewals,money(x.gross)].forEach((value,i)=>{
   const cell=row.insertCell();cell.textContent=value;if(i)cell.dataset.label=labels[i];
   if(i===4){const bar=el('meter','');bar.max=max;bar.value=x.gross;bar.setAttribute('aria-hidden','true');cell.append(bar)}
  });
 }
 $('trend').replaceChildren(table);
}
async function loadReport(){
 const token=++reportTicket,month=view==='payments'?$('period').value:today().slice(0,7);
 const target=$(view==='overview'?'income':view==='payments'?'gross':'trend');
 $('receipts').replaceChildren();$('pay-next').disabled=$('pay-prev').disabled=true;
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)||month>today().slice(0,7)){target.textContent='Choose the current month or an earlier month.';return}
 target.textContent='…';
 try{
  const {data,error}=await c.rpc('cc_studio_report',{p_month:month+'-01',p_offset:view==='payments'?payOffset:0,p_receipts:view==='payments'});
  if(token!==reportTicket)return;
  if(accessLost(error))return;
  if(error||!data?.trends?.length)throw Error();
  const summary=data.trends[data.trends.length-1];
  if(view==='overview'){target.textContent=money(summary.gross);return}
  if(view==='analytics'){renderTrends(data.trends);return}
  target.textContent=money(summary.gross)+' · '+summary.payments+' confirmations';
  for(const r of data.receipts){
   const plan={neet:'NEET · monthly',jee:'JEE · monthly',teacher:'Teacher · annual',month:'One subject · monthly',year:'One subject · annual',all:'All subjects · monthly'}[r.plan];
   const row=el('article','','member-row');
   row.append(el('strong',money(r.amount)+' · '+(r.member_email||'Deleted account')),
    el('p',[plan,CCAdmission.boardName(r.board),r.track==='teacher'?'':'Class '+r.track,r.subject,r.renewal?'Renewal':''].filter(Boolean).join(' · ')),
    el('small','#'+r.id+' · '+timeLabel(r.verified_at)+' · Verified by '+(r.admin_email||'Former administrator')));
   $('receipts').append(row);
  }
  $('pay-prev').disabled=!payOffset;$('pay-next').disabled=payOffset+20>=summary.payments;
 }catch{if(token===reportTicket)target.textContent='Unavailable'}
}
$('period').onchange=()=>{payOffset=0;loadReport()};
$('pay-next').onclick=()=>{payOffset+=20;loadReport()};
$('pay-prev').onclick=()=>{payOffset=Math.max(0,payOffset-20);loadReport()};
async function loadAttendance(){
 const token=++attendanceTicket,target=$('attendance'),teachers=$('by-teacher');
 teachers.replaceChildren();target.textContent='Loading…';
 try{
  const {data,error}=await c.rpc('cc_class_history');
  if(token!==attendanceTicket||accessLost(error))return;
  if(error||!Array.isArray(data))throw Error();
  const since=new Date(today().slice(0,7)+'-01T00:00:00Z');since.setUTCMonth(since.getUTCMonth()-5);
  const recent=data.filter(x=>indiaDate(x.starts)>=since.toISOString().slice(0,10));
  target.replaceChildren(...Object.entries(outcomes).map(([k,v])=>line(v,recent.filter(x=>x.outcome===k).length)));
  const feedbackFor=list=>{
   const scores=list.filter(x=>x.rating);
   return scores.length?(scores.reduce((s,x)=>s+Number(x.rating),0)/scores.length).toFixed(1)+'/5 ('+scores.length+')':'No ratings';
  };
  target.append(line('Average feedback',feedbackFor(recent)));
  const grouped=new Map();
  for(const x of recent){
   if(!x.teacher_email)continue;
   if(!grouped.has(x.teacher_email))grouped.set(x.teacher_email,[]);
   grouped.get(x.teacher_email).push(x);
  }
  if(!grouped.size)teachers.textContent='No recent teacher records.';
  for(const [email,list] of grouped){
   const count=key=>list.filter(x=>x.outcome===key).length;
   const row=el('article','','member-row');
   row.append(el('strong',email),el('p',count('completed')+' completed · '+count('incomplete')+' incomplete · '+count('absent')+' absent · '+count('pending')+' pending'),el('small','Feedback · '+feedbackFor(list)));
   teachers.append(row);
  }
 }catch{if(token===attendanceTicket)target.textContent='Attendance unavailable.'}
}
$('dismiss').onclick=resetPayment;
$('verify').oncancel=e=>{e.preventDefault();if(!busy)resetPayment()};
$('confirm-form').onsubmit=async e=>{
 e.preventDefault();
 if(!request||busy||request.n!==rev||request.ticket!==peopleTicket)return;
 const {n,args,exam}=request;
 const ref=$('reference').value.trim();
 if(!/^[a-zA-Z0-9-]{6,64}$/.test(ref)){$('payment-error').textContent='Check the UPI reference format.';return}
 busy=true;$('confirm-pay').disabled=$('dismiss').disabled=true;
 try{
  const {error}=await c.rpc(exam?'cc_exam_confirm':'cc_studio_confirm',{...args,p_reference:ref});
  if(n!==rev)return;
  if(error)throw error;
  resetPayment();await load(true);
  if(n+1===rev&&ready&&view==='members'){
   $('verified-note').textContent='Payment recorded and membership updated.';
   $('verified-note').hidden=false;
  }
 }catch(err){
  if(n===rev&&!accessLost(err)){
   $('payment-error').textContent=err.code==='P3201'?'Batch no longer ready. Resolve the payment before retrying. No membership issued.':err.code==='23505'?'Already recorded. No extra access granted.':'Could not confirm. Check payment history and refresh before retrying.';
   if(err.code!=='23505')request=null;
  }
 }finally{busy=false;$('confirm-pay').disabled=!request;$('dismiss').disabled=false}
};
function clear(){clearStudio();weeklyTicket++;catalog=[];weeklyList.replaceChildren();$('meeting').reset();upcoming=null;savingBatch=false;drawBatches();clearPublished();noticeForm.reset();clearRecords();$('record-search').value='';$('record-filter').value='';invalidate();clearChoices();booking.reset();scheduleId++;schedule.replaceChildren();feedback.textContent='';rows.replaceChildren();}
let classes=[];
async function load(preserve=false){
 const n=++rev,previous=offset;
 clear();
 if(preserve)offset=previous;
 else setFilters(routeName());
 status.textContent='Checking administrator access…';
 try{
  const {data:s,error:e}=await c.auth.getSession();
  if(n!==rev)return;
  if(e||!s.session){status.textContent='Sign in with an administrator account.';return}
  // The directory RPC checks the verified administrator role before returning any data.
  const result=await fetchDirectory((aliases[routeName()]||routeName())==='members');
  if(n!==rev)return;
  const [list,available]=await Promise.all([c.rpc('cc_study_classes'),c.rpc('cc_subject_catalog')]);
  if(n!==rev)return;
  if(list.error||!Array.isArray(list.data))throw Error();
  classes=list.data;
  if(!available.error&&Array.isArray(available.data))catalog=available.data;
  directory=result;showCounts();
  $('today').textContent=formatDay(today(),{weekday:'short',day:'numeric',month:'short',year:'numeric'})+' · IST';
  status.textContent=catalog.length?'':'Subject list unavailable. Student payment confirmation is paused.';
  ready=true;document.body.classList.add('ready');$('studio').hidden=false;
  navigate(true);
  if(view==='members')renderPeople(n);
 }catch(e){
  if(n!==rev)return;
  clear();status.textContent=e.code==='42501'?'Administrator access required.':e.code==='PGRST202'?'Admin Studio database setup required.':'Unable to load Admin Studio. Refresh to retry.';
 }
}
function renderPeople(n){
 const data=directory.people,ticket=peopleTicket;
 const plansReady=catalog.length>0;
 rows.replaceChildren();
 $('result-count').textContent=(data.length?(offset+1)+'–'+(offset+data.length)+' of '+directory.total+' accounts':'No matching accounts.')+
  ' · Classes open for payment · '+(classes.join(', ')||'None');
 $('prev').disabled=offset===0;$('next').disabled=offset+data.length>=directory.total;
 for(const u of data){
 const d=el('article','','member-row');
 const labels={pending:'Not approved',active:'Active',expired:'Expired',revoked:'Revoked',unverified:'Unverified or blocked',unassigned:'Class needed'};
 d.append(el('strong',u.email||'No email'),el('p',u.needs_review?'Review application':labels[u.state],'badge '+(u.needs_review?'review':u.state)));
 d.append(el('p',[{teacher:'Teacher',student:'Student',unassigned:'No role yet'}[u.kind],CCAdmission.boardName(u.board),u.paid_track&&u.paid_track!=='teacher'?'Class '+u.paid_track:'',u.expires_at?'Expiry · '+timeLabel(u.expires_at):''].filter(Boolean).join(' · ')));
 const manage=el('details','');manage.append(el('summary',u.kind==='teacher'?'Review and manage teacher':'Manage membership'));
 const actions=el('div','','member-actions');
const grade=el('select','');
grade.setAttribute('aria-label','Paid class');
if((u.kind==='teacher')){
 d.append(el('p',u.applied?'Teacher · application received':'Teacher · awaiting application and CV'));
 grade.add(new Option('Teacher · All classes','teacher'));
}else{
grade.add(new Option('Select class',''));
for(let i=6;i<=12;i++)grade.add(new Option('Class '+i,String(i)));
}
grade.value=(u.kind==='teacher')?'teacher':u.paid_track||'';
const current=u.approved&&(!u.expires_at||Date.parse(u.expires_at)>Date.now());
const keep=el('button','Assign only · keep expiry'),pay=el('button','Confirm ₹99 · add one month'),annual=el('button','Confirm ₹999 · add one year'),revoke=el('button','Revoke','danger');
const subject=el('select',''),bundle=el('button','All 10 subjects · ₹999 for one month');
subject.setAttribute('aria-label','Paid weekly subject');
const coverage=u.kind!=='teacher'&&current&&u.paid_track?{
 grade:u.paid_track,plan:u.weekly_plan||'legacy',subject:u.weekly_plan==='all'?'':u.weekly_subject||'Chemistry'
}:null;
const school=el('select','');
school.setAttribute('aria-label','Paid board');
school.add(new Option('Select board',''));
for(const [code,text] of Object.entries(CCAdmission.boards))school.add(new Option(text,code));
school.value=u.board||'';school.disabled=!!coverage;
if(coverage)d.append(el('p',coverage.plan==='all'?'All 10 subjects · monthly · 20 one-hour classes per week':coverage.subject+' · '+({legacy:'Existing plan',year:'Annual',month:'Monthly'}[coverage.plan])));
if(!plansReady&&!(u.kind==='teacher'))d.append(el('p','Subject plans unavailable. Student payment confirmation is paused.'));
let reviewed=false;
if(u.applied){
 const review=el('button','Review teacher application'),info=el('div','');
 manage.append(review,info);
 review.onclick=async()=>{
  if(n!==rev||ticket!==peopleTicket||busy)return;
  review.disabled=true;info.textContent='Loading…';reviewed=false;check();
  try{
   const {data:a,error}=await c.rpc('cc_teacher_application',{p_user:u.user_id});
   if(n!==rev||ticket!==peopleTicket)return;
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
     if(n!==rev||ticket!==peopleTicket)return;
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
     if(n!==rev||ticket!==peopleTicket||busy||!confirm('Approve '+u.email+' to pay for the teacher plan? This does not grant access.'))return;
     busy=true;accept.disabled=true;
     try{
      const r=await c.rpc('cc_review_teacher',{p_user:u.user_id,p_submitted:a.submitted_at});
      if(r.error)throw r.error;
      if(n===rev)await load(true);
     }catch{if(n===rev)info.textContent='Could not approve. Refresh and review the latest application.'}
     finally{busy=false}
    };
   }
  }catch{if(n===rev)info.textContent='Cannot load application. Try again.'}
  finally{review.disabled=false}
 };
}
const admitResult=el('p','');admitResult.setAttribute('role','alert');
manage.append(admitResult);
function check(){
 admitResult.textContent='';
 const teacher=grade.value==='teacher';
 const switching=current&&(u.paid_track==='teacher')!==teacher;
 const valid=plansReady&&classes.includes(grade.value)&&u.verified&&!switching&&!teacher&&!!school.value&&!!grade.value;
 const locked=current&&(!coverage||coverage.grade!==grade.value||!u.expires_at);
 pay.textContent='One subject · ₹99 for one month';
 annual.textContent=teacher?'Confirm teacher payment · ₹999 for one year':'One subject · ₹999 for one year';
 keep.disabled=!valid||!current;
 pay.disabled=!valid||locked||!subject.value||coverage?.plan==='all';
 annual.disabled=teacher?!reviewed||switching||!u.verified:pay.disabled;
 const offered=Array.from(subject.options,option=>option.value).filter(Boolean);
 const complete=offered.length===10&&new Set(offered).size===10&&offered.includes('Mathematics');
 bundle.disabled=!valid||locked||!complete||!!subject.value||!!coverage&&coverage.plan!=='all';
}
grade.onchange=()=>{
 populate(subject,grade.value);
 if(coverage){subject.value=coverage.subject||'';subject.disabled=true}
 check();
};
school.onchange=subject.onchange=check;grade.onchange();
async function set(mode){
 if(busy||n!==rev||ticket!==peopleTicket)return;
 const track=grade.value,selectedBoard=track==='teacher'?null:school.value;
 if(track==='teacher'&&mode!=='revoke'&&!reviewed)return;
 const plan=mode==='annual'?'year':mode==='pay'?'month':mode;
 const chosen=plan==='all'||plan==='keep'?null:subject.value;
 if(track!=='teacher'&&mode!=='revoke'&&(mode!=='keep'||u.paid_track!==track)){
  const scope=mode==='keep'?coverage?.subject||null:chosen;
  const selected=subject.value;
  try{
   const data=await CCAdmission.read(c,track,selectedBoard,u.user_id);
   if(n!==rev||ticket!==peopleTicket||busy||grade.value!==track||school.value!==selectedBoard||subject.value!==selected||request)return;
   const state=CCAdmission.summary(data.rows,scope);
   if(state!=='available'){admitResult.textContent=CCAdmission.labels[state]+' · Check Admissions before approval.';return}
   admitResult.textContent='';
  }catch{if(n===rev&&ticket===peopleTicket)admitResult.textContent='Seat check failed. Refresh before approval.';return}
 }
 const action=mode==='revoke'?'Revoke access':track==='teacher'?'I verified eligibility and a new ₹999 teacher payment for one year':
  CCAdmission.boardName(selectedBoard)+' · Class '+track+' · '+(mode==='keep'?'Change class only and keep the current expiry and coverage':
  plan==='all'?'I verified ₹999 for ALL 10 subjects for ONE MONTH':
  'I verified '+(plan==='year'?'₹999 for ONE YEAR':'₹99 for ONE MONTH')+' for '+chosen+' only');
 if(mode!=='keep'&&mode!=='revoke'){
  resetPayment();
  request={n,ticket,args:{p_board:selectedBoard,p_user:u.user_id,p_track:track,p_plan:track==='teacher'?'teacher':plan,p_subject:chosen,p_expected_expiry:u.expires_at||null}};
  $('confirm-info').textContent=u.email+' · '+action;
  $('confirm-pay').disabled=false;$('verify').showModal();$('reference').focus();return;
 }
 if(!confirm(action+' for '+u.email+'?'))return;
 busy=true;
 try{
  const {error}=mode==='revoke'?await c.rpc('cc_revoke_paid',{p_user:u.user_id}):
    await c.rpc('cc_confirm_student_plan',{p_board:selectedBoard,p_user:u.user_id,p_track:track,p_plan:plan,p_subject:chosen,p_expected_expiry:u.expires_at||null});
  if(error)throw error;
  if(n===rev)await load(true);
 }catch{if(n===rev)status.textContent='Could not confirm the change. Refresh and check the expiry before retrying.'}
 finally{busy=false}
}
keep.onclick=()=>set('keep');pay.onclick=()=>set('pay');annual.onclick=()=>set('annual');revoke.onclick=()=>set('revoke');
bundle.onclick=()=>set('all');
if((u.kind==='teacher'))actions.append(grade,annual,revoke);
else actions.append(school,grade,el('p','Choose a subject for single-subject access. Leave it blank for all 10 subjects.'),subject,pay,annual,bundle,keep,revoke);

 if(u.kind==='student'&&CCAdmission.exam(u.exam?.cohort)){
  const e=u.exam,name=CCAdmission.boardName(e.cohort)+' · Class '+e.grade;
  const panel=el('details',''),active=Date.parse(e.expires_at)>Date.now();
  const state=e.waiting?'Waiting list':e.held_until?(Date.parse(e.held_until)>Date.now()?'Reserved':'Hold expired'):active?'Active':'Expired';
  panel.append(el('summary',name+' · '+state),el('p','₹1,499 per month · '+CCAdmission.examSubjects(e.cohort).join(', ')));
  if(e.expires_at)panel.append(el('p','Exam expiry · '+timeLabel(e.expires_at)));
  if(e.held_until&&u.verified){
   const payExam=el('button','Verify ₹1,499 · '+(active?'Renew':'Activate'));
   payExam.onclick=()=>{
    if(busy||n!==rev||ticket!==peopleTicket)return;
    resetPayment();request={n,ticket,exam:true,args:{p_user:u.user_id,p_group:e.cohort,p_grade:e.grade,p_expected:e.updated_at}};
    $('confirm-info').textContent=u.email+' · '+name+' · I verified ₹1,499 for one month.';
    $('confirm-pay').disabled=false;$('verify').showModal();$('reference').focus();
   };
   panel.append(payExam);
  }
  const cancel=el('button',active?'Revoke exam access':'Remove exam request','danger');
  cancel.onclick=async()=>{
   if(busy||n!==rev||ticket!==peopleTicket||!confirm(cancel.textContent+' for '+u.email+' · '+name+'?'))return;
   busy=true;
   try{
    const {error}=await c.rpc('cc_exam_revoke',{p_user:u.user_id,p_expected:e.updated_at});
    if(error)throw error;
    if(n===rev)await load(true);
   }catch{if(n===rev)panel.append(el('p','Refresh before retrying.'))}finally{busy=false}
  };
  panel.append(cancel);d.append(panel);
 }
 manage.append(actions);d.append(manage);rows.append(d);
 }
}
$('refresh').onclick=()=>view==='batches'?planner.refresh():load(true);
c.auth.onAuthStateChange((event,session)=>{
 rev++;clear();setFilters(routeName());status.textContent='Checking administrator access…';
 if(!session){status.textContent='Sign in with an administrator account.';return}
 const token=rev;
 setTimeout(()=>{if(token===rev)load()},0);
});
window.addEventListener('pagehide',()=>{rev++;clear();form.reset();status.textContent='Checking administrator access…'});
window.addEventListener('pageshow',e=>{if(e.persisted)load()});
load();
})();
