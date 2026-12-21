'use strict';
(()=>{const $=id=>document.getElementById(id),status=$('status'),report=$('report');if(!window.supabase){status.textContent='Account service unavailable.';return}const c=window.supabase.createClient('https://xocwzadyaiqqoavdfwtr.supabase.co','sb_publishable_PHdWh-OsGkPZtietctKbBA_SGaXJmbi');let rev=0,account=null,pending=null;const el=(tag,t)=>{const x=document.createElement(tag);x.textContent=t;return x};function clear(){resetSignup();report.hidden=true;for(const id of ['metrics','modules','daily'])$(id).replaceChildren();$('apk').textContent='Not loaded'}function stat(k,v){const d=el('div','');d.className='traffic-stat';d.append(el('strong',String(v)),el('span',k));$('metrics').append(d)}function row(parent,values){const tr=el('tr','');for(const v of values)tr.append(el('td',String(v)));$(parent).append(tr)}
function resetSignup(){
  $('signup-status').textContent='Loading registration data…';
  for(const key of ['activity','accounts'])$(key).replaceChildren();
}
async function signupReport(n,args){
  try{
    const {data:d,error}=await c.rpc('cc_signup_report',args);
    if(n!==rev)return;
    if(error)throw error;
    const fields=['visitors','landing','booster','clicks','forms','attempts','errors','converted','registered','verified','approved'];
    if(!fields.every(k=>Number.isSafeInteger(d?.[k])&&d[k]>=0))throw Error();
    const pct=(a,b)=>b?(100*a/b).toFixed(1)+'%':'—';
    for(const [id,items] of [
      ['accounts',[
        ['New email accounts',d.registered],['Email verified',d.verified],
        ['Still unverified',d.registered-d.verified],['Active approvals',d.approved],
        ['Verification rate',pct(d.verified,d.registered)]
      ]],
      ['activity',[
        ['Unique visitors (browsers)',d.visitors],['Landing page visitors',d.landing],
        ['Exam Booster visitors',d.booster],['Create account clicks',d.clicks],
        ['Registration form visitors',d.forms],['Registration attempts',d.attempts],
        ['Sign-up errors',d.errors],['Browsers with sign-ups',d.converted],
        ['Visitor conversion',pct(d.converted,d.visitors)]
      ]]
    ])for(const [name,value] of items){
      const card=el('div','');
      card.className='traffic-stat';
      card.append(el('strong',String(value)),el('span',name));
      $(id).append(card);
    }
    $('signup-status').textContent=d.visitors?'Browser counts start when visitors opt in.':'No opted-in browser activity recorded in this period.';
  }catch(e){
    if(n!==rev)return;
    resetSignup();
    $('signup-status').textContent=e?.code==='PGRST202'?'Registration analytics needs database setup. Run supabase/registration-analytics.sql.':'Registration data unavailable. Refresh to retry.';
  }
}
async function load(){const n=++rev;clear();status.textContent='Checking administrator access…';try{const {data:s,error:e}=await c.auth.getSession();if(n!==rev)return;if(e||!s.session){account=null;status.textContent='Sign in with your administrator account.';return}account=s.session.user.id;const args={p_days:Number($('days').value)},data=[];for(let offset=0;offset<20000;offset+=500){const query=c.rpc('cc_traffic_report',args);const paged=typeof query.range==='function';const result=await (paged?query.range(offset,offset+499):query);if(n!==rev)return;if(result.error)throw result.error;if(!Array.isArray(result.data))throw Error('Invalid report');data.push(...result.data);if(!paged||result.data.length<500)break;if(offset===19500)throw Error('Report too large');}const sum=f=>data.filter(f).reduce((v,r)=>v+Number(r.total),0),page=r=>r.event==='page_view';stat('All page views',sum(page));stat('Web page views',sum(r=>page(r)&&r.platform==='web'));stat('Android browser views',sum(r=>page(r)&&r.platform==='android_browser'));stat('Worksheets generated',sum(r=>r.event==='worksheet_generated'));stat('Worksheets shared',sum(r=>r.event==='worksheet_shared'));stat('Practice completions',sum(r=>r.event==='practice_completed'));stat('Release link clicks',sum(r=>r.event==='release_click'));for(const m of [...new Set(data.map(r=>r.module))].sort())row('modules',[m,sum(r=>r.module===m&&page(r)),sum(r=>r.module===m&&!page(r))]);for(const d of [...new Set(data.map(r=>r.day))].sort().reverse())row('daily',[d,sum(r=>r.day===d&&page(r)&&r.platform==='web'),sum(r=>r.day===d&&page(r)&&r.platform==='android_browser')]);status.textContent='Administrator verified · aggregate counts only';report.hidden=false;void signupReport(n,args);try{const response=await fetch('https://api.github.com/repos/Subhasischem/CompChemie/releases?per_page=100',{credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'});if(!response.ok)throw Error();const releases=await response.json();const assets=releases.filter(r=>!r.draft&&!r.prerelease).flatMap(r=>r.assets||[]).filter(a=>/^CompChemie-Studio-[0-9.]+-release\.apk$/.test(a.name));if(n!==rev)return;$('apk').textContent=assets.reduce((v,a)=>v+(Number.isSafeInteger(a.download_count)&&a.download_count>=0?a.download_count:0),0)+' downloads across '+assets.length+' officially named APK release assets (latest 100 releases).'}catch{if(n===rev)$('apk').textContent='GitHub counts unavailable. Refresh later.'}}catch(e){if(n===rev){clear();status.textContent=e.code==='42501'?'Administrator access required.':e.code==='PGRST202'?'Analytics database setup required.':'Unable to load analytics.'}}}
$('retry').onclick=load;$('refresh').onclick=load;$('days').onchange=load;c.auth.onAuthStateChange((event,s)=>{const id=s?.user?.id||null;if(event!=='INITIAL_SESSION'&&id===account&&event!=='SIGNED_OUT')return;account=id;rev++;clear();clearTimeout(pending);if(!id){status.textContent='Sign in with your administrator account.';return}status.textContent='Checking administrator access…';pending=setTimeout(load,0)});load();
})();
