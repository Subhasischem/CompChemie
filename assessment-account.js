'use strict';
// Load before protected bank bootstrap. An account change invalidates the loaded
// bank and attempt, even if a different account can also access the site.
(()=>{
 let id=null,initialised=false,revision=0,resolveReady;
 const ready=new Promise(resolve=>{resolveReady=resolve});
 window.CCAssessAccount=Object.freeze({account:()=>id,ready});
 if(!window.supabase){initialised=true;resolveReady(null);return}
 const client=window.supabase.createClient('https://xocwzadyaiqqoavdfwtr.supabase.co','sb_publishable_PHdWh-OsGkPZtietctKbBA_SGaXJmbi');
 function set(session){
   const next=typeof session?.user?.id==='string'&&session.user.id?session.user.id:null;
   if(!initialised){id=next;initialised=true;resolveReady(id);return}
   if(next===id)return;
   id=null;document.documentElement.removeAttribute('data-cc-access');
   const main=document.querySelector('main');if(main){main.hidden=true;main.inert=true}
   window.dispatchEvent(new Event('cc-assessment-account-changed'));
   // Never reuse a bank loaded under the previous account/class.
   location.reload();
 }
 client.auth.onAuthStateChange((_event,session)=>{revision++;set(session)});
 const ticket=revision;
 client.auth.getSession().then(r=>{if(ticket===revision)set(r.error?null:r.data?.session)}).catch(()=>{if(ticket===revision)set(null)});
})();
