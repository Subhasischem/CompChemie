'use strict';
window.CCNotifications=(()=>{
async function refresh({db,el,check,run,openClass,valid}){
const host=document.getElementById('notificationBody');if(!host)return;
const r=await db.rpc('cc_notification_feed');if(!valid())return;
host.replaceChildren();
if(r.error){host.append(el('p',['PGRST202','42883'].includes(r.error.code)?'Notification centre requires the Phase 16.6 SQL migration.':'Notifications unavailable. Refresh to retry.'));return}
const events=r.data||[],unread=events.filter(n=>!n.is_read).length;
const summary=el('p',unread+' unread · '+events.length+' recent notifications');summary.setAttribute('role','status');host.append(summary);
const actions=el('div'),mark=el('button','Mark all as read'),filter=el('select');mark.type='button';mark.disabled=!unread;filter.setAttribute('aria-label','Filter notifications');for(const [v,t] of [['all','All notifications'],['unread','Unread only'],['announcement','Announcements'],['assignment','Assignments'],['exam','Examinations'],['reminders','Reminders'],['result','Results']])filter.add(new Option(t,v));actions.append(filter,mark);host.append(actions);
const list=el('div');host.append(list);
function paint(){list.replaceChildren();const rows=events.filter(n=>filter.value==='all'||filter.value==='unread'&&!n.is_read||filter.value===n.kind||filter.value==='reminders'&&['deadline','exam reminder'].includes(n.kind));if(!rows.length)list.append(el('p','No notifications in this view.'));for(const n of rows){const item=el('article');item.className='cc-notice'+(n.is_read?'':' cc-notice-unread');const meta=el('small',n.kind.toUpperCase()+' · '+(n.is_read?'Read':'Unread'));item.append(meta,el('h4',n.title),el('p',n.class_title),el('p',n.body),el('small',new Date(n.event_at).toLocaleString()));const go=el('button','Open classroom');go.type='button';go.onclick=()=>run(async()=>{if(!valid())return;await openClass(n.class_id)});item.append(go);if(!n.is_read){const b=el('button','Mark as read');b.type='button';b.onclick=()=>run(async()=>{if(!valid())return;check(await db.rpc('cc_mark_notification_read',{key:n.event_key}));await refresh({db,el,check,run,openClass,valid})});item.append(b)}list.append(item)}}
filter.onchange=paint;mark.onclick=()=>run(async()=>{if(!valid())return;check(await db.rpc('cc_mark_all_notifications_read'));await refresh({db,el,check,run,openClass,valid})});paint()
}
function creator({box,c,db,el,field,submit,check,say,refresh}){
const sec=el('section');sec.className='cc-class-item';sec.append(el('h3','Classroom announcements'),el('p','Publish a notice to current and future members of this classroom. Do not include private student information.'));const f=el('form'),title=field(f,'Announcement title','input',100),body=field(f,'Announcement message','textarea',2000);submit(f,'Publish announcement',async()=>{if(!confirm('Publish this announcement to the classroom?'))return;check(await db.rpc('cc_publish_announcement',{cid:c.id,heading:title.value.trim(),message:body.value.trim()}));title.value='';body.value='';await refresh();say('Announcement published.')});sec.append(f);box.append(sec)
}
return {refresh,creator};
})();
