'use strict';
(()=>{
const $=id=>document.getElementById(id),status=t=>$('aiStatus').textContent=t;
const calc=window.CCAILearn;
for(const [value,spec] of Object.entries(calc.specs))$('calcKind').add(new Option(spec.label,value));
function fields(){
  $('calcFields').replaceChildren();$('calcResult').textContent='';
  for(const [name,unit] of calc.specs[$('calcKind').value].fields){
    const label=document.createElement('label'),input=document.createElement('input');
    label.textContent=name+' ('+unit+')';input.type='number';input.step='any';input.required=true;label.append(input);$('calcFields').append(label);
  }
}
$('calcKind').onchange=fields;fields();
$('calcForm').onsubmit=e=>{e.preventDefault();try{const r=calc.calculate($('calcKind').value,[...$('calcFields').querySelectorAll('input')].map(x=>x.value));$('calcResult').textContent=r.formula+' = '+r.formatted+' '+r.unit+' (rounded to six significant digits). '+r.note}catch(err){$('calcResult').textContent=err.message}};
if(!window.supabase){status('AI account service unavailable. The calculator still works.');return}
const client=window.supabase.createClient('https://xocwzadyaiqqoavdfwtr.supabase.co','sb_publishable_PHdWh-OsGkPZtietctKbBA_SGaXJmbi');
let session=null,pending=null,epoch=0,preview=null;
const inputIds=['mode','language','level','board','topic','strategy','prompt','photo','consent','suggest'];
const active=()=>!!(session?.user?.id&&session?.access_token);
function update(){
  $('ask').disabled=!active()||!!pending;
  for(const id of inputIds)$(id).disabled=!!pending;
  $('strategy').disabled=!!pending||$('mode').value==='worksheet';
}
function clearImage(){if(preview)URL.revokeObjectURL(preview);preview=null;$('photo').value='';$('preview').removeAttribute('src');$('preview').hidden=true}
function clearResponse(){$('answer').textContent='';$('answerNote').textContent='';$('answerBox').hidden=true}
function reset(){epoch++;pending=null;clearImage();clearResponse();$('aiForm').reset();$('consent').checked=false;fields();modeUI();update()}
function ready(){status(active()?'Ready. Choose how you want to learn.':'Sign in with your verified account to use AI Studio.')}
client.auth.onAuthStateChange((_event,s)=>{const changed=session?.user?.id!==s?.user?.id;session=s;if(changed){reset();ready()}else if(!pending){update();ready()}});
function modeUI(){
  const m=$('mode').value;$('photoWrap').hidden=m!=='photo';if(m!=='photo')clearImage();
  if(m==='worksheet')$('strategy').value='full';
  $('prompt').placeholder=m==='worksheet'?'Example: Class 12 CBSE, Solutions, 25 marks, mixed difficulty, include answer key':$('strategy').value==='check'?'Enter the question and your attempted solution…':'Enter your chemistry question…';
  update();
}
$('mode').onchange=modeUI;$('strategy').onchange=modeUI;modeUI();
$('suggest').onclick=()=>{$('prompt').value=calc.suggested($('topic').value);$('prompt').focus()};
$('clearAI').onclick=()=>{const had=!!pending;reset();status(had?'Cleared. The previous request may still consume quota.':active()?'Question and response cleared.':'Sign in to use AI Studio.')};
$('photo').onchange=()=>{if(preview)URL.revokeObjectURL(preview);preview=null;const f=$('photo').files[0];$('preview').hidden=!f;$('preview').removeAttribute('src');if(f){preview=URL.createObjectURL(f);$('preview').src=preview}};
async function safeImage(file){
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>2000000)throw Error('Choose JPEG, PNG or WebP under 2 MB.');
  const image=await createImageBitmap(file);
  try{
    if(!image.width||!image.height||image.width*image.height>25000000)throw Error('Image too large; crop the question first.');
    const scale=Math.min(1,2400/Math.max(image.width,image.height)),canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));
    const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
    let data=canvas.toDataURL('image/png');if(data.length>2666660)data=canvas.toDataURL('image/jpeg',.9);
    if(!/^data:image\/(png|jpeg);base64,/.test(data)||data.length>2666660)throw Error('Crop the question to a smaller image.');
    return data;
  }finally{image.close()}
}
$('aiForm').onsubmit=async e=>{
  e.preventDefault();if(!active()||pending||!$('consent').checked)return;
  const mode=$('mode').value,prompt=$('prompt').value.trim(),f=mode==='photo'?$('photo').files[0]:null;
  if(mode==='photo'&&!f){status('Choose a question image first.');return}
  if(!prompt&&!f){status('Enter a question first.');return}
  const body={mode,prompt,language:$('language').value,level:$('level').value,board:$('board').value,topic:$('topic').value,strategy:$('strategy').value};
  // Older endpoints only read the question. Include the visible choices in that input.
  const preferences=['strategy','level','board','topic'].map(id=>$(id).selectedOptions[0].textContent).join(' · ');
  body.prompt=preferences+'\n'+(prompt||'Help me with the photographed question.');
  if(body.prompt.length>6000){status('Shorten the question by '+(body.prompt.length-6000)+' characters to include your learning preferences.');return}
  const token=session.access_token,id=session.user.id,ticket=epoch,request={};pending=request;
  const valid=()=>ticket===epoch&&pending===request&&session?.user?.id===id;
  clearResponse();update();status('Generating chemistry explanation…');
  try{
    if(f)body.image=await safeImage(f);
    if(!valid())return;
    // Bind this request to the account that provided consent, not a later login.
    const {data,error}=await client.functions.invoke('chemistry-ai',{body,headers:{Authorization:'Bearer '+token}});
    if(!valid())return;
    if(error){let msg;try{msg=(await error.context.json()).error}catch{}throw Error(msg||'AI backend unavailable. Ask the administrator to activate it.')}
    if(typeof data?.answer!=='string'||!data.answer.trim())throw Error(data?.error||'No answer returned');
    $('answer').textContent=data.answer;
    $('answerNote').textContent=data.truncated?'Response reached its output limit. Ask a more focused follow-up. AI-generated; check facts and calculations.':'AI-generated; verify calculations, equations and chemical facts.';
    $('answerBox').hidden=false;status('Response generated.');$('answerHeading').focus();
  }catch(err){if(valid())status(err.message||'AI request failed.')}
  finally{if(valid()){pending=null;$('consent').checked=false;update()}}
};
$('copy').onclick=async()=>{const ticket=epoch;if($('answerBox').hidden)return;try{await navigator.clipboard.writeText($('answer').textContent);if(epoch===ticket)$('answerNote').textContent='Copied. AI-generated; verify facts and calculations.'}catch{if(epoch===ticket)$('answerNote').textContent='Copy unavailable; select the text manually.'}};
$('download').onclick=()=>{if($('answerBox').hidden)return;const url=URL.createObjectURL(new Blob([$('answer').textContent],{type:'text/plain;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='CompChemie-AI-response.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
$('print').onclick=()=>{if(!$('answerBox').hidden)window.print()};
window.addEventListener('pagehide',reset);window.addEventListener('pageshow',e=>{if(e.persisted)ready()});
})();
