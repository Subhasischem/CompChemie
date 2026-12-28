'use strict';
(()=>{const $=id=>document.getElementById(id),status=$('status'),rows=$('rows');if(!window.supabase){status.textContent='Account service unavailable.';return}const c=window.supabase.createClient('https://xocwzadyaiqqoavdfwtr.supabase.co','sb_publishable_PHdWh-OsGkPZtietctKbBA_SGaXJmbi');let rev=0,offset=0,busy=false;const el=(tag,t,cls)=>{const x=document.createElement(tag);x.textContent=t;if(cls)x.className=cls;return x};
let version=0;
const roster=$('recipients'),notice=$('notice');
function invalidate(){
 version++;roster.replaceChildren();notice.textContent='';
}
$('meeting').oninput=invalidate;
$('invites').ontoggle=()=>{if(!$('invites').open)invalidate()};
async function eligible(grade){
 const {data,error}=await c.rpc('cc_class_recipients',{p_class:grade});
 if(error||!Array.isArray(data))throw new Error();
 return data;
}
$('meeting').onsubmit=async e=>{
 e.preventDefault();invalidate();
 const grade=$('grade').value,link=$('meet').value.trim(),time=new Date($('when').value+'+05:30');
 if(!/^https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/.test(link)||!(time>Date.now())){
  notice.textContent='Use a standard Google Meet link and a future date and time in India.';return;
 }
 const label=time.toLocaleString('en-IN',{dateStyle:'full',timeStyle:'short',timeZone:'Asia/Kolkata'});
 const message='CompChemie | Class '+grade+' • Weekly Chemistry class\n'+label+' IST\nJoin on Google Meet\n'+link+'\nPlease keep the link private. You can stop invitations in Account → Weekly class.';
 const ticket=version;
 notice.textContent='Checking memberships…';
 try{
  const people=await eligible(grade);
  if(ticket!==version)return;
  notice.textContent=people.length+' eligible contacts · '+label+' IST';
  for(const person of people){
   const row=el('div','','member-row'),button=el('button','Open WhatsApp draft');
   row.append(el('strong',person.email),el('p','+'+person.digits),button);roster.append(row);
   button.onclick=async()=>{
    button.disabled=true;
    try{
     const fresh=await eligible(grade);
     if(ticket!==version)return;
     if(!(time>Date.now())||!fresh.some(x=>x.user_id===person.user_id&&x.digits===person.digits)){
      invalidate();notice.textContent='Time or eligibility changed. Check the recipients again.';return;
     }
     location.assign('https://wa.me/'+person.digits+'?text='+encodeURIComponent(message));
    }catch{if(ticket===version){invalidate();notice.textContent='Unable to verify recipients. Retry online.'}}
    finally{button.disabled=false}
   };
  }
 }catch{if(ticket===version)notice.textContent='Unable to load recipients. Check administrator access.'}
};
function clear(){invalidate();rows.replaceChildren();$('members').hidden=true}async function load(){const n=++rev;clear();status.textContent='Checking administrator access…';try{const {data:s,error:e}=await c.auth.getSession();if(n!==rev)return;if(e||!s.session){status.textContent='Sign in first.';return}const list=await c.rpc('cc_study_classes');
if(list.error||!Array.isArray(list.data))throw list.error||new Error();
const {data,error}=await c.rpc('cc_paid_list',{p_offset:offset});if(n!==rev)return;if(error)throw error;for(const u of data){const d=el('div','','member-row');d.append(el('strong',u.email||'No email'),el('p',u.is_admin?'Administrator':!u.verified?'Email unverified':u.approved?(u.expires_at&&Date.parse(u.expires_at)<=Date.now()?'Expired':'Approved · '+(u.expires_at?new Date(u.expires_at).toLocaleString():'No expiry')):'Not approved'));if(!u.is_admin){const actions=el('div','','member-actions');
const grade=el('select','');
grade.setAttribute('aria-label','Paid class');
grade.add(new Option('Select class',''));
for(let i=6;i<=12;i++)grade.add(new Option('Class '+i,String(i)));
grade.add(new Option('Teacher · All classes','teacher'));
grade.value=u.paid_track||'';
const current=u.approved&&(!u.expires_at||Date.parse(u.expires_at)>Date.now());
const keep=el('button','Assign only · keep expiry'),pay=el('button','Confirm ₹99 · add one month'),annual=el('button','Confirm ₹999 · add one year'),revoke=el('button','Revoke','danger');
function check(){
 const teacher=grade.value==='teacher';
 const switching=current&&(u.paid_track==='teacher')!==teacher;
 annual.textContent=teacher?'Verify teacher · ₹999 for one year':'Confirm student ₹999 · add one year';
 keep.disabled=switching||!list.data.includes(grade.value)||!current||!u.verified||!grade.value;
 pay.disabled=switching||!list.data.includes(grade.value)||!u.verified||!grade.value;
 annual.disabled=teacher?switching||!u.verified:pay.disabled;
}
grade.onchange=check;check();
async function set(mode){
 if(busy||n!==rev)return;
 const track=grade.value;
 const action=mode==='revoke'?'Revoke access':track==='teacher'?'I verified teacher eligibility and a new ₹999 Teacher payment. Grant all classes and teaching tools for one year':(mode==='keep'?'Keep current expiry':mode==='annual'?'I verified a new ₹999 annual payment. Add one year':'I verified a new ₹99 revision payment. Add one month')+
  ' and allow only Class '+grade.value+' (replaces any previous class)';
 if(!confirm(action+' for '+u.email+'?'))return;
 busy=true;
 try{
  const {error}=mode==='revoke'?await c.rpc('cc_revoke_paid',{p_user:u.user_id}):
    mode==='annual'&&track==='teacher'?await c.rpc('cc_confirm_teacher',{p_user:u.user_id,p_teacher_verified:true}):
    mode==='annual'?await c.rpc('cc_confirm_annual',{p_user:u.user_id,p_track:track}):
    await c.rpc('cc_confirm_payment',{p_user:u.user_id,p_track:track,p_keep_expiry:mode==='keep'});
  if(error)throw error;
  await load();
 }catch{if(n===rev)status.textContent='Could not confirm the change. Refresh and check the expiry before retrying.'}
 finally{busy=false}
}
keep.onclick=()=>set('keep');pay.onclick=()=>set('pay');annual.onclick=()=>set('annual');revoke.onclick=()=>set('revoke');
actions.append(grade,keep,pay,annual,revoke);d.append(actions)}rows.append(d)}$('prev').disabled=offset===0;$('next').disabled=data.length<100;$('members').hidden=false;status.textContent='Administrator verified · '+data.length+' accounts shown. Classes ready for payment · '+(list.data.join(', ')||'None. Check the study sets and offer settings.')}catch(e){if(n===rev)status.textContent=e.code==='42501'?'Administrator access required.':e.code==='PGRST202'?'Membership migration required.':'Unable to load memberships.'}}$('refresh').onclick=load;$('prev').onclick=()=>{offset=Math.max(0,offset-100);load()};$('next').onclick=()=>{offset+=100;load()};let owner=null;c.auth.onAuthStateChange((event,session)=>{const id=session?.user?.id;if(!id||id!==owner)$('meeting').reset();owner=id;rev++;clear();offset=0;setTimeout(load,0)});load()})();