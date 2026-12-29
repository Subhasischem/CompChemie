'use strict';
window.CCClassExams=(()=>{
let timer=null,active=null;
function close(){clearInterval(timer);timer=null;active=null;document.getElementById('cc-exam-overlay')?.remove()}
async function load(db,cid){const r=await db.rpc('cc_exam_list',{cid});if(r.error){if(['PGRST202','42883'].includes(r.error.code))return null;throw r.error}return new Map(r.data.map(e=>[e.assignment_id,e]))}
function creator({box,c,db,el,field,submit,check,refresh,say}){
const sec=el('section');sec.className='cc-class-item';sec.append(el('h3','Integrated examinations'),el('p','Create an original single-answer MCQ test. Answer keys are stored server-side. Public practice-bank keys are not suitable for secure assessments.'));
const f=el('form'),title=field(f,'Exam title','input',100),topic=field(f,'Topic (optional)','input',100);topic.required=false;
const opens=field(f,'Opens (local time)','input',0,'datetime-local'),closes=field(f,'Closes (local time)','input',0,'datetime-local');
const local=d=>new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);opens.value=local(new Date());closes.value=local(new Date(Date.now()+86400000));
const number=(label,min,max,step,value)=>{const n=field(f,label,'input',0,'number');n.min=min;n.max=max;n.step=step;n.value=value;return n};
const duration=number('Duration (minutes)',1,180,1,30),reward=number('Correct answer marks',1,10,1,4),penalty=number('Wrong answer deduction',0,10,.01,1);
const q=field(f,'Questions: one line per MCQ','textarea',200000);q.placeholder='Question | Option A | Option B | Option C | Option D | A';sec.append(f);f.append(el('p','Use six pipe-separated fields per line, ending in A, B, C or D. Up to 50 questions. Blank answers score zero; total report score is floored at zero.'));
const sample=el('button','Insert sample questions');sample.type='button';sample.onclick=()=>{q.value='What is the molarity of 0.5 mol solute in 1 L solution? | 0.1 M | 0.5 M | 1 M | 2 M | B\nWhich molecule is trigonal planar? | NH3 | H2O | BF3 | CH4 | C'};f.append(sample);
submit(f,'Publish timed examination',async()=>{const items=q.value.split(/\r?\n/).filter(x=>x.trim()).map((line,i)=>{const parts=line.split('|').map(x=>x.trim());if(parts.length!==6||parts.some(x=>!x)||!/^[A-D]$/i.test(parts[5]))throw Error('Invalid question on line '+(i+1));return {prompt:parts[0],options:parts.slice(1,5),correct:parts[5].toUpperCase().charCodeAt(0)-65}});if(!confirm('Publish this exam? Questions and marking scheme cannot be changed afterwards.'))return;check(await db.rpc('cc_create_exam',{cid:c.id,exam_title:title.value.trim(),topic_label:topic.value.trim(),start_at:new Date(opens.value).toISOString(),end_at:new Date(closes.value).toISOString(),duration:Number(duration.value),positive:Number(reward.value),negative:Number(penalty.value),items}));await refresh();say('Examination published.')});box.append(sec)
}
function card({card,a,e,owner,ss,members,grading,db,el,button,check,refresh,say}){
card.append(el('p','Timed MCQ · '+e.question_count+' questions · '+e.minutes+' minutes · +'+e.reward+' / −'+e.penalty),el('p','Opens: '+new Date(e.opens_at).toLocaleString()),el('p','Closes: '+new Date(e.closes_at).toLocaleString()));
if(owner){card.append(el('p',ss.length+'/'+members.length+' submitted. Automatic grades are saved as drafts. Use the grading controls below to publish.'));return}
if(e.finished||ss.length){card.append(el('p','Examination submitted.'));return}
card.append(button(e.started_at?'Resume / finalize examination':'Start examination',async()=>{if(!e.started_at&&!confirm('Start your single timed attempt? The timer continues even if you leave.'))return;const data=check(await db.rpc('cc_exam_start',{aid:a.id}));attempt({a,data,db,el,check,refresh,say})}))
}
function attempt({a,data,db,el,check,refresh,say}){
close();const overlay=el('section');overlay.id='cc-exam-overlay';overlay.className='cc-class-item';document.body.append(overlay);const token={};active=token;
const heading=el('h2',a.title),clock=el('p'),status=el('p','Answers are saved to the server.');status.setAttribute('role','status');overlay.append(heading,clock,status);
const end=Date.parse(data.ends_at),offset=Date.parse(data.server_now)-Date.now();let pending=Promise.resolve(),failed=false,finishing=false;const inputs=[];
const remaining=()=>Math.max(0,end-(Date.now()+offset));
async function finish(auto=false){if(finishing||active!==token)return;finishing=true;inputs.forEach(x=>x.disabled=true);try{await pending;if(active!==token)return;if(failed&&!auto){if(!confirm('Some answers failed to save. Submit only server-saved answers?')){finishing=false;inputs.forEach(x=>x.disabled=remaining()<=0);return}}check(await db.rpc('cc_exam_finish',{aid:a.id}));if(active!==token)return;close();await refresh();say('Examination submitted; result awaits teacher publication.')}catch(e){if(active===token){status.textContent=e.message||'Submission failed. Reconnect and retry.';finishing=false}}}
data.questions.forEach((q,i)=>{const group=el('fieldset');group.append(el('legend',(i+1)+'. '+q.prompt));const radios=[];q.options.forEach((option,j)=>{const l=el('label'),r=el('input');r.type='radio';r.name='cc-exam-'+i;r.checked=data.answers?.[i]===j;r.onchange=()=>save(i,j);radios.push(r);inputs.push(r);l.append(r,document.createTextNode(' '+String.fromCharCode(65+j)+'. '+option));group.append(l)});const clear=el('button','Clear answer');clear.type='button';clear.onclick=()=>{radios.forEach(r=>r.checked=false);save(i,null)};inputs.push(clear);group.append(clear);overlay.append(group)});
function save(idx,choice){if(remaining()<=0||finishing)return;status.textContent='Saving…';pending=pending.then(async()=>{if(active!==token)return;try{check(await db.rpc('cc_exam_save',{aid:a.id,idx,choice}));if(active===token)status.textContent=failed?'Saved; earlier save failed. Reopen to verify.':'Saved to server.'}catch(e){failed=true;if(active===token)status.textContent='Save failed: '+e.message}})}
const done=el('button','Submit examination'),leave=el('button','Close / resume later');done.type=leave.type='button';done.onclick=()=>{if(confirm('Submit final attempt?'))finish()};leave.onclick=()=>{if(confirm('Close exam? Timer continues.')){close();say('Resume from the examination card.')}};overlay.prepend(leave);overlay.append(done);
function tick(){const s=Math.ceil(remaining()/1000);clock.textContent='Remaining: '+Math.floor(s/60)+':'+String(s%60).padStart(2,'0');if(s===0){clearInterval(timer);inputs.forEach(x=>x.disabled=true);finish(true)}}timer=setInterval(tick,500);tick();overlay.scrollIntoView({block:'start'})
}
return {load,creator,card,close};
})();
