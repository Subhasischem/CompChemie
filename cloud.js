'use strict';
(()=>{const $=id=>document.getElementById(id),say=t=>{$('status').textContent=t};
const registering=new URLSearchParams(location.search).get('mode')==='register';
const query=new URLSearchParams(location.search);
const teacherPage=query.get('role')==='teacher'||location.hash==='#teacher';
// The return destination only changes presentation. The server determines access.
const adminEntry=query.get('return')==='admin'&&!teacherPage&&!registering;
if(teacherPage)$('account-message').textContent='Apply to teach, plan lessons and keep track of your students.';
if(adminEntry){
 $('account-message').textContent='Manage memberships, payment confirmations and class schedules.';
 $('switch-account').href='./account.html';
 $('switch-account').textContent='Student or teacher? Go to your account';
 $('portals').hidden=true;
}
const portal=teacherPage?'teacher':'student';
const label=adminEntry?'Admin':teacherPage?'Teacher':'Student';
// Keep support drafts independent of registration, CV and payment fields.
const helpTopic=registering?(teacherPage?'teacher registration':'student registration'):'signing in';
$('entry-support').textContent=(registering?'Registration':'Sign-in')+' help on WhatsApp ↗';
$('entry-support').href='https://wa.me/919635614109?text='+encodeURIComponent('Hello CompChemie, I need help with '+helpTopic+'.');
const explicit=teacherPage||query.has('role')||registering;
const studioWord=document.createElement('em');
studioWord.textContent='Studio';
$('portal-title').replaceChildren(label+' ',studioWord);
const portals=$('portals').querySelectorAll('a');
portals[teacherPage?1:0].setAttribute('aria-current','page');
if(registering){
 portals[0].href='./account.html?mode=register';
 portals[1].href='./account.html?mode=register&role=teacher';
 $('signup-path').hidden=false;
 if(teacherPage)$('signup-final').textContent='Apply for review';
}
function concealPassword(){
 $('show-password').checked=false;
 $('password').type='password';
}
$('show-password').onchange=()=>{$('password').type=$('show-password').checked?'text':'password'};
window.addEventListener('pagehide',concealPassword);
$('teacher-offer').hidden=!teacherPage;
$('student-offer').hidden=teacherPage;
$('weekly-welcome').hidden=teacherPage;
$('plan-summary').hidden=teacherPage;
$('login').onsubmit=e=>e.preventDefault();
// Payment destination from the owner’s PhonePe QR. No student details in the URI.
const paymentId="9635614109@ibl", payeeName="SUBHASIS DEY";
let requestNo=0;
function hidePayment(){
  admissions.clear();
  clearApplication();$('apply-teacher').hidden=true;
  $('show-plans').hidden=true;
  requestNo++;
  $('course-choice').hidden=true;
  $('payment-course').replaceChildren();
  $('payment').hidden=true;
  $('login-fields').hidden=false;
  $('upi-details').hidden=true;
  $('upi-link').removeAttribute('href');
  $('upi-qr').removeAttribute('src');
}
async function mySubjects(id){
 const rows=check(await client.rpc('cc_subject_plans',{p_users:[id]}));
 if(!Array.isArray(rows))throw Error();
 return rows.find(x=>x.user_id===id);
}
function coverage(row){
 if(!row)return 'Subject plan unavailable';
 const prefix=row.board?CCAdmission.boardName(row.board)+' · ':'';
 if(row.plan==='all')return prefix+'All 10 subjects · monthly · 20 one-hour classes per week';
 return prefix+row.subject+' · '+(row.plan==='year'?'annual · ':row.plan==='month'?'monthly · ':'')+'2 one-hour classes per week';
}
async function showPayment(existing=''){
 if(!$('exam-payment').hidden)examCheck();
  clearApplication();admissions.clear();$('course-choice').hidden=true;
  $('payment-plan').value='';
  const current=++requestNo;
  $('payment').hidden=false;
  $('show-plans').hidden=true;
  $('login-fields').hidden=true;
  $('status').scrollIntoView({block:'start'});
  const help=$('payment-help'),select=$('payment-course'),board=$('payment-board');
  board.value='';board.disabled=false;
  help.textContent='Checking available courses…';
  if(teacherPage){application();return}
  let courses=[],catalog=[],active;
  const subjects=$('payment-subject'),choice=$('subject-choice'),included=$('subject-included');
  choice.hidden=true;subjects.replaceChildren();included.textContent='';
  try{
   catalog=check(await client.rpc('cc_subject_catalog'));
   if(!Array.isArray(catalog))throw Error();
   if(user?.id)active=await mySubjects(user.id);
   courses=check(await client.rpc('cc_study_classes'));
  }catch{courses=[]}
  if(current!==requestNo)return;
  if(!Array.isArray(courses)||!courses.length){
    help.textContent='Registration received. Payments are paused until course materials are ready. Please do not pay yet.';
    return;
  }
  if(active){board.value=active.board||'';board.disabled=true;
   if(!board.value){help.textContent='Cannot confirm the board for renewal. Please contact support.';return}
  }
  select.replaceChildren(new Option('Choose a class',''));
  for(const track of courses){
    if(existing&&track!==existing)continue;
    if(!/^([6-9]|1[012])$/.test(track))continue;
    select.add(new Option('Class '+track,track));
  }
  if(existing){
    if(select.options.length<2){help.textContent='Renewals are paused for your class. Please do not pay.';return}
    select.value=existing;
  }
  $('course-choice').hidden=false;
  help.textContent='Choose your board, class and plan to check availability. If your class is missing, please do not pay.';
  const duration=$('payment-plan');
  function update(){
    if(current!==requestNo)return;
    admissions.clear();
    const names=catalog.filter(row=>row.grade===select.value).map(row=>row.subject);
    const plan=duration.value,all=plan==='all';
    included.textContent='';choice.hidden=true;
    if(!board.value){help.textContent='Choose a school board first.';return}
    if(!select.value){help.textContent='Choose your class to continue.';return}
    if(!['month','year','all'].includes(plan)){help.textContent='Select a subject plan and duration.';return}
    if(names.length!==10||new Set(names).size!==10||!names.includes('Mathematics')){help.textContent='Subject list unavailable. Please do not pay.';return}
    if(active&&(active.grade!==select.value||(active.plan==='all')!==all)){
     help.textContent='Renew with the same subject coverage. You can change coverage after the current term ends.';return;
    }
    if(!all){
     choice.hidden=false;
     if(!names.includes(subjects.value)){help.textContent='Choose one subject to check availability.';return}
    }
    included.textContent=all?'20 online classes per week, two one-hour classes each for '+names.join(', ')+'.':subjects.value+' · 2 one-hour classes per week.';
    admissions.check(select.value,plan,all?null:subjects.value,board.value);
  }
  select.onchange=()=>{
    subjects.replaceChildren(new Option('Choose a subject',''));
    for(const row of catalog)if(row.grade===select.value)subjects.add(new Option(row.subject,row.subject));
    subjects.disabled=!!active;
    if(active?.subject)subjects.value=active.subject;
    update();
  };
  board.onchange=duration.onchange=subjects.onchange=update;
  $('admit-retry').onclick=update;
  if(existing)select.onchange();
}
function renderPayment(track,plan,subject,board){
  const teacher=plan==='teacher';
  if(!teacher&&(!['month','year','all'].includes(plan)||(!subject&&plan!=='all')))return;
  const amount=plan==='month'?'99':'999';
  const scope=plan==='all'?'All subjects':subject;
  const label=teacher?'₹999 for one year · Teacher':'₹'+amount+' for one '+(plan==='year'?'year':'month')+' · '+scope;
  if(!paymentId || !payeeName || typeof window.qrcode!=='function')return;
  const uri='upi://pay?pa='+encodeURIComponent(paymentId)+'&pn='+encodeURIComponent(payeeName)+'&am='+amount+'.00&cu=INR&tn='+
    encodeURIComponent(teacher?'CompChemie Teacher annual':'CompChemie '+({wb:'WB',cb:'CBSE',ic:'ICSE-ISC'})[board]+' Class '+track+' '+scope+' '+(plan==='year'?'annual':'monthly'));
  try{
    const qr=window.qrcode(0,'M');
    qr.addData(uri);
    qr.make();
    $('upi-qr').src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(qr.createSvgTag(8,32));
  }catch{$('payment-help').textContent='QR unavailable. Reload and retry before paying.';return}
  $('payee').textContent=payeeName;
  $('upi-id').textContent=paymentId;
  $('upi-link').href=uri;
  $('upi-link').textContent='Open UPI app to pay '+label;
  $('upi-qr').alt='Scan to pay '+label;
  $('payment-help').textContent=teacher?'Teacher · All classes and teaching tools for one year. Eligibility approved. Pay ₹999 only once for this term. Share your UPI reference and registered email with the administrator.':CCAdmission.boardName(board)+' · Class '+track+' · 5 topics and 25 questions with answers'+(['10','12'].includes(track)?' plus 18 Booster papers with solutions.':'.')+' Scan with another phone or open your UPI app. Verify the payee and amount of '+label+'.';
  $('upi-details').hidden=false;
}
$('login').addEventListener('input',hidePayment);
if(registering){
  $('auth-heading').textContent='Create your account';
  $('submit-account').textContent='Register';
  $('signup-help').hidden=false;
  $('password').autocomplete='new-password';
  $('reset').hidden=true;
  $('switch-account').href='./account.html';
  $('switch-account').textContent='Already registered? Sign in';
}
$('auth-heading').textContent=label+(registering?' registration':' sign in');
if(teacherPage){
 $('switch-account').href=registering?'./account.html?role=teacher':'./account.html?mode=register&role=teacher';
 $('signup-help').textContent='Teachers of all subjects are welcome. List more than one subject if needed. Use a separate email. After verification, sign in and upload a PDF CV (up to 2 MB). Pay ₹999 per year only after approval.';
}
if(!window.supabase){say('Account service unavailable. Retry online.');return}
const client=window.supabase.createClient('https://xocwzadyaiqqoavdfwtr.supabase.co','sb_publishable_PHdWh-OsGkPZtietctKbBA_SGaXJmbi');
const redirect=new URL('./account.html',location.href).href.split('#')[0].split('?')[0]+(teacherPage?'?role=teacher':'');
const keys=['cc-premium-history-v1','cc-premium-bookmarks-v1','cc-pro-goal-v1','cc-saved'];let user=null,busy=false,recovery=false;
const admissions=window.CCAdmission?CCAdmission.checkout(client,$,()=>!!user&&!recovery,renderPayment,clearQR):
 {clear:clearQR,check:()=>{$('payment-help').textContent='Availability unavailable. Please do not pay.'}};
const check=r=>{if(r.error)throw r.error;return r.data};
const run=async fn=>{if(busy)return;busy=true;try{await fn()}catch(e){say(e.message||'Request failed. Try online again.')}finally{busy=false}};
let applicationVersion=0;
const teacherForm=$('teacher-form'),teacherState=$('application-state');
const steps=[$('teaching-step'),$('contact-step'),$('cv-step')];
let stepIndex=0;
function setStep(index,focus=false){
 stepIndex=index;
 steps.forEach((page,i)=>{page.hidden=i!==index});
 $('application-step').textContent='Step '+(index+1)+' of 3 · '+['Subjects and classes','Devices and contact','CV and consent'][index];
 $('teacher-back').hidden=index===0;
 $('teacher-next').textContent=index===2?'Submit for review':'Continue';
 if(focus){
  teacherState.textContent='';
  $('application-step').focus();
 }
}
$('teacher-back').onclick=()=>setStep(Math.max(0,stepIndex-1),true);
function clearApplication(){
 setStep(0);
 ++applicationVersion;
 teacherForm.reset();
 $('teacher-wa').readOnly=false;
 $('teacher-fields').disabled=false;
 teacherState.textContent='';
 for(const id of ['application','teacher-form','teacher-login','edit-teacher','refresh-teacher'])$(id).hidden=true;
}
function clearQR(){
 $('upi-details').hidden=true;
 $('upi-link').removeAttribute('href');
 $('upi-qr').removeAttribute('src');
}
function copyCalling(){
 $('teacher-wa').readOnly=$('same-phone').checked;
 if($('same-phone').checked)$('teacher-wa').value=$('calling').value;
}
$('same-phone').onchange=copyCalling;
$('calling').oninput=copyCalling;
function teacherPhone(id){
 let value=$(id).value.replace(/[ ()-]/g,'');
 if(/^[6-9]\d{9}$/.test(value))value='+91'+value;
 return /^\+[1-9]\d{7,14}$/.test(value)&&(!value.startsWith('+91')||/^\+91[6-9]\d{9}$/.test(value))?value.slice(1):null;
}
function selected(name){
 return Array.from(teacherForm.querySelectorAll('input[name="'+name+'"]:checked'),e=>e.value);
}
async function application(){
 clearQR();clearApplication();
 const version=applicationVersion;
 $('application').hidden=false;
 $('payment-help').textContent='Teacher · ₹999 per year. Approval of your application comes before payment.';
 if(!user||recovery){
  teacherState.textContent='Verify your email, then sign in to provide your teaching details.';
  $('teacher-login').hidden=false;return;
 }
 teacherState.textContent='Checking application…';
 try{
  const a=check(await client.rpc('cc_teacher_application',{p_user:user.id}));
  if(version!==applicationVersion)return;
  if(!a){
   teacherState.textContent='You may list more than one subject or board. Have your PDF CV ready for the final step.';
   teacherForm.hidden=false;return;
  }
  $('expertise').value=a.expertise;$('boards').value=a.boards;
  $('calling').value='+'+a.calling;$('teacher-wa').value='+'+a.whatsapp;
  for(const e of teacherForm.querySelectorAll('input[name]'))e.checked=a[e.name].map(String).includes(e.value);
  $('edit-teacher').hidden=false;
  if(a.reviewed_at){
   teacherState.textContent='Application approved. Verify the payee and amount before paying.';
   renderPayment('teacher','teacher');
  }else{
   teacherState.textContent='Submitted for administrator review. Please wait for approval before paying.';
   $('refresh-teacher').hidden=false;
  }
 }catch{
  if(version===applicationVersion){teacherState.textContent='Could not check application. Retry after signing in.';$('refresh-teacher').hidden=false}
 }
}
$('refresh-teacher').onclick=application;
$('edit-teacher').onclick=()=>{
 clearQR();$('edit-teacher').hidden=true;$('refresh-teacher').hidden=true;
 $('payment-help').textContent='Editing your teacher application';
 teacherState.textContent='Resubmitting requires a new review before your next payment.';
 teacherForm.hidden=false;
};
$('teacher-ready').required=true;
// Validate the visible page first, then recheck every page before uploading a CV.
teacherForm.noValidate=true;
function validStep(index){
 for(const field of steps[index].querySelectorAll('input')){
  if(!field.checkValidity()){
   if(stepIndex!==index)setStep(index,true);
   field.reportValidity();return false;
  }
 }
 const problem=index===0?
  ($('expertise').value.trim().length<2?['#expertise','Enter your subject.']:
   $('boards').value.trim().length<2?['#boards','Enter your school board.']:
   !selected('grades').length?['[name="grades"]','Choose at least one class.']:null):
  index===1?(!selected('devices').length?['[name="devices"]','Choose at least one device.']:
   !teacherPhone('calling')?['#calling','Check your calling number.']:
   !teacherPhone('teacher-wa')?['#teacher-wa','Check your WhatsApp number.']:null):null;
 if(!problem)return true;
 if(stepIndex!==index)setStep(index,true);
 const field=steps[index].querySelector(problem[0]);
 teacherState.textContent=problem[1];
 field.setCustomValidity(problem[1]);field.reportValidity();field.setCustomValidity('');
 return false;
}
teacherForm.onsubmit=async e=>{
 e.preventDefault();
 if(!user||recovery||teacherForm.hidden||$('teacher-fields').disabled)return;
 if(stepIndex<2){
  if(validStep(stepIndex))setStep(stepIndex+1,true);
  return;
 }
 for(let i=0;i<steps.length;i++)if(!validStep(i))return;
 const version=applicationVersion;
 const grades=selected('grades').map(Number),devices=selected('devices');
 const calling=teacherPhone('calling'),wa=teacherPhone('teacher-wa');
 if(!grades.length||!devices.length||!calling||!wa||!$('teacher-ready').checked){
  teacherState.textContent='Select at least one class and device, enter both valid numbers and confirm online teaching readiness.';
  teacherState.scrollIntoView();return;
 }
 $('teacher-fields').disabled=true;
 try{
  const file=$('teacher-cv').files[0];
  const invalid=()=>{teacherState.textContent='Attach a PDF CV up to 2 MB.';teacherState.scrollIntoView();$('teacher-fields').disabled=false};
  if(!file||!file.size||file.size>2097152||!file.name.toLowerCase().endsWith('.pdf'))return invalid();
  const bytes=new Uint8Array(await file.arrayBuffer());
  if(version!==applicationVersion)return;
  if(new TextDecoder().decode(bytes.slice(0,5))!=='%PDF-'||!new TextDecoder().decode(bytes.slice(-1024)).includes('%%EOF'))return invalid();
  let binary='';
  for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.subarray(i,i+16384));
  teacherState.textContent='Uploading CV and submitting application…';
  check(await client.rpc('cc_teacher_apply_cv',{p_cv:btoa(binary),p_expertise:$('expertise').value.trim(),p_boards:$('boards').value.trim(),p_grades:grades,p_devices:devices,p_calling:calling,p_whatsapp:wa,p_ready:true}));
  if(version===applicationVersion)await application();
 }catch{
  if(version===applicationVersion){$('teacher-fields').disabled=false;teacherState.textContent='Application could not be saved. Check all fields and your connection.'}
 }
 if(!$('application').hidden)teacherState.scrollIntoView();
};
$('apply-teacher').onclick=()=>showPayment('teacher');
function resetShare(){
 $('share-paid').hidden=true;
 $('share-paid').open=false;
 $('share-form').reset();
 $('share-preview').textContent='';
 $('share-status').textContent='';
}
$('share-form').onsubmit=async e=>{
 e.preventDefault();
 const id=user?.id;
 if(!id||recovery||$('share-paid').hidden)return;
 const status=$('share-status');
 let phone=$('share-phone').value.replace(/[ ()-]/g,'');
 if(/^[6-9]\d{9}$/.test(phone))phone='+91'+phone;
 if(!/^\+[1-9]\d{7,14}$/.test(phone)||(phone.startsWith('+91')&&!/^\+91[6-9]\d{9}$/.test(phone))){
  status.textContent='Enter a valid mobile number with country code.';return;
 }
 try{
  const track=check(await client.rpc('cc_paid_track'));
  if(user?.id!==id||recovery||$('share-paid').hidden)return;
  if(!user.email||track!=='teacher'&&!/^([6-9]|1[012])$/.test(track))throw Error();
  const detail=track==='teacher'?null:await mySubjects(id);
  if(user?.id!==id||recovery||$('share-paid').hidden)return;
  const message=['CompChemie · My membership details','Email · '+user.email,'WhatsApp · '+phone,track==='teacher'?'Teacher · All classes':'Class · '+track+' · '+coverage(detail)].join('\n');
  if(!confirm('Share these details with the CompChemie administrator at +91 96356 14109?\n\n'+message+'\n\nWhatsApp will receive this draft. Tap Send in WhatsApp to deliver it.'))return;
  location.assign('https://wa.me/919635614109?text='+encodeURIComponent(message));
 }catch{status.textContent='Could not verify active membership. Refresh and check your access.'}
};
let contactId=null,sequence=0;
function syncContact(){
 const id=recovery?null:user?.id||null;
 if(id===contactId)return;
 resetShare();
 contactId=id;
 ++sequence;
 $('contact').reset();
 $('weekly').open=false;
 $('contact-status').textContent='';
 $('remove-contact').hidden=true;
 $('save-contact').disabled=true;
 if(id)setTimeout(()=>{if(contactId===id)contactRequest('read')},0);
}
async function contactRequest(mode,number=null){
 if(!contactId||user?.id!==contactId||recovery)return;
 const token=++sequence;
 const status=$('contact-status');
 $('save-contact').disabled=$('remove-contact').disabled=true;
 status.textContent='Please wait…';
 try{
  if(mode==='read')number=check(await client.rpc('cc_my_whatsapp'));
  else check(await client.rpc('cc_set_whatsapp',{p_number:number,p_consent:mode==='save'&&$('consent').checked}));
  if(token!==sequence)return;
  $('phone').value=number?'+'+number:'';
  $('consent').checked=false;
  $('remove-contact').hidden=!number;
  status.textContent=number?'Number saved. Students receive invitations for their paid subjects and teachers for their assigned batches.':mode==='remove'?'Number removed. Invitations stopped.':'No number saved.';
 }catch{if(token===sequence)status.textContent='Unable to confirm your settings. Check your email verification and connection, then reload.'}
 finally{if(token===sequence)$('save-contact').disabled=$('remove-contact').disabled=false}
}
$('contact').onsubmit=e=>{
 e.preventDefault();
 let value=$('phone').value.replace(/[ ()-]/g,'');
 if(/^[6-9]\d{9}$/.test(value))value='+91'+value;
 if(!/^\+[1-9]\d{7,14}$/.test(value)|| (value.startsWith('+91')&&!/^\+91[6-9]\d{9}$/.test(value))){
  $('contact-status').textContent='Enter a 10-digit Indian mobile number or use + and the country code.';return;
 }
 if($('consent').checked)contactRequest('save',value.slice(1));
};
$('remove-contact').onclick=()=>contactRequest('remove');
function openWeekly(){
 if(location.hash==='#share-paid'&&user&&!recovery&&!$('share-paid').hidden){
  $('share-paid').open=true;$('share-paid').scrollIntoView({block:'start'});
 }
 if(location.hash==='#weekly'&&user&&!recovery){
  $('weekly').open=true;$('weekly').scrollIntoView({block:'start'});
 }
}
window.addEventListener('hashchange',openWeekly);
let interactive=false;
let scheduleVersion=0;
const mySchedule=$('my-schedule');
const accountOps=CCOperations.centre(client,$('account-ops'));
async function refreshClasses(){
 if(!user||recovery||$('my-lessons').hidden)return;
 const version=++scheduleVersion;
 mySchedule.textContent='Checking your schedule…';
 try{
  const [privateResult,weeklyResult]=await Promise.all([client.rpc('cc_lesson_schedule'),client.rpc('cc_weekly_schedule')]);
  const rows=check(privateResult);
  if(Array.isArray(weeklyResult.data)&&!weeklyResult.error&&Array.isArray(rows)){
   rows.push(...weeklyResult.data.map(x=>({...x,weekly:true})));
   rows.sort((a,b)=>Date.parse(a.starts)-Date.parse(b.starts));
  }
  if(version!==scheduleVersion)return;
  if(!Array.isArray(rows))throw Error();
  mySchedule.textContent=rows.length?'':'No sessions scheduled.';
  if(!Array.isArray(weeklyResult.data)||weeklyResult.error)mySchedule.append(' Weekly schedule unavailable. Refresh to retry.');
  for(const item of rows){
   const card=document.createElement('article'),heading=document.createElement('h4'),details=document.createElement('p');
   heading.textContent=(item.board?CCAdmission.boardName(item.board)+' · ':'')+'Class '+item.grade+' · '+item.topic;
   const time=new Date(item.starts).toLocaleString('en-IN',{dateStyle:'full',timeStyle:'short',timeZone:'Asia/Kolkata'});
   const person=item.weekly?'Class '+item.grade+' batch':teacherPage?(item.student_label?'Student · '+item.student_label:'Individual session'):'Teacher expertise · '+item.teacher_label;
   const end=new Date(Date.parse(item.starts)+item.minutes*60000);
   const until=item.weekly?' – '+end.toLocaleTimeString('en-IN',{timeStyle:'short',timeZone:'Asia/Kolkata'}):'';
   details.textContent=time+until+' IST · '+item.minutes+' minutes · '+person;
   card.append(heading,details);
   if(/^https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/.test(item.meet)){
    const link=document.createElement('a');
    link.href=item.meet;link.rel='noopener noreferrer';link.target='_blank';link.textContent='Join on Google Meet';card.append(link);if(!teacherPage)CCOperations.bindJoin(client,link,item);
   }else card.append('Meeting link pending.');
   mySchedule.append(card);
  }
 }catch{if(version===scheduleVersion)mySchedule.textContent='Unable to load your schedule. Tap Refresh classes to retry.'}
}
$('refresh-lessons').onclick=()=>{accountOps.refresh();refreshClasses()};
const historyList=$('history-list'),historyStatus=$('history-status'),pastClasses=$('class-history');
let pastVersion=0;
function clearPast(){
 pastVersion++;historyList.replaceChildren();historyStatus.textContent='';
}
async function loadPast(message=''){
 clearPast();
 if(!user||recovery||$('my-lessons').hidden||!pastClasses.open)return;
 const version=pastVersion;
 historyStatus.textContent='Loading past classes…';
 try{
  const rows=check(await client.rpc('cc_class_history'));
  if(version!==pastVersion)return;
  if(!Array.isArray(rows))throw Error();
  historyStatus.textContent=rows.length?message:'No past sessions.';
  const add=(parent,tag,label)=>{
   const e=document.createElement(tag);e.textContent=label;parent.append(e);return e;
  };
  for(const item of rows){
   const card=add(historyList,'article','');
   add(card,'h4','Class '+item.grade+' · '+item.topic);
   const time=new Date(item.starts).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'});
   const label={pending:'Awaiting attendance',completed:'Teacher present · completed',incomplete:'Teacher present · incomplete',absent:'Teacher absent'};
   add(card,'p',time+' IST · '+item.minutes+' min · '+label[item.outcome]);
   if(!item.can_rate||teacherPage)continue;
   add(card,'p','Only you and CompChemie administrators can see your feedback. Leave out personal contact details.');
   const rating=add(add(card,'label','Rate this class '),'select','');
   rating.add(new Option('Choose rating',''));
   for(let i=1;i<=5;i++)rating.add(new Option(i+' out of 5',String(i)));
   rating.value=item.rating?String(item.rating):'';
   const comment=add(add(card,'label','Comments (optional, 500 characters) '),'textarea','');
   comment.rows=3;comment.maxLength=500;comment.value=item.comment_text||'';
   comment.style.width='100%';comment.style.boxSizing='border-box';
   const save=add(card,'button',item.rating?'Update feedback':'Submit feedback');
   save.type='button';
   const result=add(card,'p','');result.setAttribute('role','status');
   save.onclick=async()=>{
    if(version!==pastVersion)return;
    if(!rating.value){result.textContent='Choose a rating from 1 to 5.';rating.focus();return}
    save.disabled=rating.disabled=comment.disabled=true;
    try{
     check(await client.rpc('cc_student_feedback',{p_id:item.id,p_rating:Number(rating.value),p_comment:comment.value.trim()}));
     if(version===pastVersion){save.textContent='Update feedback';result.textContent='Feedback saved privately.'}
    }catch{if(version===pastVersion)result.textContent='Could not save. Refresh past classes and try again.'}
    finally{save.disabled=rating.disabled=comment.disabled=false}
   };
  }
 }catch{if(version===pastVersion)historyStatus.textContent='Unable to load past classes. Refresh to retry.'}
}
pastClasses.ontoggle=()=>loadPast();
$('history-refresh').onclick=()=>loadPast();
// Entrance subscriptions are independent of the school membership and its QR.
const examBox=$('entrance'),examType=$('entrance-exam'),examBoard=$('entrance-board'),examGrade=$('entrance-grade');
const examButton=$('exam-action'),examMessage=$('exam-status'),examLeave=$('exam-leave');
const examTarget=CCAdmission.exam(query.get('batch'))&&['11','12'].includes(query.get('grade'))&&!teacherPage&&!adminEntry;
if(examTarget){
 const url=new URL($('switch-account').href);
 url.searchParams.set('batch',query.get('batch'));url.searchParams.set('grade',query.get('grade'));url.hash='entrance';
 $('switch-account').href=url.href;
 $('account-message').textContent=CCAdmission.boardName(query.get('batch'))+' · Class '+query.get('grade')+' · ₹1,499 per month. Sign in after email verification to check seats.';
}
let examVersion=0,holdTimer,validateTimer,lastExam;
function resetExam(){
 examVersion++;clearTimeout(holdTimer);clearTimeout(validateTimer);
 $('exam-payment').hidden=true;$('exam-pay').removeAttribute('href');$('exam-qr').removeAttribute('src');
 examButton.hidden=examLeave.hidden=true;examMessage.textContent='';
}
async function examCheck(action){
 resetExam();
 const id=examVersion,group=examType.value+'-'+examBoard.value,g=examGrade.value;
 $('exam-subjects').textContent='';
 if(!user||recovery||examBox.hidden||!CCAdmission.exam(group))return;
 const name=CCAdmission.boardName(group)+' · Class '+g;
 const args={p_group:group,p_grade:g};
 $('exam-subjects').textContent=CCAdmission.examSubjects(group).map((s,i)=>(5+i)+' PM '+s).join(' · ');
 examMessage.textContent='Checking seats…';
 const info=async()=>{
  const x=check(await client.rpc('cc_exam_info',args));
  if(x?.cohort!==group||x.grade!==g||x.fee!==1499)throw Error();
  return x;
 };
 try{
  const x=action?check(await client.rpc('cc_exam_action',{...args,p_action:action})):await info();
  if(id!==examVersion)return;
  if(x?.cohort!==group||x.grade!==g||x.fee!==1499)throw Error();
  if(action){
   lastExam=action==='leave'?null:x;
   if(!x.expires_at)$('exam-current').textContent=action==='leave'?'':name+(x.waiting?' · Waiting list':' · Seat reserved');
  }
  if(x.state==='conflict'){examMessage.textContent='Timetable conflict with an existing class or reservation. Contact support before paying.';return}
  if(action==='reserve'){
   const until=Date.parse(x.held_until);
   if(x.state!=='available'||!(until>Date.now())||!paymentId||!payeeName)throw Error();
   const note='CompChemie '+examType.value.toUpperCase()+' '+({wb:'WB',cb:'CBSE',ic:'ICSE-ISC'})[examBoard.value]+' Class '+g+' monthly';
   const uri='upi://pay?pa='+encodeURIComponent(paymentId)+'&pn='+encodeURIComponent(payeeName)+'&am=1499.00&cu=INR&tn='+encodeURIComponent(note);
   const qr=window.qrcode(0,'M');qr.addData(uri);qr.make();
   $('exam-qr').src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(qr.createSvgTag(8,32));
   $('exam-pay').href=uri;
   $('exam-help').textContent=name+' · ₹1,499 for one month. Verify '+payeeName+' ('+paymentId+') before paying.';
   $('exam-payment').hidden=false;examMessage.textContent='Seat held until '+CCAdmission.stamp(x.held_until)+'.';
   function expire(){
    if(id!==examVersion)return;
    resetExam();examMessage.textContent='Hold ended or changed. If you have paid, contact support and do not pay again.';
    examButton.textContent='Check again';examButton.onclick=()=>examCheck();examButton.hidden=false;
   }
   async function validate(){
    if(id!==examVersion)return;
    try{
     const fresh=await info();
     if(id!==examVersion)return;
     if(Date.now()>=until||fresh.state!=='available'||Date.parse(fresh.held_until)!==until)return expire();
     validateTimer=setTimeout(validate,30000);
    }catch{expire()}
   }
   holdTimer=setTimeout(expire,until-Date.now());validateTimer=setTimeout(validate,30000);return;
  }
  if(!['soon','full','available'].includes(x.state))throw Error();
  const ready=x.state==='available',active=Date.parse(x.expires_at)>Date.now();
  examMessage.textContent=name+' · '+CCAdmission.labels[x.state]+(x.waiting?' · On waiting list.':'')+
   (ready?' Reserve only if you have not already paid.':' No payment needed.');
  examLeave.hidden=!x.waiting;examButton.hidden=!ready&&(x.waiting||active);
  examButton.textContent=ready?(active?'Renew':'Reserve seat')+' · ₹1,499':'Join waiting list';
  examButton.onclick=()=>{
   if((lastExam?.waiting||lastExam?.held_until)&&(lastExam.cohort!==group||lastExam.grade!==g)&&
    !confirm('Replace your previous exam request with '+name+'? If you have already paid, cancel and contact support.'))return;
   if(ready&&!$('payment').hidden){hidePayment();$('show-plans').hidden=false}
   if(ready&&active&&!confirm('Renew '+name+' for one month at ₹1,499?'))return;
   examCheck(ready?'reserve':'join');
  };
 }catch{
  if(id!==examVersion)return;
  resetExam();examMessage.textContent='Could not verify the batch. Do not pay. Check again or contact support.';
  examButton.textContent='Check again';examButton.onclick=()=>examCheck();examButton.hidden=false;
 }
}
examType.onchange=examBoard.onchange=examGrade.onchange=()=>examCheck();
examLeave.onclick=()=>examCheck('leave');
document.addEventListener('visibilitychange',()=>{if(document.hidden&&!$('exam-payment').hidden)examCheck()});
window.addEventListener('pagehide',()=>{resetExam();mySchedule.replaceChildren();scheduleVersion++});
window.addEventListener('pageshow',e=>{if(e.persisted&&user&&!recovery){view();load().catch(()=>say('Please reload your account.'))}});
async function openExams(id){
 const token=examVersion;
 let own;
 try{own=check(await client.rpc('cc_exam_info'))}catch{}
 if(user?.id!==id||recovery||token!==examVersion)return false;
 const hasGroup=CCAdmission.exam(own?.cohort);lastExam=hasGroup?own:null;
 const active=hasGroup&&Date.parse(own.expires_at)>Date.now();
 const group=examTarget?query.get('batch'):hasGroup?own.cohort:'';
 examType.value=group.split('-')[0];examBoard.value=group.slice(-2)||'wb';
 examGrade.value=examTarget?query.get('grade'):hasGroup?own.grade:'11';
 $('exam-current').textContent=hasGroup?CCAdmission.boardName(own.cohort)+' · Class '+own.grade+
  (active?' · Active until '+CCAdmission.stamp(own.expires_at):own.waiting?' · Waiting list':own.held_until?' · Reservation requested':' · Previous plan'):'';
 examBox.hidden=false;
 examCheck();
 if(location.hash==='#entrance')examBox.scrollIntoView({block:'start'});
 return active;
}
function view(){
 accountOps.clear();
 resetExam();lastExam=null;examBox.hidden=true;$('exam-current').textContent='';$('exam-subjects').textContent='';
 document.body.classList.toggle('account-entry',!user&&!recovery);
 $('admin-links').hidden=true;
 $('profile-support').hidden=!user&&!recovery;
 $('account-back').href='./membership.html';
 $('account-back').textContent=user?'← My dashboard':'← Back to home';
 concealPassword();$('portals').hidden=!!user||recovery||adminEntry;clearPast();pastClasses.open=false;scheduleVersion++;mySchedule.replaceChildren();$('my-lessons').hidden=true;hidePayment();syncContact(); $('auth').hidden=!!user||recovery;$('profile').hidden=true;$('backup').hidden=true;$('recovery').hidden=!recovery;$('identity').textContent=user?.email||'';openWeekly(); }
async function load(afterLogin=false){if(!user||recovery)return;const id=user.id;
 let role=check(await client.rpc('cc_account_portal',{p_choose:null}));
 if(user?.id!==id||recovery)return;
 if(adminEntry){
  if(role==='admin'){location.replace('./membership-admin.html');return}
  say('Administrator access required. Open your account to switch users.');
  $('account-back').href='./account.html';
  $('account-back').textContent='← Open my account';
  return;
 }
 if(role==='choose'){
  if(!confirm('Use this email permanently for a '+portal+' account? You will need a different email for the other account type.')){
   await client.auth.signOut({scope:'local'});say('Choose a sign-in page to continue.');return;
  }
  role=check(await client.rpc('cc_account_portal',{p_choose:portal}));
 }
 if(user?.id!==id||recovery)return;
 if(role!==portal&&role!=='admin'){
  if(!explicit&&role==='teacher'&&!interactive){
   location.replace('./account.html?role=teacher'+location.hash);return;
  }
  await client.auth.signOut({scope:'local'});
  say('This email belongs to a different account type. Use the '+(teacherPage?'student':'teacher')+' sign-in page.');return;
 }
 $('admin-links').hidden=role!=='admin';
 $('profile').hidden=false;$('backup').hidden=false;
 $('profileform').hidden=teacherPage;
 const p=teacherPage?null:check(await client.from('cc_profiles').select('*').eq('user_id',id).maybeSingle());if(user?.id!==id)return;for(const [f,k] of [['name','display_name'],['class','school_class'],['board','board'],['exam','target_exam']])$(f).value=p?.[k]||'';const track=check(await client.rpc('cc_paid_track'));
if(user?.id!==id||recovery)return;
if(track&&afterLogin===true&&!location.hash){location.replace('./membership.html');return}
resetShare();
const examActive=role==='student'&&await openExams(id);
if(user?.id!==id||recovery)return;
if(role==='student'||role==='teacher')accountOps.open(role);
$('my-lessons').hidden=(!track&&!examActive)||role==='admin';
if(!$('my-lessons').hidden){
 refreshClasses();
 if(location.hash==='#class-history'){pastClasses.open=true;pastClasses.scrollIntoView()}
 else if(location.hash==='#my-lessons')$('my-lessons').scrollIntoView();
}
$('paid-course').textContent='';
$('class').disabled=!!track&&track!=='teacher';
$('show-plans').dataset.track=track||'';
if(!track){
 $('show-plans').textContent='View student plans';
 const status=check(await client.rpc('cc_membership_status'));
 if(user?.id!==id||recovery)return;
 $('show-plans').hidden=teacherPage||!['pending','expired'].includes(status)||!$('payment').hidden;
 $('apply-teacher').hidden=!teacherPage||!['pending','expired'].includes(status);
 if(teacherPage&&!$('apply-teacher').hidden)showPayment('teacher');
 if(!teacherPage&&status==='expired'&&location.hash==='#renew'){
  const term=check(await client.rpc('cc_my_term'));
  if(user?.id===id&&!recovery&&/^([6-9]|1[012])$/.test(term?.track))showPayment(term.track);
 }
}
if(track==='teacher'){
 if(teacherPage&&['#renew','#teacher'].includes(location.hash))showPayment('teacher');
 $('paid-course').textContent='Teacher · All classes and teaching tools';
 $('show-plans').textContent='Renew Teacher · ₹999 for one year';
 $('show-plans').hidden=!$('payment').hidden;
 $('share-preview').textContent='Email · '+user.email+' · Teacher · All classes';
 $('share-paid').hidden=false;
 openWeekly();
}else if(/^([6-9]|1[012])$/.test(track)){
 $('show-plans').textContent='Renew Class '+track+' · Monthly or annual';
 $('show-plans').hidden=!$('payment').hidden;
 $('share-preview').textContent='Email · '+user.email+'\nClass · '+track;
 $('share-paid').hidden=false;
 openWeekly();
 $('class').value=track;
 if(location.hash==='#renew')showPayment(track);
 let currentPlan;
 try{currentPlan=await mySubjects(id)}catch{}
 if(user?.id!==id||recovery)return;
 $('paid-course').textContent='Paid access · Class '+track+' · '+coverage(currentPlan);
 $('share-preview').textContent+=' · '+coverage(currentPlan);
}
const b=check(await client.from('cc_learning_backup').select('updated_at').eq('user_id',id).maybeSingle());if(user?.id!==id||recovery)return;$('stamp').textContent=b?'Cloud snapshot: '+new Date(b.updated_at).toLocaleString():'No cloud snapshot yet';say('Signed in. Cloud records are private to your account.')}
client.auth.onAuthStateChange((event,session)=>{user=session?.user||null;if(event==='TOKEN_REFRESHED')return;if(event==='PASSWORD_RECOVERY')recovery=true;if(event==='SIGNED_OUT')recovery=false;view();if(!busy&&(event==='SIGNED_IN'||event==='INITIAL_SESSION'))setTimeout(()=>{if(user&&!recovery)run(load);else if(!recovery)say(registering?'Enter your email and choose a password.':'Sign in to check your membership.')},0)});
$('login').onsubmit=e=>{
  e.preventDefault();
  if(busy||recovery||user||!$('login').reportValidity())return;
  run(async()=>{
    hidePayment();
    concealPassword();$('submit-account').disabled=true;
    say(registering?'Creating account…':'Signing in…');
    try{
      const email=$('email').value.trim(), password=$('password').value;
      if(registering){
        const d=check(await client.auth.signUp({email,password,options:{emailRedirectTo:redirect,data:{cc_portal:portal}}}));
        $('password').value='';
        if(d.session){user=d.session.user;view();await load()}
        else say('Check your inbox and spam folder for the confirmation link. If you already have an account, sign in.');
        if(!examTarget && !d.session && d.user?.identities?.length && !user && !recovery)showPayment();
      }else{
        interactive=true;
        const d=check(await client.auth.signInWithPassword({email,password}));
        $('password').value='';
        user=d.user||d.session?.user||null;
        view();await load(true);
      }
    }finally{$('submit-account').disabled=false}
  });
};
$('submit-account').disabled=false;
$('reset').onclick=()=>{if(!$('email').reportValidity()||!$('email').value)return;run(async()=>{check(await client.auth.resetPasswordForEmail($('email').value.trim(),{redirectTo:redirect}));say('If the account exists, check your email for the reset link.')})};
$('newpass').onsubmit=e=>{e.preventDefault();run(async()=>{check(await client.auth.updateUser({password:$('newpassword').value}));$('newpassword').value='';recovery=false;view();await load()})};
$('show-plans').onclick=()=>{if(user&&!recovery)showPayment($('show-plans').dataset.track||'')};
$('logout').onclick=()=>run(async()=>{check(await client.auth.signOut());say('Signed out. Local records remain on this browser.')});
$('profileform').onsubmit=e=>{e.preventDefault();run(async()=>{if(!user)return;check(await client.from('cc_profiles').upsert({user_id:user.id,display_name:$('name').value.trim(),school_class:$('class').value,board:$('board').value,target_exam:$('exam').value.trim()}));say('Profile saved.')})};
$('upload').onclick=()=>run(async()=>{if(!user||!confirm('Upload only your own local records? This replaces your previous cloud snapshot.'))return;const payload={};for(const k of keys){const s=localStorage.getItem(k);if(s!==null)payload[k]=JSON.parse(s)}check(await client.from('cc_learning_backup').upsert({user_id:user.id,payload,updated_at:new Date().toISOString()}));await load();say('Cloud snapshot saved.')});
$('restore').onclick=()=>run(async()=>{if(!user)return;const id=user.id;const b=check(await client.from('cc_learning_backup').select('payload').eq('user_id',id).maybeSingle());if(user?.id!==id||recovery)return;if(!b){say('No cloud snapshot found.');return}if(!confirm('Replace this browser’s selected learning records with your cloud snapshot?')||user?.id!==id||recovery)return;const prior=Object.fromEntries(keys.map(k=>[k,localStorage.getItem(k)]));try{for(const k of keys){if(Object.hasOwn(b.payload,k))localStorage.setItem(k,JSON.stringify(b.payload[k]));else localStorage.removeItem(k)}}catch(e){for(const k of keys){try{if(prior[k]===null)localStorage.removeItem(k);else localStorage.setItem(k,prior[k])}catch{}}throw e}say('Cloud records restored. Return to Home to view progress.')});
})();
