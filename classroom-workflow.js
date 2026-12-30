'use strict';
(function(root){
  const stale=()=>Object.assign(new Error('Classroom session changed. Refresh and try again.'),{code:'CC_STALE'});
  // Guard both invocation and resolution of Supabase's lazy thenable queries.
  function scopedDb(db,valid){
    const assert=()=>{if(!valid())throw stale()};
    const wrap=q=>new Proxy(q,{get(target,key){
      if(key==='then')return (resolve,reject)=>Promise.resolve().then(()=>{assert();return target}).then(value=>{assert();return value}).then(resolve,reject);
      const value=Reflect.get(target,key,target);
      if(typeof value!=='function')return value;
      return (...args)=>{assert();const next=value.apply(target,args);return next&&typeof next.then==='function'?wrap(next):next};
    }});
    return {from(...args){assert();return wrap(db.from(...args))},rpc(...args){assert();return wrap(db.rpc(...args))}};
  }
  function schedule(opens,due,now=Date.now()){
    const start=opens?new Date(opens):null,end=due?new Date(due):null;
    if(start&&!Number.isFinite(+start)||end&&!Number.isFinite(+end))throw Error('Enter a valid date and time.');
    if(end&&(+end<=now||start&&+end<=+start))throw Error('Deadline must be in the future and after the opening time.');
    return {opens_at:start?.toISOString()||null,due_at:end?.toISOString()||null};
  }
  function state(a,now=Date.now()){
    if(a.opens_at&&Date.parse(a.opens_at)>now)return 'Scheduled';
    if(a.due_at&&Date.parse(a.due_at)<now)return 'Closed';
    return 'Open';
  }
  function scope({assignments,submissions,grades,members,id,owner}){
    const ids=new Set(assignments.map(a=>a.id)),students=new Set(owner?members.map(m=>m.student_id):[id]);
    const ss=submissions.filter(s=>ids.has(s.assignment_id)&&students.has(s.student_id));
    const keys=new Set(ss.map(s=>s.assignment_id+':'+s.student_id));
    return {submissions:ss,grades:grades.filter(g=>keys.has(g.assignment_id+':'+g.student_id)&&(owner||g.published===true))};
  }
  function overview(assignments,submissions,members,grades,now=Date.now()){
    const released=assignments.filter(a=>state(a,now)!=='Scheduled'),ids=new Set(released.map(a=>a.id));
    const ss=submissions.filter(s=>ids.has(s.assignment_id)),expected=released.length*members.length;
    const graded=new Set(grades.map(g=>g.assignment_id+':'+g.student_id));
    return {scheduled:assignments.length-released.length,open:released.filter(a=>state(a,now)==='Open').length,closed:released.filter(a=>state(a,now)==='Closed').length,submitted:ss.length,expected,ungraded:ss.filter(s=>!graded.has(s.assignment_id+':'+s.student_id)).length};
  }
  function dateLocal(now=new Date()){return new Date(+now+330*60000).toISOString().slice(0,10)}
  const api={scopedDb,schedule,state,scope,overview,dateLocal};if(typeof module!=='undefined')module.exports=api;else root.CCClassWorkflow=api;
})(typeof window!=='undefined'?window:globalThis);
