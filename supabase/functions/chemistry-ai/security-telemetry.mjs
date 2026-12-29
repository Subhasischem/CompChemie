// Privacy-preserving operational events. Do not inspect request/response bodies,
// auth headers, errors, IDs, query strings or user metadata.
const codes=new Set(["success","auth_denied","access_denied","quota_denied","invalid_request","backend_failure","other","log_suppressed"]);
const eventFor=status=>status>=200&&status<300?"success":status===401?"auth_denied":status===403?"access_denied":status===429?"quota_denied":status>=400&&status<500?"invalid_request":status>=500&&status<600?"backend_failure":"other";
export function withSecurityTelemetry(handler,{write=line=>console.log(line),clock=Date.now,limit=40}={}){
  let bucket=-1,count=0,suppressed=false;
  function emit(outcome){
    try{
      const now=clock(),current=Math.floor(now/10000);
      if(current!==bucket){bucket=current;count=0;suppressed=false;}
      if(count>=limit){
        if(suppressed)return;
        suppressed=true;outcome="log_suppressed";
      }else count++;
      write(JSON.stringify({schema:"cc-security-v1",service:"chemistry-ai",outcome,at:Math.floor(now/1000)*1000}));
    }catch{/* Monitoring failure must not alter authorization or responses. */}
  }
  return async req=>{
    try{
      const result=await handler(req);
      if(req.method!=="OPTIONS")emit(eventFor(result.status));
      return result;
    }catch(error){
      if(req.method!=="OPTIONS")emit("backend_failure");
      throw error;
    }
  };
}
// Review only events from the fixed schema; never echo or retain untrusted
// extra fields. A truncated/capped export is a lower bound, not a total.
export function summarizeSecurityEvents(events,now=Date.now()){
  const counts=Object.fromEntries([...codes].map(code=>[code,0]));
  let ignored=0;
  for(const e of events){
    if(!e||typeof e!=="object"||Array.isArray(e)||Object.keys(e).length!==4||
      e.schema!=="cc-security-v1"||e.service!=="chemistry-ai"||!codes.has(e.outcome)||
      !Number.isSafeInteger(e.at)||e.at%1000!==0)throw Error("Invalid security event schema");
    if(e.at<now-900000||e.at>now){ignored++;continue;}
    counts[e.outcome]++;
  }
  const signals=[
    ["access_denials",counts.auth_denied+counts.access_denied,20],
    ["quota_denials",counts.quota_denied,10],
    ["backend_failures",counts.backend_failure,5],
    ["invalid_requests",counts.invalid_request,25],
    ["log_suppression",counts.log_suppressed,1]
  ].map(([signal,observed,threshold])=>({signal,observed,threshold,attention:observed>=threshold}));
  return {window:"15 minutes",ignored,counts,signals};
}
