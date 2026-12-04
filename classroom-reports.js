'use strict';
window.CCReports=(()=>{
function model({assignments,submissions,grading,topics,sid=null,members=[]}){
const ids=new Set(assignments.map(a=>a.id)),students=new Set(sid?[sid]:members.map(m=>m.student_id));
const ss=submissions.filter(s=>ids.has(s.assignment_id)&&students.has(s.student_id));
const gs=grading.grades.filter(g=>g.published===true&&ids.has(g.assignment_id)&&students.has(g.student_id)&&Number(grading.max.get(g.assignment_id))>0);
const total=rows=>rows.reduce((o,g)=>({earned:o.earned+Number(g.marks),possible:o.possible+Number(grading.max.get(g.assignment_id))}),{earned:0,possible:0});
const rows=[...assignments].reverse().map(a=>{const grades=gs.filter(g=>g.assignment_id===a.id),submitted=ss.filter(s=>s.assignment_id===a.id).length;return {title:a.title,topic:topics?.get(a.id)||'',submitted,graded:grades.length,max:grading.max.get(a.id),...total(grades),feedback:sid?grades[0]?.feedback||'':''}});
return {rows,...total(gs),submitted:ss.length,graded:gs.length,expected:assignments.length*students.size,students:students.size};
}
const pct=(e,p)=>p?100*e/p:null;
const fmt=n=>Number(n.toFixed(2)).toString();
const percent=(e,p)=>p?pct(e,p).toFixed(1)+'%':'Not graded';
function render({box,c,assignments,submissions,members,grading,topics,owner,id,el}){
if(!grading)return;
const sec=el('section');sec.className='cc-class-item cc-report-controls';sec.append(el('h3','Professional assessment reports'),el('p','Print or save an A4 CompChemie report as PDF. Only published grades are included.'));
let picker=null;
if(owner){const label=el('label','Choose report'),s=el('select');s.add(new Option('Classroom performance summary','class'));for(const m of members)s.add(new Option('Student '+m.student_id,'student:'+m.student_id));label.append(s);sec.append(label);picker=s}
const b=el('button','Preview report / Save PDF');b.type='button';sec.append(b);
b.onclick=()=>{const sid=owner?(picker.value==='class'?null:picker.value.slice(8)):id;if(owner&&sid&&!members.some(m=>m.student_id===sid))return;const data=model({assignments,submissions,grading,topics,sid,members});preview({c,data,sid,el})};
box.append(sec)
}
function close(){const p=document.getElementById('cc-report-preview');if(p)p.remove();document.body.classList.remove('cc-report-open')}
function preview({c,data,sid,el}){
close();const overlay=el('div');overlay.id='cc-report-preview';overlay.setAttribute('role','dialog');overlay.setAttribute('aria-label','Assessment report preview');
const toolbar=el('div');toolbar.className='cc-report-toolbar';const back=el('button','Close preview'),print=el('button','Print / Save as PDF');back.type=print.type='button';back.onclick=close;print.onclick=()=>window.print();toolbar.append(back,print);overlay.append(toolbar);
const paper=el('article');paper.className='cc-report-paper';const head=el('header');head.className='cc-report-head';head.append(el('div','COMPCHEMIE  /  CLASSROOM STUDIO'),el('h1',sid?'Student Assessment Report':'Classroom Performance Summary'),el('p',c.title));paper.append(head);
const meta=el('div');meta.className='cc-report-meta';meta.append(el('p','Generated: '+new Date().toLocaleString()),el('p','Classroom ID: '+c.id.slice(0,8)),el('p',sid?'Student account ID: '+sid:'Current enrolment: '+data.students));paper.append(meta);
const metrics=el('div');metrics.className='cc-report-metrics';for(const [label,value] of [['Published marks',data.possible?fmt(data.earned)+' / '+fmt(data.possible):'Not graded'],['Weighted percentage',percent(data.earned,data.possible)],['Submissions',data.submitted+' / '+data.expected],['Published grades',String(data.graded)]]){const m=el('div');m.append(el('small',label),el('strong',value));metrics.append(m)}paper.append(metrics);
paper.append(el('h2','Assignment assessment'));
const table=el('table'),thead=el('thead'),tr=el('tr');for(const h of ['Assignment / topic',sid?'Status':'Submitted / graded','Published marks','Percentage'])tr.append(el('th',h));thead.append(tr);table.append(thead);const tbody=el('tbody');for(const r of data.rows){const row=el('tr');const name=el('td',r.title);if(r.topic)name.append(el('small',r.topic));const status=sid?(r.graded?'Graded':r.submitted?'Submitted':'Not submitted'):r.submitted+' / '+r.graded;row.append(name,el('td',status),el('td',r.possible?fmt(r.earned)+' / '+fmt(r.possible):'—'),el('td',percent(r.earned,r.possible)));tbody.append(row)}table.append(tbody);paper.append(table);if(!data.rows.length)paper.append(el('p','No assignments published.'));
paper.append(el('h2','Performance by assignment'));for(const r of data.rows){if(!r.possible)continue;const item=el('div');item.className='cc-report-bar';item.append(el('span',r.title),el('strong',percent(r.earned,r.possible)));const track=el('div');track.className='cc-report-track';const fill=el('div');fill.style.width=Math.max(0,Math.min(100,pct(r.earned,r.possible)))+'%';track.append(fill);item.append(track);paper.append(item)}if(!data.graded)paper.append(el('p','No published grades are available for a performance chart.'));
if(sid){paper.append(el('h2','Published teacher feedback'));const notes=data.rows.filter(r=>r.feedback);if(!notes.length)paper.append(el('p','No published written feedback yet.'));for(const r of notes){const n=el('div');n.className='cc-report-feedback';n.append(el('strong',r.title),el('p',r.feedback));paper.append(n)}}
const foot=el('footer');foot.append(el('p','Assessment snapshot • Published grades only. Missing submissions and pending grades are excluded from weighted percentages. No automatic grade classification or official board certification.'),el('p','Confidential academic record • Share only with authorised recipients.'));paper.append(foot);overlay.append(paper);document.body.append(overlay);document.body.classList.add('cc-report-open');back.focus();
}
return {model,render,close};
})();
