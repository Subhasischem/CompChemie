'use strict';
(()=>{const KEY='cc-traffic-consent-v2',pages={'membership.html':'membership','index.html':'home','worksheet.html':'worksheet','pyq.html':'pyq','organic.html':'organic','ncert.html':'ncert','physical.html':'physical','exam.html':'exam','lab.html':'lab','offline.html':'offline','ai.html':'ai','classroom.html':'classroom','account.html':'account','releases.html':'downloads','shared-worksheets.html':'sharing','pwa.html':'pwa'},module=pages[location.pathname.split('/').pop()||'index.html'];if(!module||window.CCTraffic)return;
const choice=()=>{try{return localStorage.getItem(KEY)}catch{return null}},allowed=()=>choice()==='yes'&&navigator.globalPrivacyControl!==true&&navigator.doNotTrack!=='1';let sent=false;const last=new Map();
function record(event,m=module){
  if(m==='membership')return false; // Reach only. Preserve the original page-view schema.
if(!Object.values(pages).includes(m)||!['page_view','worksheet_generated','worksheet_shared','practice_completed','release_click'].includes(event))return false;if(!online())return false;const k=m+':'+event,now=Date.now();if(last.has(k)&&now-last.get(k)<1000)return false;last.set(k,now);fetch('https://xocwzadyaiqqoavdfwtr.supabase.co/rest/v1/rpc/cc_traffic_record',{method:'POST',headers:{apikey:'sb_publishable_PHdWh-OsGkPZtietctKbBA_SGaXJmbi','Content-Type':'application/json'},body:JSON.stringify({p_platform:/Android/i.test(navigator.userAgent)?'android_browser':'web',p_module:m,p_event:event}),credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',keepalive:true}).catch(()=>{});return true;}
const MARK='cc-reach-v2';
const sources=['facebook','instagram','whatsapp','telegram','youtube'];
function source(){
  const tag=(new URLSearchParams(location.search).get('utm_source')||
    (location.hash.startsWith('#cc-source=')?location.hash.slice(11):'')).toLowerCase();
  if(sources.includes(tag))return tag;
  try{
    const ref=new URL(document.referrer);
    if(ref.origin!==location.origin)
      return sources.find(s=>ref.hostname===s+'.com'||ref.hostname.endsWith('.'+s+'.com'))||'other';
  }catch{}
  return tag?'other':'none';
}
function online(){
  return allowed()&&navigator.onLine&&location.protocol==='https:'&&
    location.hostname==='subhasischem.github.io'&&location.pathname.startsWith('/CompChemie/');
}
function forget(){try{localStorage.removeItem(MARK)}catch{}}
const endpoint='https://xocwzadyaiqqoavdfwtr.supabase.co/rest/v1/rpc/cc_reach_record';
let queue=Promise.resolve();
async function tally(stage){
  if(!online())return;
  const today=new Date().toISOString().slice(0,10);
  const month=today.slice(0,7);
  let prior;
  try{
    prior=JSON.parse(localStorage.getItem(MARK));
    // Check writable storage before counting. Do not report anonymous repeats on storage failure.
    if(!prior)localStorage.setItem(MARK,'{}');
  }catch{return}
  const state=prior?.day?.slice(0,7)===month?prior:{};
  async function send(metric,bucket='none'){
    if(!online())return false;
    const reply=await fetch(endpoint,{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',
      cache:'no-store',keepalive:true,headers:{apikey:'sb_publishable_PHdWh-OsGkPZtietctKbBA_SGaXJmbi','Content-Type':'application/json'},
      body:JSON.stringify({p_metric:metric,p_source:bucket})});
    return reply.ok && await reply.json()===true && online();
  }
  if(state.day!==today){
    if(!await send(state.day?'return_day':'first_month',state.day?'none':source()))return;
    state.day=today;
    localStorage.setItem(MARK,JSON.stringify(state));
  }
  // A browser may see a pending request and later active access in this UTC month.
  if(stage==='pending'&&!state.pending&&await send('pending'))state.pending=true;
  if(stage==='active'&&state.pending&&!state.converted&&await send('converted'))state.converted=true;
  if(online())localStorage.setItem(MARK,JSON.stringify(state));
}
function reach(stage){
  if(!online())return;
  queue=queue.then(()=>navigator.locks?navigator.locks.request(MARK,()=>tally(stage)):tally(stage)).catch(()=>{});
}
function page(){
  if(!allowed()){forget();return}
  if(!sent&&online())sent=record('page_view')===true;
  reach(document.querySelector('[data-cc-pending]')?'pending':undefined);
}
window.CCTraffic={record};
function init(){
  const host=document.querySelector('main')||document.body;
  const wrap=document.createElement('section');
  wrap.className='cc-traffic-privacy';
  wrap.setAttribute('aria-label','Optional analytics');
  const label=document.createElement('p'),yes=document.createElement('button'),no=document.createElement('button');
  yes.type=no.type='button';
  yes.textContent='Allow optional analytics';
  no.textContent='Decline / turn off';
  function paint(){
    const blocked=navigator.globalPrivacyControl===true||navigator.doNotTrack==='1';
    label.textContent=(blocked?'Browser privacy signal respected. ':allowed()?'Optional analytics on. ':'Optional analytics off. ')+
      'With permission we count visits, feature use, referral categories and membership progress. This browser stores the last visit date and monthly progress flags. No visitor ID, answers or full links are sent. You can turn this off anytime. Only allow with appropriate guardian permission.';
    yes.hidden=blocked||allowed();
    no.hidden=choice()==='no';
  }
  function set(v){
    try{localStorage.setItem(KEY,v);localStorage.setItem('cc-traffic-consent-v1','no')}catch{}
    if(v==='no')forget();
    paint();page();
  }
  yes.onclick=()=>set('yes');no.onclick=()=>set('no');
  wrap.append(label,yes,no);host.append(wrap);paint();page();
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)reach()});
  window.addEventListener('online',page);
  window.addEventListener('storage',e=>{if(e.key===KEY||e.key===null){paint();page()}});
  document.addEventListener('click',e=>{
    const a=e.target.closest?.('a[href]');if(!a)return;
    try{const u=new URL(a.href);if(u.hostname==='github.com'&&u.pathname.startsWith('/Subhasischem/CompChemie/releases'))record('release_click','downloads')}catch{}
  },true);
}
window.addEventListener?.('cc-pending-visit',()=>reach('pending'));
window.addEventListener?.('cc-active-visit',()=>reach('active'));
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
