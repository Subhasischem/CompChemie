'use strict';
(()=>{const root=document.documentElement, page=location.pathname.split('/').pop()||'index.html',allowed=new Set(['admin','active']);let client,rev=0,timer,account=null,checking=false;
const lock=()=>{root.removeAttribute('data-cc-access');if(document.body)document.body.inert=true};
const grant=()=>{root.dataset.ccAccess='granted';if(document.body)document.body.inert=false};
function deny(){lock();try{if(page==='share.html'&&/^[0-9a-f-]{36}$/i.test(location.hash.slice(1)))sessionStorage.setItem('cc-member-share-hash',location.hash)}catch{}let source='';
try {
  const tag=new URLSearchParams(location.search).get('utm_source')?.toLowerCase();
  if(['facebook','instagram','whatsapp','telegram','youtube'].includes(tag))source=tag;
  else if(document.referrer){
    const host=new URL(document.referrer).hostname;
    source=['facebook','instagram','whatsapp','telegram','youtube'].find(x=>host===x+'.com'||host.endsWith('.'+x+'.com'))||'';
  }
} catch {}
location.replace('./membership.html?next='+encodeURIComponent(page)+(source?'#cc-source='+source:''))}
async function verify(){if(checking)return;checking=true;const n=++rev;lock();if(!navigator.onLine){checking=false;return}try{const {data:s,error:e}=await client.auth.getSession();if(n!==rev)return;if(e||!s?.session){deny();return}account=s.session.user.id;const {data,error}=await client.rpc('cc_membership_status');if(n!==rev)return;if(error||!allowed.has(data)){deny();return}grant();if(data==='active')window.dispatchEvent(new Event('cc-active-visit'));}catch{if(n===rev)deny()}finally{checking=false;if(n!==rev&&navigator.onLine)queueMicrotask(verify)}}
function init(){if(!window.supabase){if(!navigator.onLine)return;deny();return}client=window.supabase.createClient('https://xocwzadyaiqqoavdfwtr.supabase.co','sb_publishable_PHdWh-OsGkPZtietctKbBA_SGaXJmbi');client.auth.onAuthStateChange((event,s)=>{const id=s?.user?.id||null;if(event==='INITIAL_SESSION')return;if(id===account&&event!=='SIGNED_OUT')return;rev++;lock();if(!id){deny();return}setTimeout(verify,0)});verify();timer=setInterval(verify,60000);window.addEventListener('offline',()=>{rev++;root.dataset.ccOffline='true';lock();});window.addEventListener('pageshow',e=>{if(e.persisted){clearInterval(timer);timer=setInterval(verify,60000);verify()}});document.addEventListener('visibilitychange',()=>{if(!document.hidden)verify()});window.addEventListener('online',()=>{delete root.dataset.ccOffline;verify()});window.addEventListener('pagehide',()=>{lock();clearInterval(timer)})}
lock();if(!navigator.onLine){root.dataset.ccOffline='true';}if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();