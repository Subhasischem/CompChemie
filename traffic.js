'use strict';
(()=>{const KEY='cc-traffic-consent-v1',pages={'membership.html':'landing','booster.html':'booster','index.html':'home','worksheet.html':'worksheet','pyq.html':'pyq','organic.html':'organic','ncert.html':'ncert','physical.html':'physical','exam.html':'exam','lab.html':'lab','offline.html':'offline','ai.html':'ai','classroom.html':'classroom','account.html':'account','releases.html':'downloads','shared-worksheets.html':'sharing','pwa.html':'pwa'},module=pages[location.pathname.split('/').pop()||'index.html'];if(!module||window.CCTraffic)return;
const choice=()=>{try{return localStorage.getItem(KEY)}catch{return null}},allowed=()=>choice()==='yes'&&navigator.globalPrivacyControl!==true&&navigator.doNotTrack!=='1';let sent=false;const last=new Map();
function record(event,m=module){if(!Object.values(pages).includes(m)||!['page_view','worksheet_generated','worksheet_shared','practice_completed','release_click'].includes(event))return false;if(!allowed()||!navigator.onLine||location.protocol!=='https:'||location.hostname!=='subhasischem.github.io')return false;const k=m+':'+event,now=Date.now();if(last.has(k)&&now-last.get(k)<1000)return false;last.set(k,now);fetch('https://xocwzadyaiqqoavdfwtr.supabase.co/rest/v1/rpc/cc_traffic_record',{method:'POST',headers:{apikey:'sb_publishable_PHdWh-OsGkPZtietctKbBA_SGaXJmbi','Content-Type':'application/json'},body:JSON.stringify({p_platform:/Android/i.test(navigator.userAgent)?'android_browser':'web',p_module:m,p_event:event}),credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',keepalive:true}).catch(()=>{});return true;}
function page(){if(!sent&&allowed()&&navigator.onLine){sent=record('page_view')===true}}window.CCTraffic={record};
const tokenKey='cc-visit-key-v2', consentKey='cc-visit-consent-v2';
function signup(event){
  try{
    if(!allowed()||localStorage.getItem(consentKey)!=='yes'||!navigator.onLine||
       location.origin!=='https://subhasischem.github.io')return;
    let item=JSON.parse(localStorage.getItem(tokenKey)||'null');
    if(!item||!(item.until>Date.now())){
      item={id:crypto.randomUUID(),until:Date.now()+90*86400000};
      localStorage.setItem(tokenKey,JSON.stringify(item));
    }
    fetch('https://xocwzadyaiqqoavdfwtr.supabase.co/rest/v1/rpc/cc_signup_record',{
      method:'POST',headers:{apikey:'sb_publishable_PHdWh-OsGkPZtietctKbBA_SGaXJmbi','Content-Type':'application/json'},body:JSON.stringify({p_browser:item.id,p_event:event}),
      credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',keepalive:true
    }).catch(()=>{});
  }catch{} // Storage limits or unavailable analytics must never block sign-up.
}
window.CCTraffic.signup=signup;
function init(){
  const host=document.querySelector('main')||document.body;
  const wrap=document.createElement('section'), label=document.createElement('p');
  wrap.className='cc-traffic-privacy';
  wrap.setAttribute('aria-label','Optional analytics');
  const yes=document.createElement('button'),no=document.createElement('button');
  yes.type=no.type='button';
  yes.textContent='Allow optional analytics';
  no.textContent='Decline / turn off';
  function paint(){
    let enabled=false;
    try{enabled=allowed()&&localStorage.getItem(consentKey)==='yes'}catch{}
    label.textContent=(enabled?'Optional analytics on. ':allowed()?'Only aggregate counts are on. ':'Optional analytics off. ')+
      'Allow page and feature counts and a random browser ID for up to 90 days to measure visits and sign-up steps. No email, password or answers are sent to analytics. Ask a guardian when needed.';
    yes.hidden=enabled||navigator.globalPrivacyControl===true||navigator.doNotTrack==='1';
    no.hidden=choice()==='no';
  }
  function visit(){
    const publicPage=['landing','booster'].includes(module);
    if(!publicPage)page();
    signup(publicPage?module:module==='account'&&new URLSearchParams(location.search).get('mode')==='register'?'form':'visit');
  }
  function set(v){
    try{
      localStorage.setItem(KEY,v);
      localStorage.setItem(consentKey,v);
      if(v==='no')localStorage.removeItem(tokenKey);
    }catch{}
    paint();
    if(v==='yes')visit();
  }
  yes.onclick=()=>set('yes');
  no.onclick=()=>set('no');
  wrap.append(label,yes,no);
  host.append(wrap);
  paint();
  visit();
  window.addEventListener('online',visit);
  document.addEventListener('click',e=>{
    const a=e.target.closest?.('a[href]');
    if(!a)return;
    try{
      const u=new URL(a.href);
      if(u.origin===location.origin&&u.pathname.endsWith('/account.html')&&u.searchParams.get('mode')==='register')signup('click');
      if(u.hostname==='github.com'&&u.pathname.startsWith('/Subhasischem/CompChemie/releases'))record('release_click','downloads');
    }catch{}
  },true);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
