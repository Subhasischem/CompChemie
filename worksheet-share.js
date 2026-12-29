'use strict';
(()=>{
const $=id=>document.getElementById(id), panel=$('cc-share-panel'), result=$('cc-share-result'), status=$('cc-share-status');
if(!panel)return;
const endpoint='https://xocwzadyaiqqoavdfwtr.supabase.co', key='sb_publishable_PHdWh-OsGkPZtietctKbBA_SGaXJmbi';
let client, loading, active, busy=false;
const say=s=>status.textContent=s;
function connect(){
 if(client)return Promise.resolve(client);
 if(!loading)loading=new Promise((resolve,reject)=>{
  const finish=()=>{if(!window.supabase){reject(Error('Account service unavailable'));return}client=window.supabase.createClient(endpoint,key);resolve(client)};
  if(window.supabase){finish();return}
  const script=document.createElement('script');script.src='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0';script.onload=finish;script.onerror=()=>{script.remove();reject(Error('Account service unavailable'))};document.head.append(script);
 }).catch(e=>{loading=null;throw e});
 return loading;
}
function snapshot(){
 const p=$('paper'), read=(root,selector)=>{const el=root.querySelector(selector);if(!el)throw Error('Unsupported worksheet format');return el.innerText.trim()};
 const questions=[...p.querySelectorAll(':scope > .q')].map(q=>({prompt:read(q,':scope > p'),marks:read(q,':scope > .marks'),options:[...q.querySelectorAll(':scope > .opts > div')].map(o=>o.innerText.trim()),section:q.previousElementSibling?.classList.contains('section4')?q.previousElementSibling.innerText.trim():''}));
 if(!questions.length||questions.length>100)throw Error('Share supports 1–100 questions');
 return {title:read(p,':scope > h2'),subtitle:read(p,':scope > .subtitle'),meta:[...p.querySelectorAll(':scope > .meta > span')].map(e=>e.innerText.trim()),questions};
}
async function rpc(name,args){const c=await connect();const {data,error}=await c.rpc(name,args);if(error)throw error;return data}
async function run(fn){if(busy)return;busy=true;$('cc-share-create').disabled=true;$('cc-share-revoke').disabled=true;try{await fn()}catch(e){say(e?.message==='Verified account required'?'Sign in with a verified account first.': 'Sharing request failed. Check your connection and account; the sharing database must be installed.')}finally{busy=false;$('cc-share-create').disabled=false;$('cc-share-revoke').disabled=false}}
$('cc-share-create').onclick=()=>{panel.hidden=false;run(async()=>{
 const payload=snapshot(), days=Number($('cc-share-expiry').value);
 if(!confirm('Publish these questions for '+days+' days? Anyone with the link can view them. Confirm that the content is original or licensed and contains no personal information.'))return;
 const c=await connect(), session=await c.auth.getSession();if(session.error||!session.data.session){say('Sign in to CompChemie first, then return here.');return}
 say('Creating link…');let id;try{id=await rpc('cc_publish_worksheet_v2',{paper:payload,days})}catch(e){if(e.code!=='PGRST202'||days!==30)throw e;id=await rpc('cc_publish_worksheet',{paper:payload})}if(!/^[0-9a-f-]{36}$/i.test(id))throw Error('Invalid link');
 window.CCTraffic?.record('worksheet_shared');active=id;const url=new URL('./share.html',location.href);url.hash=id;$('cc-share-url').value=url.href;$('cc-share-open').href=url.href;$('cc-share-wa').href='https://wa.me/?text='+encodeURIComponent(payload.title+'\n'+url.href);result.hidden=false;say('Link created. Expires in '+days+' days. Save the link if you need it later.');
})};
$('cc-share-copy').onclick=async()=>{try{await navigator.clipboard.writeText($('cc-share-url').value);say('Link copied.')}catch{$('cc-share-url').select();say('Select and copy the link manually.')}};
$('cc-share-revoke').onclick=()=>run(async()=>{if(!active||!confirm('Disable this link for everyone?'))return;const ok=await rpc('cc_revoke_worksheet',{share_id:active});if(ok!==true)throw Error('Not authorized');active=null;result.hidden=true;$('cc-share-url').value='';$('cc-share-open').removeAttribute('href');$('cc-share-wa').removeAttribute('href');say('Link revoked. Previously saved copies cannot be recalled.')});
})();
