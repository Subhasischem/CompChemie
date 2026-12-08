'use strict';
(()=>{
const $=id=>document.getElementById(id),status=$('status'),list=$('list'),summary=$('summary'),filters=$('filters');
const node=(tag,t,cls)=>{const e=document.createElement(tag);e.textContent=t;if(cls)e.className=cls;return e};
const state=w=>w.revoked_at?'Revoked':Date.parse(w.expires_at)>Date.now()?'Active':'Expired';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
if(!window.supabase){status.textContent='Account service unavailable. Try refreshing online.';return}
const c=window.supabase.createClient('https://xocwzadyaiqqoavdfwtr.supabase.co','sb_publishable_PHdWh-OsGkPZtietctKbBA_SGaXJmbi');
let busy=false,revision=0,rows=[],account=null,ready=false;
const link=id=>{if(!uuid.test(id))throw Error('Invalid ID');const u=new URL('./share.html',location.href);u.hash=id;return u.href};
function clear(){rows=[];ready=false;list.replaceChildren();summary.replaceChildren();summary.hidden=true;filters.hidden=true}
function render(){
 if(!ready)return;
 summary.replaceChildren();for(const [label,count] of [['Total',rows.length],['Active',rows.filter(w=>state(w)==='Active').length],['Expired',rows.filter(w=>state(w)==='Expired').length],['Revoked',rows.filter(w=>state(w)==='Revoked').length]]){const s=node('div','','stat');s.append(node('strong',String(count)),node('span',label));summary.append(s)}
 summary.hidden=false;filters.hidden=false;list.replaceChildren();
 const term=$('search').value.trim().toLocaleLowerCase(),filter=$('filter').value;
 const shown=rows.filter(w=>(filter==='all'||state(w)===filter)&&String(w.title).toLocaleLowerCase().includes(term));
 status.textContent=shown.length+' of '+rows.length+' shared worksheets';
 if(!shown.length){list.append(node('p','No matching worksheets.'));return}
 for(const w of shown){const card=node('article','','share-card'),s=state(w),active=s==='Active';card.append(node('h2',w.title),node('span',s,'state state-'+s.toLowerCase()),node('p',w.view_count+' '+(Number(w.view_count)===1?'page load':'page loads')),node('p','Created '+new Date(w.created_at).toLocaleString()),node('p','Expires '+new Date(w.expires_at).toLocaleString()));list.append(card);if(!active)continue;
 const u=link(w.id),actions=node('div','','actions');card.append(actions);
 const a=node('a','Open worksheet');a.href=u;a.target='_blank';a.rel='noopener noreferrer';actions.append(a);
 const wa=node('a','WhatsApp');wa.href='https://wa.me/?text='+encodeURIComponent(w.title+'\n'+u);wa.target='_blank';wa.rel='noopener noreferrer';actions.append(wa);
 const copy=node('button','Copy link');copy.onclick=async()=>{try{await navigator.clipboard.writeText(u);status.textContent='Link copied.'}catch{status.textContent='Copy this link: '+u}};actions.append(copy);
 const qr=node('button','Show QR');qr.setAttribute('aria-expanded','false');qr.onclick=()=>{const old=card.querySelector('.qr-panel');if(old){old.remove();qr.textContent='Show QR';qr.setAttribute('aria-expanded','false');return}try{
 const q=qrcode(0,'M');q.addData(u);q.make();const size=q.getModuleCount(),scale=12,canvas=document.createElement('canvas');canvas.width=canvas.height=(size+8)*scale;canvas.setAttribute('role','img');canvas.setAttribute('aria-label','QR code for worksheet link');const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#000';for(let y=0;y<size;y++)for(let x=0;x<size;x++)if(q.isDark(y,x))ctx.fillRect((x+4)*scale,(y+4)*scale,scale,scale);
 const panel=node('div','','qr-panel'),controls=node('div','','actions');panel.append(canvas,node('p','Scan to open this worksheet.'),controls);card.append(panel);
 const download=node('button','Download PNG');download.onclick=()=>{try{const a=document.createElement('a');a.download='CompChemie-worksheet-QR.png';a.href=canvas.toDataURL('image/png');a.click()}catch{status.textContent='Download unavailable in this browser. Use Print QR.'}};
 const print=node('button','Print QR');print.onclick=()=>{card.classList.add('printing');document.body.classList.add('print-qr');try{window.print()}finally{card.classList.remove('printing');document.body.classList.remove('print-qr')}};
 controls.append(download,print);qr.textContent='Hide QR';qr.setAttribute('aria-expanded','true');
 }catch{status.textContent='QR unavailable; use Copy link.'}};actions.append(qr);
 const revoke=node('button','Revoke link','danger');revoke.onclick=async()=>{if(busy||!confirm('Permanently disable this link? Previously saved copies cannot be recalled.'))return;busy=true;revoke.disabled=true;try{const {data,error}=await c.rpc('cc_revoke_worksheet',{share_id:w.id});if(error||data!==true)throw Error('Not authorized');await load()}catch{status.textContent='Unable to revoke. Refresh and retry.'}finally{busy=false;revoke.disabled=false}};actions.append(revoke);
 }
}
async function load(){const n=++revision;clear();status.textContent='Loading…';try{const {data:s,error:e}=await c.auth.getSession();if(n!==revision)return;if(e||!s.session){status.textContent='Sign in to view your worksheets.';return}account=s.session.user.id;const {data,error}=await c.rpc('cc_list_shared_worksheets');if(n!==revision)return;if(error)throw error;rows=data.filter(w=>uuid.test(w.id));ready=true;render()}catch(e){if(n===revision){clear();status.textContent=e.code==='PGRST202'?'Step 2 database migration is not installed yet.':'Unable to load worksheets. Check your account and connection.'}}}
$('refresh').onclick=load;$('search').oninput=render;$('filter').onchange=render;c.auth.onAuthStateChange((event,session)=>{const id=session?.user?.id||null;if(event==='INITIAL_SESSION'||id===account)return;account=id;revision++;clear();status.textContent='Account changed. Select Refresh.'});load();
})();