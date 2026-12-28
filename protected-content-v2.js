'use strict';
// Mandatory private-content reader: no anonymous or public URL fallback.
const ccPrivateMode=true;
let ccPrivateClient;
window.CCPrivateContent=Object.freeze({enabled:ccPrivateMode,async read(path){
 if(typeof path!=='string'||! /^(?:worksheet-engine\.html|pyq-records\.js|pyq-images-\d+\.js|organic-data\.js|organic-images-\d+\.js|xtract-\d{2}(?:-images-\d+)?\.js|physical-\d{2}(?:-images-\d+)?\.js)$/.test(path))throw Error('Unsupported content');
 if(!window.supabase&&document.readyState==='loading')await new Promise(resolve=>document.addEventListener('DOMContentLoaded',resolve,{once:true}));
 if(!window.supabase)throw Error('Account service unavailable');
 const c=ccPrivateClient ||= window.supabase.createClient('https://xocwzadyaiqqoavdfwtr.supabase.co','sb_publishable_PHdWh-OsGkPZtietctKbBA_SGaXJmbi');
 const {data:s,error:e}=await c.auth.getSession();if(e||!s?.session?.access_token)throw Error('Sign in required');
 const {data:m,error:me}=await c.rpc('cc_membership_status');if(me||!['admin','active'].includes(m))throw Error('Active membership required');
 let course=null;
 if(m==='active'){
  const {data,error}=await c.rpc('cc_paid_track');
  if(error||data!=='teacher'&&!/^([6-9]|1[012])$/.test(data))throw Error('Class assignment required');
  course=data==='teacher'?null:data;
 }
 const prefix=course?'classes/'+course+'/':'';
 const r=await fetch('https://xocwzadyaiqqoavdfwtr.supabase.co/storage/v1/object/authenticated/cc-protected-content/'+prefix+encodeURIComponent(path),{headers:{Authorization:'Bearer '+s.session.access_token,apikey:'sb_publishable_PHdWh-OsGkPZtietctKbBA_SGaXJmbi'},credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(90000)});if(!r.ok)throw Error('Private storage returned HTTP '+r.status);r.ccPaidTrack=course;return r;
},async script(path){return this.execute(await this.read(path))},async execute(r){const url=URL.createObjectURL(new Blob([await r.arrayBuffer()],{type:'text/javascript'}));try{await new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=url;s.onload=()=>{s.remove();resolve()};s.onerror=()=>{s.remove();reject(Error('Private script unavailable'))};document.head.append(s)})}finally{URL.revokeObjectURL(url)}}});