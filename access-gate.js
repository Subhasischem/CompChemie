'use strict';
(()=>{const root=document.documentElement, page=location.pathname.split('/').pop()||'index.html';
const fullRoles=new Set(['admin','teacher','reviewed_student']);
// Collaboration is already a member-wide feature: preserve existing invitations and shared links.
const collaborationPages=new Set(['classroom.html','share.html','shared-worksheets.html']);
let client,rev=0,timer,account=null,checking=false,suspended=false,redirecting=false;
const permitted=role=>fullRoles.has(role)||(role==='revision_student'&&collaborationPages.has(page));
window.CCAccess=Object.freeze({account:()=>root.dataset.ccAccess==='granted'?account:null});const changed=()=>window.dispatchEvent(new Event('cc-access-change'));const lock=()=>{root.removeAttribute('data-cc-access');if(document.body)document.body.inert=true;changed()};
const grant=()=>{root.dataset.ccAccess='granted';if(document.body)document.body.inert=false;changed()};
function deny(){lock();if(redirecting)return;redirecting=true;try{if(page==='share.html'&&/^[0-9a-f-]{36}$/i.test(location.hash.slice(1)))sessionStorage.setItem('cc-member-share-hash',location.hash)}catch{}location.replace('./membership.html?next='+encodeURIComponent(page))}
async function verify(){
 if(checking||suspended||redirecting)return;
 checking=true;const n=++rev;lock();
 if(!navigator.onLine){checking=false;return}
 try{
  const {data:s,error:e}=await client.auth.getSession();
  if(n!==rev||suspended||redirecting)return;
  if(e||!s?.session?.user?.id){deny();return}
  account=s.session.user.id;
  const {data,error}=await client.rpc('cc_workspace_role');
  if(n!==rev||suspended||redirecting)return;
  if(error||!permitted(data)){deny();return}
  if(!navigator.onLine)return;
  grant();
 }catch{if(n===rev&&!suspended&&!redirecting)deny()}
 finally{checking=false;if(n!==rev&&!suspended&&!redirecting&&navigator.onLine)queueMicrotask(verify)}
}
function init(){
 if(!window.supabase){if(!navigator.onLine)return;deny();return}
 client=window.supabase.createClient('https://xocwzadyaiqqoavdfwtr.supabase.co','sb_publishable_PHdWh-OsGkPZtietctKbBA_SGaXJmbi');
 client.auth.onAuthStateChange((event,s)=>{
  const id=s?.user?.id||null;
  if(event==='INITIAL_SESSION')return;
  if(id===account&&event!=='SIGNED_OUT')return;
  rev++;lock();
  if(!id){deny();return}
  if(!suspended)setTimeout(verify,0);
 });
 verify();timer=setInterval(verify,60000);
 window.addEventListener('offline',()=>{rev++;root.dataset.ccOffline='true';lock()});
 window.addEventListener('pageshow',e=>{if(e.persisted){suspended=false;clearInterval(timer);timer=setInterval(verify,60000);verify()}});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)verify()});
 window.addEventListener('online',()=>{delete root.dataset.ccOffline;verify()});
 window.addEventListener('pagehide',()=>{suspended=true;rev++;lock();clearInterval(timer)});
}
lock();if(!navigator.onLine)root.dataset.ccOffline='true';
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
