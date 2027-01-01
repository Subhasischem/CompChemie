'use strict';
// Private view state. No roster or room is written to browser storage.
window.createBatchPlanner=function({c,$,el,today,batchMonday,timeLabel}){
 const ui=name=>$('plan-'+name),board=ui('board'),week=ui('week'),grade=ui('class'),filter=ui('state');
 const dialog=ui('dialog'),summary=ui('summary'),list=ui('list'),roll=ui('roll');
 const message=text=>{ui('message').textContent=text};
 const day=date=>date.toISOString().slice(0,10);
 CCAdmission.addExams(board);
 const slotCount=()=>CCAdmission.exam(currentBoard)?30:140;
 const title=s=>CCAdmission.boardName(s.board)+' · Class '+s.grade+' · '+s.subject;
 const teacher=s=>s.cover||s.teacher;
 const name=s=>s.cover_label||s.lead_label||'';
 const future=s=>Date.parse(s.starts)>Date.now();
 const qualified=s=>teacher(s)&&(!future(s)||s.choices.some(t=>t.id===teacher(s)));
 const due=s=>teacher(s)&&!future(s)&&(!s.attendance||
  (s.attendance==='present'&&Date.parse(s.starts)+60000*s.minutes<=Date.now()));
 const draftLabel=s=>s.choices.find(t=>t.id===s.draft?.teacher)?.label||'';
 const validRoom=url=>/^https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/.test(url);
 let currentBoard=board.value,monday='',rows=[],epoch=0,busy=false;
 for(let g=6;g<=12;g++)grade.add(new Option('Class '+g,g));
 function button(label,action,cls){
  const b=el('button',label,cls);b.type='button';b.onclick=action;return b;
 }
 function close(){dialog.close();dialog.replaceChildren()}
 function modal(text){
  close();
  const h=el('h2',text);h.id='plan-title';dialog.append(h);
 }
 function lock(flag){
  busy=flag;
  for(const id of ['board','week','back','next','tools','list'])ui(id).inert=flag;
 }
 function clear(){
  epoch++;lock(false);close();rows=[];monday='';week.value=filter.value=grade.value='';
  summary.replaceChildren();ui('readiness').replaceChildren();list.replaceChildren();roll.replaceChildren();message('');
  ui('tools').hidden=true;
 }
 async function load(date,notice=''){
  const token=++epoch;currentBoard=board.value;CCAdmission.limitGrades(grade,currentBoard);
  close();lock(false);rows=[];week.value=monday=day(batchMonday(date));
  list.replaceChildren();roll.replaceChildren();summary.replaceChildren();ui('readiness').replaceChildren();ui('tools').hidden=true;
  message('Checking teacher availability…');
  try{
   const {data,error}=await c.rpc('cc_batch_week',{p_board:currentBoard,p_monday:monday});
   if(token!==epoch)return;
   if(error||!Array.isArray(data)||data.length!==slotCount()||data.some(s=>s.board!==currentBoard))throw Error();
   rows=data;render();ui('tools').hidden=false;message(notice);
  }catch{if(token===epoch)message('Could not load the full timetable. Refresh to retry.')}
 }
 function change(date){
  if(!date||busy||(rows.some(s=>s.draft)&&!confirm('Discard this week’s drafts?'))){week.value=monday;return}
  load(date);
 }
 week.onchange=()=>change(week.value);
 for(const [id,days] of [['back',-7],['next',7]])ui(id).onclick=()=>{
  const date=batchMonday(monday);date.setUTCDate(date.getUTCDate()+days);change(day(date));
 };
 board.onchange=()=>{
  if(busy||rows.some(s=>s.draft)&&!confirm('Discard the current drafts?')){board.value=currentBoard;return}
  load(week.value||today());
 };
 grade.onchange=filter.onchange=render;
 function render(){
  const groups=new Map();
  for(const s of rows){
   if(grade.value&&s.grade!==grade.value)continue;
   const key='Class '+s.grade+' · '+(CCAdmission.exam(currentBoard)?CCAdmission.boardName(currentBoard):s.subject);
   const group=groups.get(key)||{total:0,ready:0,cancelled:0};
   group.total++;if(s.cancelled)group.cancelled++;
   if(s.id&&!s.cancelled&&qualified(s)&&validRoom(s.meet))group.ready++;
   groups.set(key,group);
  }
  const panel=ui('readiness');panel.replaceChildren();
  for(const [key,g] of groups){
   const complete=g.ready===g.total;
   const p=el('p',key+' · '+g.ready+'/'+g.total+' · '+(complete?'Ready':'Needs attention')+(g.cancelled?' · '+g.cancelled+' cancelled':''),complete?'ops-ready':'ops-incomplete');
   panel.append(p);
  }
  const staffed=rows.filter(qualified).length,done=rows.filter(s=>s.attendance==='completed').length;
  const drafts=rows.filter(s=>s.draft);
  const progress=el('progress','');progress.max=rows.length;progress.value=staffed;progress.setAttribute('aria-label','Staffed slots');
  summary.replaceChildren(el('strong',Math.round(staffed*100/rows.length)+'% staffed · '+staffed+' of '+rows.length),progress,
   el('div',(rows.length-staffed)+' vacant or need cover · '+done+' completed ('+Math.round(done*100/rows.length)+'%) · '+drafts.length+' drafts'));
  ui('review').disabled=!drafts.length;ui('review').textContent='Review drafts ('+drafts.length+')';
  roll.replaceChildren();
  const totals=new Map();
  for(const s of rows.filter(teacher)){
   const key=teacher(s),a=totals.get(key)||{label:name(s),assigned:0,present:0,absent:0,completed:0};
   a.assigned++;
   if(s.attendance)a[s.attendance]++;
   totals.set(key,a);
  }
  for(const a of totals.values())roll.append(el('p',a.label+' · '+a.assigned+' assigned · '+
   (a.present+a.completed)+' attended · '+a.absent+' absent · '+a.completed+' completed'));
  if(!totals.size)roll.textContent='No teachers assigned yet.';
  list.replaceChildren();
  for(const s of rows){
   const vacant=!qualified(s);
   if(grade.value&&s.grade!==grade.value)continue;
   if(filter.value&&!({vacant,draft:s.draft,cover:s.cover,due:due(s),completed:s.attendance==='completed'})[filter.value])continue;
   const card=el('article','','card '+(s.draft?'draft':vacant?'vacant':''));
   const state=s.draft?(s.draft.meet?'Draft':'Draft · needs room'):s.cancelled?'Cancelled':
    vacant?(teacher(s)?'Needs cover':'Vacant'):s.attendance||(!future(s)?'Attendance due':s.cover?'Substitute':'Assigned');
   card.append(el('span',state,'plan-tag'),el('strong',title(s)),el('div',timeLabel(s.starts)+' · '+s.minutes+' min'));
   if(s.managed_count)card.append(button('Managed students ('+s.managed_count+')',()=>roster(s),'secondary'));
   if(teacher(s))card.append(el('div',name(s)+(s.cover?' covering '+s.lead_label:'')));
   if(s.draft)card.append(el('div','Proposed · '+draftLabel(s)));
   if(future(s)){
    if(s.id&&s.teacher&&s.choices.some(t=>t.id!==s.teacher))card.append(button('Find substitute',()=>edit(s,true),'secondary'));
    if(s.choices.length||s.draft)card.append(button(s.draft?'Edit draft':s.id?'Manage teacher':'Assign teacher',()=>edit(s),'secondary'));
    else card.append(el('small','No available teacher for this subject and grade.'));
   }else if(teacher(s))card.append(button('Record attendance',()=>attendance(s),'secondary'));
   list.append(card);
  }
  if(!list.childElementCount)list.append(el('p','No matching slots this week.'));
 }
 // Roster membership reflects the current list, not historical attendance.
 function roster(s){
  modal(title(s));
  dialog.append(el('p','Currently enrolled · Admin-managed students'));
  const names=el('ul',''),bar=el('div','','plan-bar'),more=button('Show more',read,'secondary');
  bar.append(button('Close',close),more);dialog.append(names,bar);dialog.showModal();
  const token=epoch;
  async function read(){
   more.disabled=true;
   try{
    const {data,error}=await c.rpc('cc_managed_directory',{p_board:s.board,p_kind:'student',p_search:'',p_archived:false,
     p_grade:Number(s.grade),p_subject:s.subject,p_offset:names.childElementCount});
    if(token!==epoch||!names.isConnected||!dialog.open)return;
    if(error||!Array.isArray(data?.people))throw Error();
    for(const row of data.people)names.append(el('li',row.label+' · '+row.id.slice(0,6)));
    if(!names.childElementCount)names.textContent='No students enrolled.';
    more.hidden=names.childElementCount>=data.total;more.disabled=false;
   }catch{more.textContent='Retry';more.disabled=false}
  }
  read();
 }
 function choices(s){
  return s.choices.filter(t=>!rows.some(o=>o!==s&&o.draft?.teacher===t.id&&
   Date.parse(o.starts)<Date.parse(s.starts)+s.minutes*60000&&Date.parse(s.starts)<Date.parse(o.starts)+o.minutes*60000));
 }
 // Augmenting paths allow a flexible teacher to move to a different grade
 // when a second teacher can only cover one of the parallel classes.
 ui('fill').onclick=()=>{
  const groups=new Map();
  for(const s of rows){
   if(!future(s)||s.cancelled||s.draft||s.id||grade.value&&grade.value!==s.grade)continue;
   const pool=groups.get(s.starts)||[];
   pool.push(s);groups.set(s.starts,pool);
  }
  let count=0;
  for(const pool of groups.values()){
   const taken=new Map();
   function match(s,seen){
    const options=choices(s).sort((a,b)=>Number(b.id===s.prior_teacher)-Number(a.id===s.prior_teacher));
    for(const t of options){
     if(seen.has(t.id))continue;
     seen.add(t.id);
     if(!taken.has(t.id)||match(taken.get(t.id),seen)){taken.set(t.id,s);return true}
    }
    return false;
   }
   for(const s of pool)match(s,new Set());
   for(const [teacher,s] of taken){
    s.draft={teacher,meet:s.meet||s.prior_meet||''};count++;
   }
  }
  if(count)filter.value='draft';
  render();message(count?count+' suggestions. Check each teacher and room before publishing.':'No additional matches. Check teachers, grades and availability.');
 };
 function edit(s,covering=false){
  modal(title(s));dialog.append(el('p',timeLabel(s.starts)));
  const select=el('select',''),label=el('label','Available teacher');
  select.add(new Option('Choose teacher',''));
  for(const t of choices(s))select.add(new Option(t.label,t.id));
  select.value=s.draft?.teacher||teacher(s)||'';
  label.append(select);dialog.append(label);
  const sub=el('input','');sub.type='checkbox';sub.checked=covering||(s.draft?.substitute??!!s.cover);if(covering)select.value='';
  if(s.teacher){
   const cover=el('label','Substitute for '+s.lead_label+' on this date only');
   cover.prepend(sub);dialog.append(cover,el('p','Select the original teacher to restore them. Clear the box to replace the lead.'));
  }
  const room=el('input','');room.type='url';room.placeholder='https://meet.google.com/abc-defg-hij';
  room.value=s.draft?.meet??(s.meet||s.prior_meet||'');room.readOnly=!!s.id;
  const field=el('label','Private Meet room for this programme, class and subject');field.append(room);dialog.append(field);
  const error=el('p','');error.setAttribute('role','alert');dialog.append(error);
  const bar=el('div','','plan-bar');
  bar.append(button('Save draft',()=>{
   const url=room.value.trim();
   if(!select.value||!validRoom(url)){error.textContent='Choose a teacher and a valid Google Meet link.';return}
   if(rows.some(o=>o!==s&&(o.grade!==s.grade||o.subject!==s.subject)&&(o.meet===url||o.draft?.meet===url))){error.textContent='Choose a different room for each programme, class and subject.';return}
   s.draft={teacher:select.value,meet:url,substitute:!!s.teacher&&sub.checked&&select.value!==s.teacher};
   close();render();message('Draft saved. Review drafts to publish.');
  }),button('Close',close,'secondary'));
  if(s.draft)bar.append(button('Remove draft',()=>{delete s.draft;close();render();message('Draft removed.')},'danger'));
  dialog.append(bar);dialog.showModal();
 }
 ui('review').onclick=()=>{
  const drafts=rows.filter(s=>s.draft);
  const ready=drafts.filter(s=>future(s)&&validRoom(s.draft.meet));
  modal('Review all drafts');
  dialog.append(el('p',ready.length+' ready across all classes for '+CCAdmission.boardName(currentBoard)+'. '+(drafts.length-ready.length)+' incomplete or past. No invitations will be sent.'));
  const ul=el('ul','');
  for(const s of drafts)ul.append(el('li',title(s)+' · '+timeLabel(s.starts)+' · '+draftLabel(s)+
   (s.draft.substitute?' (substitute)':'')+' · '+(s.draft.meet||'Needs room')+(future(s)?'':' · Started')));
  const count=ready.length+(ready.length===1?' class':' classes');
  const publish=button('Publish '+count,()=>{
   const p_rows=ready.map(s=>({grade:s.grade,subject:s.subject,starts:s.starts,version:s.version,...s.draft}));
   write('cc_staff_week',{p_board:currentBoard,p_monday:monday,p_rows},count+' saved.',ready);
  });
  publish.disabled=!ready.length;
  const bar=el('div','','plan-bar');bar.append(button('Back',close,'secondary'),publish);
  dialog.append(ul,bar);dialog.showModal();
 };
 function attendance(s){
  modal(title(s));dialog.append(el('p',name(s)+' · '+timeLabel(s.starts)));
  const bar=el('div','','plan-bar');
  for(const status of ['present','absent','completed']){
   const b=button('Mark '+status,()=>write('cc_mark_batch',{p_id:s.id,p_version:s.version,p_status:status},'Attendance recorded.',[]));
   b.disabled=s.attendance===status||status==='completed'&&Date.parse(s.starts)+60000*s.minutes>Date.now();
   bar.append(b);
  }
  bar.append(button('Cancel',close,'secondary'));dialog.append(bar);dialog.showModal();
 }
 async function write(fn,args,notice,saved){
  if(busy)return;
  const token=++epoch;
  close();lock(true);message('Saving…');
  try{
   const {error}=await c.rpc(fn,args);
   if(token!==epoch)return;
   if(error)throw error;
   const {data,error:readError}=await c.rpc('cc_batch_week',{p_board:currentBoard,p_monday:monday});
   if(token!==epoch)return;
   if(readError||data?.length!==slotCount()||data.some(s=>s.board!==currentBoard)){await load(monday,notice);return}
   for(const s of rows)if(s.draft&&!saved.includes(s)){
    const next=data.find(o=>o.grade===s.grade&&o.subject===s.subject&&o.starts===s.starts);
    if(next&&next.version===s.version&&next.choices.some(t=>t.id===s.draft.teacher))next.draft=s.draft;
   }
   rows=data;if(filter.value==='draft'&&!rows.some(s=>s.draft))filter.value='';
   render();message(notice);
  }catch(e){
   if(token===epoch)message(e.code==='22023'?'Check that each programme, class and subject has a separate room.':
    'Could not confirm changes. Refresh and check staffing, times and existing bookings before retrying.');
  }finally{if(token===epoch)lock(false)}
 }
 return {open:()=>load(today()),refresh:()=>change(monday),clear};
};
