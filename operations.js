'use strict';
// Personal data is kept only in the current authorised view.
window.CCOperations=(()=>{
 const make=(tag,text='',css='')=>{
  const node=document.createElement(tag);node.textContent=text;if(css)node.className=css;return node;
 };
 const button=(text,action)=>{const b=make('button',text);b.type='button';b.onclick=action;return b};
 const stamp=x=>new Date(x).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'})+' IST';
 const day=()=>new Date(Date.now()+19800000).toISOString().slice(0,10);
 const course=x=>[CCAdmission.boardName(x.board),x.grade?'Class '+x.grade:'',x.topic].filter(Boolean).join(' · ');
 const present={present:'Present',absent:'Absent',excused:'Excused'};
 const rpc=async(c,name,args)=>{const {data,error}=await c.rpc(name,args);if(error)throw error;return data};
 function disclosure(title){
  const el=make('details');el.append(make('summary',title));return el;
 }
 function field(label,control){const el=make('label',label);el.append(control);return el}
 function bindJoin(client,link,session){
  if(!session.id)return;
  const note=make('small','','ops-checkin');note.setAttribute('role','status');link.after(note);
  function hint(){
   const ms=Date.parse(session.starts)-Date.now();
   note.textContent=ms<=600000?'Opening Meet records a check-in. Attendance requires confirmation.':'Check-in starts 10 minutes before class.';
  }
  hint();
  async function record(e){
   if(e.type==='auxclick'&&e.button!==1)return;
   const ms=Date.parse(session.starts)-Date.now();
   if(ms>600000||ms<=-session.minutes*60000){note.textContent='Check-in is available from 10 minutes before class until it ends.';return}
   try{
    const at=await rpc(client,'cc_class_checkin',{p_slot:session.id});
    if(!at)throw Error();
    if(note.isConnected)note.textContent='Checked in · '+stamp(at)+'. Attendance requires confirmation.';
   }catch{if(note.isConnected)note.textContent='Check-in could not be recorded. Tell your teacher.'}
  }
  link.addEventListener('click',record);link.addEventListener('auxclick',record);
 }
 function centre(c,root){
  let version=0,timer,mode,loading=false;
  const panel=make('div','','ops-panel'),alerts=make('div','','ops-alerts'),history=make('div'),receipts=make('div');
  const tools=make('div','','ops-tools');
  function clear(){
   clearInterval(timer);version++;loading=false;mode=null;root.hidden=true;
   for(const area of [alerts,history,receipts,tools,panel,root])area.replaceChildren();
  }
  function calendar(){
   const box=disclosure('Teacher availability'),date=make('input'),select=make('select'),grid=make('div','','ops-grid');
   let seq=0;date.type='date';date.value=day();
   const bar=make('div','','ops-bar'),status=make('p');status.setAttribute('role','status');
   bar.append(field('Week containing',date),field('Teacher',select),button('Refresh availability',()=>load()));
   box.append(bar,make('p','Weekdays · 5–9 PM IST. Select a free hour to block it or a blocked hour to reopen it. Arrange cover before blocking a booked hour.'),status,grid);
   async function load(){
    const token=++seq;grid.replaceChildren();status.textContent='Checking availability…';
    if(!date.value){status.textContent='Choose a date.';return}
    try{
     const data=await rpc(c,'cc_availability',{p_date:date.value,p_teacher:select.value||null});
     if(token!==seq||!box.isConnected)return;
     if(!Array.isArray(data?.people)||data.slots?.length!==20)throw Error();
     select.replaceChildren(...data.people.map(t=>new Option(t.label,t.id)));
     if(!data.teacher){status.textContent='No active teachers. Add a managed teacher or approve a teacher first.';return}
     select.value=data.teacher;
     status.textContent='Week of '+data.monday+' · '+data.slots.filter(s=>s.busy).length+' booked · '+data.slots.filter(s=>s.blocked).length+' blocked';
     for(const slot of data.slots){
      const time=stamp(slot.starts),state=slot.busy|| (slot.blocked?'Blocked':'Free');
      const b=button('',async()=>{
       if(token!==seq||!confirm((slot.blocked?'Reopen':'Block')+' '+time+' for '+select.selectedOptions[0].text+'?'))return;
       bar.inert=grid.inert=true;
       try{
        await rpc(c,'cc_set_availability',{p_teacher:data.teacher,p_starts:slot.starts,p_block:!slot.blocked});
        if(box.isConnected&&token===seq)await load();
       }catch{status.textContent='Could not change this hour. Refresh and check current bookings.'}
       finally{bar.inert=grid.inert=false}
      });
      b.append(make('small',time),make('strong',state));
      b.className=slot.busy?'ops-busy':slot.blocked?'ops-blocked':'ops-free';
      b.disabled=!!slot.busy||Date.parse(slot.starts)<=Date.now();
      grid.append(b);
     }
    }catch{if(token===seq)status.textContent='Calendar unavailable. Refresh to retry.'}
   }
   date.onchange=select.onchange=()=>load();
   box.ontoggle=()=>{if(box.open)load();else{seq++;grid.replaceChildren();select.replaceChildren()}};
   return box;
  }
  function register(){
   const box=disclosure('Student attendance'),date=make('input'),list=make('div'),roster=make('div'),bar=make('div','','ops-bar');
   let seq=0;
   date.type='date';date.value=day();
   bar.append(field('Class date · IST',date),button('Refresh register',load));
   box.append(bar,make('p','Check-ins record a Meet link opening. Confirm attendance separately. Mark absences only after class ends.'),list,roster);
   async function load(){
    const token=++seq;roster.replaceChildren();list.textContent='Loading classes…';
    try{
     const rows=await rpc(c,'cc_register_dates',{p_day:date.value});
     if(token!==seq||!box.isConnected)return;
     if(!Array.isArray(rows))throw Error();
     list.textContent=rows.length?'':'No assigned classes on this date.';
     for(const row of rows){
      const b=button(course(row)+' · '+stamp(row.starts)+' · '+row.checked+' checked in · '+row.marked+'/'+row.total+' marked',()=>read(row));
      row.markButton=b;b.className='ops-session';list.append(b);
     }
    }catch{if(token===seq)list.textContent='Could not load classes. Choose a date and retry.'}
   }
   async function read(row){
    const token=++seq;roster.textContent='Checking register…';
    try{
     const people=await rpc(c,'cc_register',{p_slot:row.slot});
     if(token!==seq||!box.isConnected)return;
     if(!Array.isArray(people))throw Error();
     const title=make('h4',course(row)+' · '+stamp(row.starts));title.tabIndex=-1;
     roster.replaceChildren(title);title.focus();
     if(!people.length)roster.append(make('p','No enrolled students for this class.'));
     for(const p of people){
      const line=make('div','','ops-entry'),msg=make('p',present[p.verdict]||'Unconfirmed'),actions=make('div','','ops-bar');
      msg.setAttribute('role','status');
      line.append(make('strong',p.label+' · '+p.person.slice(0,6)),make('small',p.managed?'Managed student':p.checkin?'Checked in '+stamp(p.checkin):'No check-in recorded'),msg,actions);
      for(const [value,label] of Object.entries(present)){
       const b=button(label,async()=>{
        if(token!==seq||!confirm('Mark '+p.label+' as '+label.toLowerCase()+' for '+course(row)+'?'))return;
        actions.inert=true;
        try{
         const revision=await rpc(c,'cc_mark_student',{p_slot:row.slot,p_person:p.person,p_revision:p.revision,p_verdict:value});
         if(!revision)throw Error();
         if(token!==seq||!line.isConnected)return;
         p.revision=revision;p.verdict=value;msg.textContent=label+' · Saved';
         for(const el of actions.children)el.setAttribute('aria-pressed',String(el===b));
         const count=people.filter(u=>u.verdict).length;
         title.textContent=course(row)+' · '+stamp(row.starts)+' · '+count+'/'+people.length+' marked';
         row.markButton.textContent=course(row)+' · '+stamp(row.starts)+' · '+row.checked+' checked in · '+count+'/'+people.length+' marked';
        }catch{msg.textContent='Not saved. Refresh and check the register.'}
        finally{actions.inert=false}
       });
       b.disabled=Date.parse(row.starts)+(value==='absent'?row.minutes*60000:0)>Date.now();
       b.setAttribute('aria-pressed',String(p.verdict===value));actions.append(b);
      }
      roster.append(line);
     }
    }catch{if(token===seq)roster.textContent='Register unavailable. Refresh to retry.'}
   }
   date.onchange=load;box.ontoggle=()=>{if(box.open)load();else{seq++;list.replaceChildren();roster.replaceChildren()}};
   return box;
  }
  function draw(data){
   if(!Array.isArray(data?.events)||!Array.isArray(data.receipts)||!Array.isArray(data.terms))throw Error();
   alerts.replaceChildren();
   const now=Date.now(),add=text=>alerts.append(make('p',text));
   for(const t of data.terms){
    if(!t.expires_at)continue;
    const ms=Date.parse(t.expires_at)-now;
    if(ms>7*86400000)continue;
    const label=t.track==='teacher'?'Teacher plan':course({board:t.board,grade:t.track});
    const p=make('p',label+(ms>0?' expires ':' expired ')+stamp(t.expires_at)+' · ');
    const a=make('a','Review renewal');a.href=t.kind==='exam'?'./account.html#entrance':t.track==='teacher'?'./account.html?role=teacher#renew':'./account.html#renew';p.append(a);alerts.append(p);
   }
   for(const x of [...data.events].reverse()){
    const ms=Date.parse(x.starts)-now,text=course(x)+' · '+stamp(x.starts);
    if(x.cancelled_at)add('Cancelled · '+text);
    else if(ms+x.minutes*60000>0)add((ms<=0?'In progress':ms<=3600000?'Starts within an hour':'Next 24 hours')+' · '+text+(x.substitute?' · Substitute teacher':''));
    else if(x.verdict==='absent'&&ms>=-7*86400000)add('Marked absent · '+text);
   }
   if(mode==='dashboard'){root.hidden=!alerts.childElementCount;return}
   if(!alerts.childElementCount)add('No new alerts. Reminders appear here within 24 hours of class.');
   const past=disclosure('My attendance · Last 30 days');
   for(const x of data.events.filter(x=>!x.cancelled_at&&Date.parse(x.starts)<=now)){
    past.append(make('p',course(x)+' · '+stamp(x.starts)+' · '+(present[x.verdict]||'Unconfirmed')+(x.checked_in?' · Checked in '+stamp(x.checked_in):'')));
   }
   if(past.childElementCount===1)past.append(make('p','No recent classes.'));
   if(mode==='student'){past.open=!!history.firstChild?.open;history.replaceChildren(past)}
   const payments=disclosure('Payment receipts ('+data.receipts.length+')');
   for(const r of data.receipts){
    const card=make('div','','ops-entry'),plan={month:'Monthly',year:'Annual',teacher:'Teacher · Annual',all:'All subjects · Monthly',neet:'NEET · Monthly',jee:'JEE · Monthly'}[r.plan];
    card.append(make('strong','CompChemie · Receipt #'+r.id+' · ₹'+Number(r.amount).toLocaleString('en-IN')),
     make('p',[plan,r.renewal?'Renewal':'',CCAdmission.boardName(r.board),r.track==='teacher'?'':'Class '+r.track,r.subject].filter(Boolean).join(' · ')),
     make('small','Payment verified · '+stamp(r.verified_at)));payments.append(card);
   }
   if(!data.receipts.length)payments.append(make('p','No verified payments on record.'));
   payments.open=!!receipts.firstChild?.open;receipts.replaceChildren(payments);
  }
  async function refresh(){
   if(!mode||loading||mode==='admin')return;
   const token=version;loading=true;
   try{const data=await rpc(c,'cc_my_operations');if(token===version)draw(data)}
   catch{if(token===version){history.replaceChildren();receipts.replaceChildren();alerts.textContent='Alerts unavailable. Please refresh.';root.hidden=mode==='dashboard'}}
   finally{if(token===version)loading=false}
  }
  function open(role){
   if(mode===role){refresh();return}
   clear();mode=role;root.hidden=false;
   panel.append(make('h3',role==='admin'?'Academic operations':'Class alerts'));
   if(role!=='admin')panel.append(alerts);
   if(role==='teacher'||role==='admin'){tools.append(calendar(),register());panel.append(tools)}
   if(role!=='admin'&&role!=='dashboard')panel.append(history,receipts,button('Refresh alerts',refresh));
   root.append(panel);refresh();
   if(role!=='admin')timer=setInterval(()=>{if(!document.hidden)refresh()},60000);
  }
  window.addEventListener('pagehide',clear);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
  return {open,clear,refresh};
 }
 return {centre,bindJoin};
})();
