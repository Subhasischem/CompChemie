import test from "node:test";
import assert from "node:assert/strict";
import {withSecurityTelemetry} from "../supabase/functions/chemistry-ai/security-telemetry.mjs";
import {createHandler,limits} from "../supabase/functions/chemistry-ai/handler.mjs";
const origin="https://subhasischem.github.io";
const question={mode:"numeric",language:"en",prompt:"Calculate molar mass."};
const ENV={SUPABASE_URL:"https://example.invalid",SUPABASE_ANON_KEY:"public-fixture",SUPABASE_SERVICE_ROLE_KEY:"secret-fixture",OPENAI_API_KEY:"provider-fixture",CC_AI_GLOBAL_DAILY_LIMIT:"25"};
const validUser={id:"verified-user",email_confirmed_at:"2026-01-01"};
const response=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json"}});
function req(body=question,opts={}){
  const {headers={},...rest}=opts;
  return new Request(origin+"/functions/v1/chemistry-ai",{method:"POST",headers:{origin,authorization:"Bearer synthetic-jwt","Content-Type":"application/json",...headers},body:JSON.stringify(body),...rest});
}
function fixture(options={}){
  const calls=[];
  const env=name=>({...ENV,...options.env})[name];
  const fetcher=async(input,init)=>{
    calls.push({kind:"fetch",url:String(input),init});
    if(String(input).startsWith(ENV.SUPABASE_URL)){
      if(options.stallBackend)return new Promise((resolve,reject)=>{
        const keep=setTimeout(()=>reject(Error("timeout failure")),200);
        init.signal.addEventListener("abort",()=>{clearTimeout(keep);reject(init.signal.reason);},{once:true});
      });
      return response({});
    }
    if(options.provider) return options.provider();
    return response({output:[{content:[{type:"output_text",text:"Answer."}]}],status:"completed"});
  };
  const createClient=(url,key,config)=>{
    calls.push({kind:"client",url,key,config});
    return {auth:{getUser:async token=>{
      calls.push({kind:"auth",key,token});
      await config.global.fetch(url+"/auth/v1/user");
      return {data:{user:"user" in options?options.user:validUser},error:options.authError};
    }},rpc:async(name,args)=>{
      calls.push({kind:"rpc",key,name,args});
      await config.global.fetch(url+"/rest/v1/rpc/"+name);
      if(name==="cc_workspace_role")return {data:"role" in options?options.role:"reviewed_student",error:options.roleError};
      if(name==="cc_ai_reserve_request")return {data:"quota" in options?options.quota:"allowed",error:options.quotaError};
      throw Error("unexpected RPC");
    }};
  };
  const records=[];
  const handle=withSecurityTelemetry(createHandler({env,createClient,fetcher,timeouts:options.timeouts}),{write:line=>records.push(JSON.parse(line))});
  return {handle,calls,records};
}
const providerCalls=f=>f.calls.filter(c=>c.kind==="fetch"&&c.url==="https://api.openai.com/v1/responses");
const elevated=f=>f.calls.filter(c=>c.kind==="client"&&c.key===ENV.SUPABASE_SERVICE_ROLE_KEY);
const status=async(f,r,expected)=>assert.equal((await f.handle(r)).status,expected);

test("origin, method, preflight, missing token and media type are rejected before upstream calls",async()=>{
  const f=fixture();
  await status(f,req(question,{headers:{origin:"https://evil.invalid"}}),403);
  await status(f,new Request(origin,{method:"GET",headers:{origin}}),405);
  const preflight=await f.handle(new Request(origin,{method:"OPTIONS",headers:{origin}}));
  assert.equal(preflight.status,204);assert.equal(preflight.headers.get("Access-Control-Allow-Origin"),origin);
  for(const authorization of ["","Basic abc","Bearer x y","Bearer a,b"])await status(f,req(question,{headers:{authorization}}),401);
  await status(f,req(question,{headers:{"Content-Type":"text/plain"}}),415);
  assert.equal(f.calls.length,0);
});
test("missing server-side public key fails closed before any client or provider",async()=>{
  const f=fixture({env:{SUPABASE_ANON_KEY:undefined}});await status(f,req(),503);assert.equal(f.calls.length,0);
});
test("malformed JSON, UTF-8, unsupported fields, invalid modes and oversized input fail before Auth",async()=>{
  const f=fixture();
  for(const body of [null,[],{...question,mode:"__proto__"},{...question,language:"fr"},{...question,prompt:" "},{...question,prompt:"a".repeat(6001)},{...question,user_id:"spoofed"}]) await status(f,req(body),400);
  await status(f,req(question,{body:"{"}),400);
  await status(f,req(question,{body:new Uint8Array([0xff,0xfe])}),400);
  await status(f,req(question,{headers:{"content-length":String(limits.requestBytes+1)}}),413);
  await status(f,req(question,{body:"a".repeat(limits.requestBytes+1)}),413);
  assert.equal(f.calls.length,0);
});
test("stalled request body is cancelled within request deadline",async()=>{
  let cancelled=false;
  const f=fixture({timeouts:{bodyMs:20}});
  const stream=new ReadableStream({start(controller){controller.enqueue(new TextEncoder().encode("{"));},cancel(){cancelled=true;}});
  const r=req(question,{body:stream,duplex:"half"});
  await status(f,r,408);assert.equal(cancelled,true);assert.equal(f.calls.length,0);
});
test("byte signatures, mode, encoding and decoded image limit are validated",async()=>{
  const f=fixture();
  const photo={mode:"photo",language:"bn",prompt:""};
  const png=Buffer.from([137,80,78,71,13,10,26,10,0,0,0,0]);
  const image="data:image/png;base64,"+png.toString("base64");
  for(const body of [photo,{...photo,image:"data:image/png;base64,"+Buffer.from("not an image").toString("base64")},{...photo,image:image+"="},{...photo,image:image+"\n"},{...photo,image:image.replace("image/png","image/jpeg")},{...photo,image:"data:image/png;base64,"+Buffer.concat([png,Buffer.alloc(limits.imageBytes)]).toString("base64")},{...question,image}])await status(f,req(body),400);
  assert.equal(f.calls.length,0);
  await status(f,req({...photo,image}),200);
  const sent=JSON.parse(providerCalls(f)[0].init.body);
  assert.equal(sent.input[0].content[1].image_url,image);
  assert.equal(sent.store,false);
});
test("valid requests authenticate with public key, check membership, then reserve quota with verified identity",async()=>{
  const f=fixture();const res=await f.handle(req());
  assert.equal(res.status,200);assert.deepEqual(await res.json(),{answer:"Answer.",truncated:false});
  assert.equal(res.headers.get("Cache-Control"),"no-store");assert.equal(res.headers.get("X-Content-Type-Options"),"nosniff");
  const auth=f.calls.find(c=>c.kind==="auth");assert.equal(auth.key,ENV.SUPABASE_ANON_KEY);assert.equal(auth.token,"synthetic-jwt");
  assert.equal(f.calls.find(c=>c.kind==="rpc"&&c.name==="cc_workspace_role").key,ENV.SUPABASE_ANON_KEY);
  assert.equal(elevated(f).length,1);
  assert.equal(elevated(f)[0].config.global.headers,undefined);
  assert.deepEqual(f.calls.find(c=>c.kind==="rpc"&&c.name==="cc_ai_reserve_request").args,{p_user:validUser.id,p_daily_limit:25});
  assert.equal(f.calls.find(c=>c.kind==="rpc"&&c.name==="cc_ai_reserve_request").key,ENV.SUPABASE_SERVICE_ROLE_KEY);
  const p=providerCalls(f)[0];assert.equal(p.init.headers.Authorization,"Bearer "+ENV.OPENAI_API_KEY);
  assert.equal(p.init.redirect,"error");assert.ok(p.init.signal instanceof AbortSignal);
  for(const c of f.calls.filter(c=>c.kind==="fetch"))assert.equal(c.init.redirect,"error");
  assert.equal(JSON.parse(p.init.body).store,false);
  assert.equal(JSON.parse(p.init.body).max_output_tokens,1400);
  assert.ok(!p.init.body.includes("synthetic-jwt")&&!p.init.body.includes(ENV.SUPABASE_SERVICE_ROLE_KEY));
});
test("invalid identity or current membership never constructs service client or calls provider",async()=>{
  for(const [options,expected] of [[{user:null},401],[{user:{id:"verified-user"}},401],[{authError:Error("internal")},401],[{roleError:Error("internal")},503],...["pending","expired","revoked","unassigned","revision_student","denied",null,true].map(role=>[{role},403])]){
    const f=fixture(options);await status(f,req(),expected);assert.equal(elevated(f).length,0);assert.equal(providerCalls(f).length,0);
  }
  await status(fixture({role:"admin"}),req(),200);
});
test("quota exhaustion or malformed quota result never reaches provider",async()=>{
  for(const [options,expected] of [[{quota:"user_limit"},429],[{quota:"global_limit"},429],[{quota:false},503],[{quota:null},503],[{quota:"true"},503],[{quotaError:Error("secret-fixture")},503]]){
    const f=fixture(options);const r=await f.handle(req());assert.equal(r.status,expected);assert.equal(providerCalls(f).length,0);assert.ok(!(await r.text()).includes("secret-fixture"));
  }
});
test("backend calls carry cancellation deadline; timed out auth never starts quota",async()=>{
  const f=fixture({stallBackend:true,timeouts:{backendMs:15}});await status(f,req(),503);assert.equal(elevated(f).length,0);assert.equal(providerCalls(f).length,0);
});
test("provider error, malformed or excessive responses return bounded generic errors",async()=>{
  const providers=[()=>response({error:"provider-fixture"},401),()=>new Response("secret-fixture"),()=>response({output:null}),()=>response({output:[{content:[{type:"output_text",text:42}]}]}),()=>response({output:[{content:[{type:"output_text",text:"a".repeat(limits.providerBytes)}]}]})];
  for(const provider of providers){const f=fixture({provider});const r=await f.handle(req());assert.equal(r.status,502);assert.ok(!(await r.text()).includes("fixture"));}
  const f=fixture({provider:()=>response({output:[{content:[{type:"output_text",text:"Partial."}]}],status:"incomplete"})});
  assert.deepEqual(await (await f.handle(req())).json(),{answer:"Partial.",truncated:true});
});
test("stalled provider body is cancelled and sanitized",async()=>{
  let cancelled=false;
  const f=fixture({timeouts:{providerBodyMs:20},provider:()=>new Response(new ReadableStream({start(c){c.enqueue(new TextEncoder().encode("{"));},cancel(){cancelled=true;}}),{headers:{"Content-Type":"application/json"}})});
  await status(f,req(),502);assert.equal(cancelled,true);
});

test("combined role, quota, validation and telemetry all fail closed",async()=>{
  for(const [options,expected,event] of [[{role:"revision_student"},403,"access_denied"],[{quota:"global_limit"},429,"quota_denied"],[{quota:"user_limit"},429,"quota_denied"],[{env:{CC_AI_GLOBAL_DAILY_LIMIT:"0"}},503,"backend_failure"]]){
    const f=fixture(options);await status(f,req(),expected);assert.equal(providerCalls(f).length,0);
    assert.deepEqual(Object.keys(f.records[0]).sort(),["at","outcome","schema","service"]);assert.equal(f.records[0].outcome,event);
    if(expected!==429)assert.equal(elevated(f).length,0);
  }
  const f=fixture({role:"teacher"});await status(f,req(),200);assert.equal(f.records[0].outcome,"success");
  assert.deepEqual(f.calls.filter(c=>c.kind==="rpc").map(c=>c.name),["cc_workspace_role","cc_ai_reserve_request"]);
});
