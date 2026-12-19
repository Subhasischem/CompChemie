'use strict';
(()=>{const $=id=>document.getElementById(id),status=$('status'),report=$('report');if(!window.supabase){status.textContent='Account service unavailable.';return}const c=window.supabase.createClient('https://xocwzadyaiqqoavdfwtr.supabase.co','sb_publishable_PHdWh-OsGkPZtietctKbBA_SGaXJmbi');let rev=0,account=null,pending=null;const el=(tag,t)=>{const x=document.createElement(tag);x.textContent=t;return x};function clear(){report.hidden=true;$('reach')?.replaceChildren();for(const id of ['metrics','modules','daily'])$(id).replaceChildren();$('apk').textContent='Not loaded'}function stat(k,v){const d=el('div','');d.className='traffic-stat';d.append(el('strong',String(v)),el('span',k));$('metrics').append(d)}function row(parent,values){const tr=el('tr','');for(const v of values)tr.append(el('td',String(v)));$(parent).append(tr)}
async function reachReport(n){
  const box=$('reach');
  if(!box)return;
  box.replaceChildren(el('p','Loading browser estimates…'));
  try{
    const {data,error}=await c.rpc('cc_reach_report');
    if(n!==rev)return;
    if(error||!Array.isArray(data))throw Error();
    const today=new Date().toISOString().slice(0,10),month=today.slice(0,7);
    const rows=data.filter(r=>typeof r.day==='string'&&r.day<=today&&
      ['first_month','return_day','pending','converted'].includes(r.metric));
    const current=rows.filter(r=>r.day.startsWith(month));
    const sum=(list,key)=>list.reduce((s,r)=>s+(r.metric===key?Number(r.total):0),0);
    const daily=list=>sum(list,'first_month')+sum(list,'return_day');
    const now=current.filter(r=>r.day===today);
    const pending=sum(current,'pending'),converted=sum(current,'converted');
    box.replaceChildren(el('h2','Unique browsers · UTC'));
    if(!rows.length){box.append(el('p','No opt-in browser data yet.'));return}
    const grid=el('div','');grid.className='traffic-grid';box.append(grid);
    function tile(label,value){
      const cell=el('div','');cell.className='traffic-stat';
      cell.append(el('strong',String(value)),el('span',label));grid.append(cell);
    }
    tile('Today',daily(now));
    tile('First seen this month, today',sum(now,'first_month'));
    tile('Returning today',sum(now,'return_day'));
    tile('This calendar month',sum(current,'first_month'));
    tile('Pending access observed this month',pending);
    tile('Later active this month',converted);
    tile('Pending to active',pending&&converted<=pending?(100*converted/pending).toFixed(1)+'%':'—');
    box.append(el('h3','First visit source this month'));
    const names={facebook:'Facebook',whatsapp:'WhatsApp',instagram:'Instagram',telegram:'Telegram',
      youtube:'YouTube',other:'Other',none:'Direct or unknown'};
    const sources=el('ul','');
    for(const [key,label] of Object.entries(names)){
      const count=sum(current.filter(r=>r.source===key),'first_month');
      if(count)sources.append(el('li',label+' · '+count));
    }
    box.append(sources);
    const cutoff=new Date(Date.parse(today)-(Number($('days').value)-1)*86400000).toISOString().slice(0,10);
    const history=el('details','');history.append(el('summary','Daily estimates for selected period'));
    for(const day of [...new Set(rows.map(r=>r.day))].sort().reverse()){
      if(day>=cutoff)history.append(el('p',day+' · '+daily(rows.filter(r=>r.day===day))+' browsers'));
    }
    box.append(history);
  }catch{
    if(n===rev)box.replaceChildren(el('p','Browser estimates unavailable. Check analytics database setup or retry.'));
  }
}
async function load(){const n=++rev;clear();status.textContent='Checking administrator access…';try{const {data:s,error:e}=await c.auth.getSession();if(n!==rev)return;if(e||!s.session){account=null;status.textContent='Sign in with your administrator account.';return}account=s.session.user.id;const args={p_days:Number($('days').value)},data=[];for(let offset=0;offset<20000;offset+=500){const query=c.rpc('cc_traffic_report',args);const paged=typeof query.range==='function';const result=await (paged?query.range(offset,offset+499):query);if(n!==rev)return;if(result.error)throw result.error;if(!Array.isArray(result.data))throw Error('Invalid report');data.push(...result.data);if(!paged||result.data.length<500)break;if(offset===19500)throw Error('Report too large');}const sum=f=>data.filter(f).reduce((v,r)=>v+Number(r.total),0),page=r=>r.event==='page_view';stat('All page views',sum(page));stat('Web page views',sum(r=>page(r)&&r.platform==='web'));stat('Android browser views',sum(r=>page(r)&&r.platform==='android_browser'));stat('Worksheets generated',sum(r=>r.event==='worksheet_generated'));stat('Worksheets shared',sum(r=>r.event==='worksheet_shared'));stat('Practice completions',sum(r=>r.event==='practice_completed'));stat('Release link clicks',sum(r=>r.event==='release_click'));for(const m of [...new Set(data.map(r=>r.module))].sort())row('modules',[m,sum(r=>r.module===m&&page(r)),sum(r=>r.module===m&&!page(r))]);for(const d of [...new Set(data.map(r=>r.day))].sort().reverse())row('daily',[d,sum(r=>r.day===d&&page(r)&&r.platform==='web'),sum(r=>r.day===d&&page(r)&&r.platform==='android_browser')]);status.textContent='Administrator verified · aggregate counts only';report.hidden=false;void reachReport(n);try{const response=await fetch('https://api.github.com/repos/Subhasischem/CompChemie/releases?per_page=100',{credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'});if(!response.ok)throw Error();const releases=await response.json();const assets=releases.filter(r=>!r.draft&&!r.prerelease).flatMap(r=>r.assets||[]).filter(a=>/^CompChemie-Studio-[0-9.]+-release\.apk$/.test(a.name));if(n!==rev)return;$('apk').textContent=assets.reduce((v,a)=>v+(Number.isSafeInteger(a.download_count)&&a.download_count>=0?a.download_count:0),0)+' downloads across '+assets.length+' officially named APK release assets (latest 100 releases).';
for(const asset of assets){
  if(Number.isSafeInteger(asset.download_count))$('apk').append(el('span',asset.name.replace('CompChemie-Studio-','').replace('-release.apk','')+' · '+asset.download_count+' downloads'));
}}catch{if(n===rev)$('apk').textContent='GitHub counts unavailable. Refresh later.'}}catch(e){if(n===rev){clear();status.textContent=e.code==='42501'?'Administrator access required.':e.code==='PGRST202'?'Analytics database setup required.':'Unable to load analytics.'}}}
$('retry').onclick=load;$('refresh').onclick=load;$('days').onchange=load;c.auth.onAuthStateChange((event,s)=>{const id=s?.user?.id||null;if(event!=='INITIAL_SESSION'&&id===account&&event!=='SIGNED_OUT')return;account=id;rev++;clear();clearTimeout(pending);if(!id){status.textContent='Sign in with your administrator account.';return}status.textContent='Checking administrator access…';pending=setTimeout(load,0)});load();
})();