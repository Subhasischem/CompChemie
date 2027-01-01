'use strict';
// The roster is separate from Auth, the payment ledger and the public directory.
window.createManagedRoster=function({c,$,el,subjects}){
 const ui=name=>$('managed-'+name);
 const dialog=ui('dialog'),form=ui('form'),filters=ui('filters'),list=ui('list');
 const status=ui('status'),error=ui('error'),all=ui('all');
 const count=(n,role)=>n+' '+role+(n===1?'':'s');
 let epoch=0,offset=0,current=null,saving=false;
 CCAdmission.addExams(ui('school'));CCAdmission.addExams(ui('filter-board'));
 function program(){
  const code=ui('school').value;
  CCAdmission.limitGrades(ui('grade'),code);
  ui('subjects').disabled=CCAdmission.exam(code);
  if(CCAdmission.exam(code)){
   for(const box of checks('subjects'))box.checked=CCAdmission.examSubjects(code).includes(box.value);
   syncAll();
  }
 }
 ui('school').onchange=program;
 const checks=id=>Array.from(ui(id).querySelectorAll('input[data-choice]'));
 const selected=id=>checks(id).filter(x=>x.checked).map(x=>x.value);
 function choice(container,value,text){
  const label=el('label',''),box=el('input','');
  box.type='checkbox';box.value=value;box.dataset.choice='yes';
  label.append(box,document.createTextNode(text));ui(container).append(label);
 }
 for(const [code,text] of Object.entries(CCAdmission.boards))choice('boards',code,text);
 ui('grade').add(new Option('Choose class',''));
 for(let i=6;i<=12;i++){
  ui('grade').add(new Option('Class '+i,i));
  choice('grades',i,'Class '+i);
 }
 function syncAll(){
  const n=selected('subjects').length;
  all.checked=n===10;all.indeterminate=n>0&&n<10;
 }
 all.onchange=()=>{for(const box of checks('subjects'))box.checked=all.checked};
 ui('subjects').onchange=syncAll;
 function dismiss(){
  dialog.close();form.reset();current=null;error.textContent='';ui('title').textContent='';
  all.indeterminate=false;
 }
 function clear(){
  epoch++;saving=false;dismiss();filters.reset();offset=0;status.textContent='';
  list.replaceChildren();ui('pages').hidden=true;lock(false);
 }
 function lock(flag){
  saving=flag;
  for(const node of [filters,list,ui('pages'),form,$('add-student'),$('add-teacher')])node.inert=flag;
 }
 function edit(kind,row=null){
  if(saving)return;
  const teacher=kind==='teacher';
  current=row||{kind};
  form.reset();error.textContent='';
  ui('title').textContent=(row?'Edit ':'Add ')+kind;
  ui('name').value=row?.label||'';
  ui('school').parentElement.hidden=teacher;ui('school').disabled=teacher;
  ui('school').value=teacher?'':row?.boards[0]||'';
  ui('boards').hidden=ui('boards').disabled=!teacher;
  for(const box of checks('boards'))box.checked=!!row?.boards.includes(box.value);
  ui('grade-label').hidden=teacher;ui('grade').required=!teacher;ui('grade').disabled=teacher;
  ui('grade').value=teacher?'':row?.grades[0]||'';
  ui('grades').hidden=!teacher;
  for(const box of checks('grades'))box.checked=!!row?.grades.includes(Number(box.value));
  for(const box of checks('subjects'))box.checked=!!row?.subjects.includes(box.value);
  syncAll();program();dialog.showModal();dialog.scrollTop=0;ui('name').focus();
 }
 for(const role of ['student','teacher'])$('add-'+role).onclick=()=>edit(role);
 ui('close').onclick=dismiss;
 dialog.oncancel=e=>{e.preventDefault();if(!saving)dismiss()};
 function action(label,handler,cls='secondary'){
  const b=el('button',label,cls);b.type='button';b.onclick=handler;return b;
 }
 function card(row){
  const node=el('article','','card'),bar=el('div','','plan-bar');
  node.append(el('span',(row.kind==='teacher'?'Teacher':'Student')+' · '+row.id.slice(0,6),'plan-tag'),
   el('strong',row.label),el('div',row.boards.map(CCAdmission.boardName).join(', ')),el('div',(row.grades.length===1?'Class ':'Classes ')+row.grades.join(', ')),
   el('div',row.subjects.length===10?'All 10 subjects':row.subjects.join(', ')));
  if(!row.archived&&subjects().length===10)bar.append(action('Edit',()=>edit(row.kind,row)));
  const verb=row.archived?'Restore':'Archive';
  bar.append(action(verb,()=>{
   if(!saving&&confirm(verb+' '+row.label+' on the managed roster?'))save({...row,archived:!row.archived},false);
  },row.archived?'secondary':'danger'));
  node.append(bar);return node;
 }
 async function refresh(note=''){
  const token=++epoch;
  list.replaceChildren();ui('pages').hidden=true;status.textContent='Loading roster…';
  try{
   const {data,error:problem}=await c.rpc('cc_managed_directory',{
    p_board:ui('filter-board').value||null,p_kind:ui('kind').value,p_search:ui('search').value.trim(),p_archived:ui('state').value==='archived',
    p_grade:null,p_subject:null,p_offset:offset
   });
   if(token!==epoch)return;
   if(problem||!Array.isArray(data?.people))throw Error();
   if(!data.people.length&&offset){offset=0;return refresh(note)}
   const range=data.total>20?' · '+(offset+1)+'–'+(offset+data.people.length)+' of '+data.total:'';
   status.textContent=note+(data.total?count(data.teachers,'teacher')+' · '+count(data.students,'student')+range:'No matching records.');
   list.replaceChildren(...data.people.map(card));
   ui('back').disabled=!offset;ui('next').disabled=offset+20>=data.total;
   ui('pages').hidden=data.total<=20;
  }catch{if(token===epoch)status.textContent=note+'Roster unavailable. Refresh to retry.'}
 }
 async function save(row,inForm){
  const token=++epoch;
  lock(true);const target=inForm?error:status;target.textContent='Saving…';
  try{
   const {data,error:problem}=await c.rpc('cc_save_managed',{
    p_id:row.id||null,p_revision:row.revision||null,p_kind:row.kind,p_label:row.label,
    p_boards:row.boards,p_grades:row.grades,p_subjects:row.subjects,p_archived:row.archived
   });
   if(token!==epoch)return;
   if(problem||!data)throw problem||Error();
   dismiss();lock(false);
   if(!row.id){filters.reset();offset=0}
   await refresh((inForm?'Saved':row.archived?'Archived':'Restored')+' · '+row.label+'. ');
  }catch(e){
   if(token!==epoch)return;
   lock(false);
   target.textContent=({23505:'Already enrolled. For a different person with the same name, add a distinguishing initial.',
    P3201:'No seats left. Check Admissions and the student limit.',
    23503:'Reassign active or upcoming classes before changing this teacher.',
    40001:'This record changed. Close and refresh before trying again.',
    '42501':'Administrator access required.'})[e?.code]||'Could not confirm the change. Refresh the roster before retrying.';
   if(inForm)error.scrollIntoView({block:'center'});
  }
 }
 form.onsubmit=e=>{
  e.preventDefault();if(!current||saving)return;
  const label=ui('name').value.trim(),grades=current.kind==='teacher'?selected('grades').map(Number):[Number(ui('grade').value)];
  const boards=current.kind==='teacher'?selected('boards'):[ui('school').value];
  const choices=selected('subjects');
  if(!label||!boards[0]||!grades.length||!choices.length||!grades[0]){
   error.textContent='Enter a name and choose at least one board, class and subject.';error.scrollIntoView({block:'center'});return;
  }
  save({...current,boards,label,grades,subjects:choices,archived:false},true);
 };
 filters.onsubmit=e=>{e.preventDefault();offset=0;refresh()};
 ui('filter-board').onchange=ui('kind').onchange=ui('state').onchange=()=>{offset=0;refresh()};
 ui('back').onclick=()=>{offset=Math.max(0,offset-20);refresh()};
 ui('next').onclick=()=>{offset+=20;refresh()};
 function open(){
  for(const box of checks('subjects'))box.parentElement.remove();
  const names=subjects();
  for(const name of names)choice('subjects',name,name);
  $('add-student').disabled=$('add-teacher').disabled=names.length!==10;
  refresh(names.length===10?'':'Subject list unavailable. Refresh to add people. ');
 }
 return {open,clear};
};
