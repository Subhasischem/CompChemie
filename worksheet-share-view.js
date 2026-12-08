'use strict';
(async()=>{
const status=document.getElementById('status'),paper=document.getElementById('paper'),print=document.getElementById('print');
window.addEventListener('hashchange',()=>location.reload());
const id=location.hash.slice(1);
const node=(tag,text,cls)=>{const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;return e};
if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)){status.textContent='Invalid worksheet link.';return}
try{
const client=window.supabase.createClient('https://xocwzadyaiqqoavdfwtr.supabase.co','sb_publishable_PHdWh-OsGkPZtietctKbBA_SGaXJmbi');const {data:s,error:e}=await client.auth.getSession();if(e||!s?.session?.access_token)throw Error('Sign in required');const {data:membership,error:me}=await client.rpc('cc_membership_status');if(me||!['admin','active'].includes(membership))throw Error('Membership required');const read=async name=>fetch('https://xocwzadyaiqqoavdfwtr.supabase.co/rest/v1/rpc/'+name,{method:'POST',headers:{Authorization:'Bearer '+s.session.access_token,apikey:'sb_publishable_PHdWh-OsGkPZtietctKbBA_SGaXJmbi','Content-Type':'application/json'},body:JSON.stringify({share_id:id}),cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});
let response=await read('cc_read_worksheet_v2');if(response.status===404){const err=await response.json();if(err.code==='PGRST202')response=await read('cc_read_worksheet');}if(!response.ok)throw Error('Unavailable');const w=await response.json();
if(!w){status.textContent='Worksheet unavailable, expired or revoked.';return}
paper.append(node('h1',w.title),node('p',w.subtitle),node('p',w.meta.join(' · ')),node('p','Name: ____________________    Date: __________'),node('p','Answer all questions. Show working where necessary.'));
for(const q of w.questions){if(q.section)paper.append(node('h2',q.section));const d=node('section','','question');d.append(node('span',q.marks,'marks'),node('p',q.prompt));for(const o of q.options)d.append(node('p',o,'option'));paper.append(d)}
paper.hidden=false;print.hidden=false;status.textContent='Shared question paper · Answer key not included.';print.onclick=()=>window.print();
}catch{status.textContent='Unable to load this worksheet. Check your connection or ask the sender for a valid link.'}
})();
