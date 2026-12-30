'use strict';
window.CCAnalytics={
async page(build){let all=[];for(let start=0;;start+=200){const r=await build().range(start,start+199);if(r.error)throw r.error;all.push(...r.data);if(r.data.length<200)return all}},
async management(db){const r=await db.rpc('cc_class_management');if(r.error){if(['PGRST202','42883'].includes(r.error.code))return null;throw r.error}return new Map(r.data.map(x=>[x.class_id,x]))},
async topics(db,cid){try{const rows=await this.page(()=>db.from('cc_assignments').select('id,topic').eq('class_id',cid).order('id'));return new Map(rows.map(x=>[x.id,x.topic]))}catch(e){if(['42703','PGRST204'].includes(e.code))return null;throw e}},
render({box,assignments,submissions,members,grading,topics,owner,el}){
if(!grading)return;const root=el('section');root.className='cc-class-item cc-analytics';root.append(el('h3',owner?'Classroom performance analytics':'My performance analytics'));
const published=grading.grades.filter(g=>g.published&&Number(grading.max.get(g.assignment_id))>0);
const percent=gs=>{let n=0,d=0;for(const g of gs){n+=Number(g.marks);d+=Number(grading.max.get(g.assignment_id))}return d?100*n/d:null};
const fmt=v=>v===null?'No published grades':v.toFixed(1)+'%';
function bar(parent,label,v,detail){const row=el('div');row.className='cc-analytics-row';row.append(el('strong',label),el('p',fmt(v)+' · '+detail));if(v!==null){const p=el('progress');p.max=100;p.value=Math.max(0,Math.min(100,v));p.setAttribute('aria-label',label+' percentage');row.append(p)}parent.append(row)}
const expected=assignments.length*(owner?members.length:1);
root.append(el('p','Submissions: '+submissions.length+'/'+expected+' · Published grades: '+published.length),el('p','Overall weighted marks: '+fmt(percent(published))),el('small','Published grades only. Pending grades and missing submissions do not count toward marks averages. Submission totals use current enrolment and released assignments only.'));
root.append(el('h4','Assignment-wise performance'));for(const a of [...assignments].reverse()){const gs=published.filter(g=>g.assignment_id===a.id),ss=submissions.filter(s=>s.assignment_id===a.id);bar(root,a.title,percent(gs),ss.length+'/'+(owner?members.length:1)+' submitted; '+gs.length+' graded')}
if(owner){root.append(el('h4','Individual student progress'));for(const m of members){const gs=published.filter(g=>g.student_id===m.student_id),ss=submissions.filter(s=>s.student_id===m.student_id);bar(root,'Student '+m.student_id,percent(gs),ss.length+'/'+assignments.length+' submitted; '+gs.length+' graded')}}
const grouped=new Map();for(const g of published){const t=topics?.get(g.assignment_id);if(!t)continue;const key=t.trim().toLowerCase();if(!grouped.has(key))grouped.set(key,{label:t,grades:[]});grouped.get(key).grades.push(g)}
root.append(el('h4','Topic performance'));if(!grouped.size)root.append(el('p','No published grades on topic-labelled assignments yet.'));else for(const x of [...grouped.values()].sort((a,b)=>percent(a.grades)-percent(b.grades)))bar(root,x.label,percent(x.grades),x.grades.length+' published grades');
root.append(el('small','Topic labels are teacher-entered; low observed marks suggest revision, not a diagnosis.'));box.append(root)
},
controls({box,c,db,el,button,field,submit,check,say,refresh,assignments,members}){
const section=el('section');section.className='cc-class-item';section.append(el('h3','Manage classroom'),el('p','Created: '+new Date(c.created_at).toLocaleString()),el('p',members.length+' students · '+assignments.length+' assignments'));
const f=el('form'),name=field(f,'Rename classroom','input',80);name.value=c.title;submit(f,'Save new name',async()=>{check(await db.rpc('cc_rename_class',{cid:c.id,new_title:name.value.trim()}));await refresh();say('Classroom renamed.')});section.append(f);
if(!assignments.length&&!members.length){const d=el('form'),confirmation=field(d,'Type the exact classroom name to delete this empty classroom','input',80);submit(d,'Delete empty classroom',async()=>{if(confirmation.value!==c.title)throw Error('Classroom name does not match.');if(!confirm('Permanently delete this empty classroom and invalidate its invitation?'))return;check(await db.rpc('cc_delete_empty_class',{cid:c.id,confirmation:confirmation.value}));await refresh();say('Empty classroom deleted.')});section.append(d)}else section.append(el('p','Deletion is disabled because this classroom contains students or assignments.'));box.append(section)
},
topicControl({card,a,topics,db,field,submit,el,check,refresh,say}){const f=el('form'),t=field(f,'Topic label (optional)','input',100);t.required=false;t.value=topics.get(a.id)||'';submit(f,'Save topic',async()=>{check(await db.rpc('cc_set_assignment_topic',{aid:a.id,label:t.value.trim()}));await refresh();say('Topic saved.')});card.append(f)}
};
