'use strict';
(()=>{const $=id=>document.getElementById(id),status=$('status'),rows=$('rows');if(!window.supabase){status.textContent='Account service unavailable.';return}const c=window.supabase.createClient('https://xocwzadyaiqqoavdfwtr.supabase.co','sb_publishable_PHdWh-OsGkPZtietctKbBA_SGaXJmbi');let rev=0,offset=0,busy=false;const el=(tag,t,cls)=>{const x=document.createElement(tag);x.textContent=t;if(cls)x.className=cls;return x};function clear(){rows.replaceChildren();$('members').hidden=true}async function load(){const n=++rev;clear();status.textContent='Checking administrator access…';try{const {data:s,error:e}=await c.auth.getSession();if(n!==rev)return;if(e||!s.session){status.textContent='Sign in first.';return}const list=await c.rpc('cc_open_courses');
if(list.error||!Array.isArray(list.data))throw list.error||new Error();
const {data,error}=await c.rpc('cc_paid_list',{p_offset:offset});if(n!==rev)return;if(error)throw error;for(const u of data){const d=el('div','','member-row');d.append(el('strong',u.email||'No email'),el('p',u.is_admin?'Administrator':!u.verified?'Email unverified':u.approved?(u.expires_at&&Date.parse(u.expires_at)<=Date.now()?'Expired':'Approved · '+(u.expires_at?new Date(u.expires_at).toLocaleString():'No expiry')):'Not approved'));if(!u.is_admin){const actions=el('div','','member-actions');
const board=el('select',''),grade=el('select','');
board.setAttribute('aria-label','Paid board');
grade.setAttribute('aria-label','Paid class');
for(const [value,label] of [['','Select board'],['wb','West Bengal'],['cb','CBSE'],['ic','ICSE / ISC']])
 board.add(new Option(label,value));
grade.add(new Option('Select class',''));
for(let i=6;i<=12;i++)grade.add(new Option('Class '+i,String(i)));
board.value=u.paid_track?.slice(0,2)||'';
grade.value=u.paid_track?.slice(2)||'';
const current=u.approved&&(!u.expires_at||Date.parse(u.expires_at)>Date.now());
const keep=el('button','Assign only · keep expiry'),pay=el('button','Confirm ₹99 · add one month'),revoke=el('button','Revoke','danger');
function check(){
 keep.disabled=!list.data.includes(board.value+grade.value)||!current||!u.verified||!board.value||!grade.value;
 pay.disabled=!list.data.includes(board.value+grade.value)||!u.verified||!board.value||!grade.value;
}
board.onchange=grade.onchange=check;check();
async function set(mode){
 if(busy||n!==rev)return;
 const track=board.value+grade.value;
 const action=mode==='revoke'?'Revoke access':(mode==='keep'?'Keep current expiry':'I verified a new ₹99 payment. Add one month')+
  ' and allow only '+board.selectedOptions[0].text+' Class '+grade.value+' (replaces any previous course)';
 if(!confirm(action+' for '+u.email+'?'))return;
 busy=true;
 try{
  const {error}=mode==='revoke'?await c.rpc('cc_revoke_paid',{p_user:u.user_id}):
    await c.rpc('cc_confirm_payment',{p_user:u.user_id,p_track:track,p_keep_expiry:mode==='keep'});
  if(error)throw error;
  await load();
 }catch{if(n===rev)status.textContent='Could not confirm the change. Refresh and check the expiry before retrying.'}
 finally{busy=false}
}
keep.onclick=()=>set('keep');pay.onclick=()=>set('pay');revoke.onclick=()=>set('revoke');
actions.append(board,grade,keep,pay,revoke);d.append(actions)}rows.append(d)}$('prev').disabled=offset===0;$('next').disabled=data.length<100;$('members').hidden=false;status.textContent='Administrator verified · '+data.length+' accounts shown. Courses ready for payment · '+(list.data.join(', ')||'None. Stage and review the private course files first.')}catch(e){if(n===rev)status.textContent=e.code==='42501'?'Administrator access required.':e.code==='PGRST202'?'Membership migration required.':'Unable to load memberships.'}}$('refresh').onclick=load;$('prev').onclick=()=>{offset=Math.max(0,offset-100);load()};$('next').onclick=()=>{offset+=100;load()};c.auth.onAuthStateChange(()=>{rev++;clear();offset=0;setTimeout(load,0)});load()})();