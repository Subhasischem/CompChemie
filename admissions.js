'use strict';
window.CCAdmission=(()=>{
 const boards={wb:'West Bengal',cb:'CBSE',ic:'ICSE / ISC'};
 const exam=code=>/^(neet|jee)-(wb|cb|ic)$/.test(code);
 const boardName=code=>exam(code)?code.split('-')[0].toUpperCase()+' · '+boards[code.slice(-2)]:Object.hasOwn(boards,code)?boards[code]:'';
 const examSubjects=group=>['Physics','Chemistry',group.startsWith('neet-')?'Biology':'Mathematics'];
 function addExams(select){
  for(const id of ['neet','jee']){
   const group=document.createElement('optgroup');group.label=id.toUpperCase()+' · Classes 11–12';
   for(const code of Object.keys(boards)){
    const key=id+'-'+code;group.append(new Option(boardName(key),key));
   }
   select.append(group);
  }
 }
 function limitGrades(select,code){
  for(const opt of select.options)opt.disabled=exam(code)&&!!opt.value&&Number(opt.value)<11;
  if(select.selectedOptions[0]?.disabled)select.value='';
 }
 const labels={conflict:'Timetable conflict',available:'Available',soon:'Starting soon',full:'Full',unavailable:'Unavailable'};
 const names=['English','Bengali','Mathematics','Physics','Chemistry','Biology','Hindi','History','Geography','Computer'];
 const stamp=value=>new Date(value).toLocaleString('en-IN',{weekday:'short',day:'numeric',month:'short',hour:'numeric',minute:'2-digit',timeZone:'Asia/Kolkata'})+' IST';
 function part(tag,text,css){
  const n=document.createElement(tag);n.textContent=text;if(css)n.className=css;return n;
 }
 async function read(c,grade,board,person=null){
  const {data,error}=await c.rpc('cc_admissions',{p_board:board,p_grade:grade,p_person:person});
  if(error||!boardName(board)||data?.board!==board||data?.grade!==grade||!Array.isArray(data.rows)||data.rows.length!==10||
   !names.every(n=>data.rows.some(r=>r.subject===n))||
   data.rows.some(r=>!Object.hasOwn(labels,r.state)||r.state==='available'&&!(Date.parse(r.starts)>Date.now())))throw Error();
  return data;
 }
 function summary(rows,subject){
  if(subject)return rows.find(r=>r.subject===subject)?.state||'unavailable';
  return ['conflict','unavailable','full','soon','available'].find(s=>rows.some(r=>r.state===s));
 }
 const badge=s=>part('span',labels[s],'admit-tag '+s);
 function showRows(node,rows){
  node.replaceChildren();
  for(const r of rows){
   const li=part('li','');
   li.append(part('strong',r.subject),badge(r.state));
   if(r.state==='available')li.append(part('small',stamp(r.starts)));
   node.append(li);
  }
 }
 function landing(c,$){
  const board=$('availability-board'),grade=$('availability-grade'),items=$('availability-items'),note=$('availability-note');
  let epoch=0;
  async function refresh(){
   const token=++epoch;
   items.replaceChildren();note.textContent='Checking the next seven days…';
   try{
    const {rows}=await read(c,grade.value,board.value);
    if(token!==epoch)return;
    const count=rows.filter(x=>x.state==='available').length;
    note.textContent=boardName(board.value)+' · Class '+grade.value+' · '+count+' of 10 available · '+(count===10?'Bundle available':'Bundle closed');
    showRows(items,rows);
   }catch{if(token===epoch)note.textContent='Availability unavailable. Retry before paying.'}
  }
  board.onchange=grade.onchange=refresh;$('availability-check').onclick=refresh;
  refresh();
 }
 function checkout(c,$,signedIn,render,clearQR){
  const box=$('admit-options'),help=$('payment-help'),details=$('admit-detail'),action=$('admit-action'),leave=$('admit-leave');
  let token=0,timer,ending=0,recheck;
  function clear(){
   token++;clearTimeout(timer);ending=0;recheck=null;clearQR();
   box.hidden=action.hidden=leave.hidden=true;
   action.onclick=leave.onclick=null;details.textContent='';
  }
  function expire(){
   clear();help.textContent='Payment details expired. If you already paid, contact support with your reference. Otherwise check availability again.';
   box.hidden=false;
  }
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&ending&&Date.now()>=ending)expire()});
  window.addEventListener('pageshow',()=>{if(ending&&Date.now()>=ending)expire()});
  $('upi-link').addEventListener('click',e=>{if(ending&&Date.now()>=ending){e.preventDefault();expire()}});
  async function check(grade,plan,subject,board,notice=''){
   clear();const id=token;
   box.hidden=false;help.textContent='Checking live classes and seats…';
   const args={p_board:board,p_grade:grade,p_plan:plan,p_subject:subject};
   try{
    const data=await read(c,grade,board);
    if(id!==token)return;
    const state=summary(data.rows,subject),waiting=data.waiting?.includes(subject||'*');
    const target=data.rows.filter(r=>!subject||r.subject===subject);
    const missing=target.filter(r=>r.state!=='available');
    details.textContent=labels[state]+' · '+(missing.length?missing.map(r=>r.subject+' ('+labels[r.state]+')').join(', '):
     'Next class '+stamp(Math.min(...target.map(r=>Date.parse(r.starts)))));
    if(!signedIn()){
     help.textContent='Verify your email and sign in to reserve a seat or join a waiting list. Please do not pay yet.';return;
    }
    help.textContent=notice+(state==='conflict'?'This overlaps another class or reservation. Do not pay. Contact support to change your timetable.':state==='available'?'Reserve for 15 minutes before paying. A new reservation replaces your previous one.':
     waiting?'You are on the waiting list. No payment is needed.':'Payment is closed for this selection.');
    const reserve=state==='available';
    if(reserve||!waiting&&(state==='soon'||state==='full')){
     action.hidden=false;action.disabled=false;
     action.textContent=reserve?'Reserve seats & show UPI':state==='full'?'Request next batch':'Join waiting list';
     action.onclick=()=>submit(reserve?'reserve':'join');
    }
    if(waiting){leave.hidden=false;leave.disabled=false;leave.onclick=()=>submit('leave')}
    async function submit(type){
     if(id!==token||!signedIn())return;
     action.disabled=leave.disabled=true;
     help.textContent='Checking availability…';
     try{
      const {data:reply,error}=await c.rpc('cc_admission_action',{...args,p_action:type});
      if(id!==token)return;
      if(error||reply?.result!==({reserve:'reserved',join:'joined',leave:'left'})[type])throw Error();
      if(type!=='reserve'){check(grade,plan,subject,board,type==='leave'?'Request removed. ':'');return}
      ending=Date.parse(reply.expires);
      if(!(ending>Date.now())){expire();return}
      action.hidden=leave.hidden=true;
      details.textContent='Seats held until '+stamp(ending)+'. Share your payment reference promptly. Never pay twice.';
      render(grade,plan,subject,board);
      timer=setTimeout(expire,ending-Date.now());
      // Remove a stale QR after a seat switch in another tab or a schedule change.
      recheck=async()=>{
       try{
        const latest=await read(c,grade,board);
        if(id!==token)return;
        if(summary(latest.rows,subject)!=='available'||latest.hold?.subject!==(subject||'*')||
         Date.parse(latest.hold.expires)!==ending)throw Error();
       }catch{if(id===token)expire()}
      };
      poll();
     }catch{
      if(id!==token)return;
      clear();box.hidden=false;help.textContent='Could not confirm this request. Recheck availability before paying.';
     }
    }
    function poll(){setTimeout(async()=>{if(id===token&&recheck){await recheck();if(id===token)poll()}},30000)}
   }catch{if(id===token)help.textContent='Cannot verify seats. Please do not pay. Retry online.'}
  }
  return {clear,check};
 }
 return {boards,boardName,exam,examSubjects,addExams,limitGrades,read,labels,summary,badge,stamp,landing,checkout};
})();
