'use strict';
(()=>{
const free={
 "wb10-1": [
  "Balance Mg + O₂ → MgO. Explain why magnesium is oxidised.",
  "Give the condensed structure of propene. How does it affect bromine water?",
  "Write the equation for complete neutralisation of H₂SO₄ by NaOH. Name the salt.",
  "State Boyle’s law for a fixed mass of gas. Describe the P against 1/V graph at constant temperature.",
  "An element has atomic number 11. Give its shell arrangement and formula of its chloride.",
  "A gas occupies 6 L at 2 atm. Calculate its volume at 3 atm at fixed temperature and explain the trend.",
  "A sample contains 22 g CO₂. Find moles of CO₂ and moles of oxygen atoms. Use C = 12, O = 16.",
  "A 2 Ω coil carries 2 A. Find the voltage and power.",
  "A convex lens has focal length 20 cm. Find its power and state its effect on parallel rays.",
  "Give the mass and atomic numbers after alpha emission from a nucleus with A = 222 and Z = 90."
 ],
 "cb10-1": [
  "Write the equation for thermal decomposition of calcium carbonate. How can the gas be identified?",
  "Name the products of esterification of ethanol with ethanoic acid. Give the ester formula.",
  "Write the equation for complete neutralisation of H₂SO₄ by NaOH. Name the salt.",
  "Why does soap form scum in hard water? Suggest an alternative.",
  "Part of a destarched leaf is covered before exposure to sunlight. Predict both colours after decolourisation and iodine testing.",
  "Why are decomposers important? Give a consequence if their activity stops.",
  "Two 18 Ω resistors are in parallel across 27 V. Find equivalent resistance and total current.",
  "The speed of light in a medium is 2 × 10⁸ m/s. Find its refractive index using c = 3 × 10⁸ m/s. Does frequency change on entry?",
  "A food chain starts with 9000 J stored by plants. Estimate energy at the next two levels using the 10% rule.",
  "An object of height 9 cm gives a real inverted image of height 18 cm through a lens. Find signed magnification and identify the lens."
 ],
 "ic10-1": [
  "Write the equation for mixing aqueous BaCl₂ and Na₂SO₄. Identify the precipitate.",
  "Write both structural isomers of C₄H₁₀ as condensed formulae.",
  "Write the equation for complete neutralisation of H₂SO₄ by NaOH. Name the salt.",
  "Give the half-equations at both electrodes during electrolysis of molten lead bromide.",
  "An element has atomic number 20. Give its shell arrangement and formula of its chloride.",
  "A sample contains 176 g CO₂. Find moles of CO₂ and moles of oxygen atoms. Use C = 12, O = 16.",
  "Name a greenhouse gas released by fossil fuels. Explain its interaction with outgoing radiation.",
  "A gas occupies 8960 mL at STP. Find moles and the number of molecules using 22.4 L/mol and Nₐ = 6.02 × 10²³/mol.",
  "Calculate the mass of MgO formed by complete combustion of 192 g Mg. Write the reaction. Mg = 24, O = 16.",
  "An alkane has 2 carbon atoms. Deduce its molecular formula and name the straight-chain compound."
 ],
 "wb12-1": [
  "A standard cell uses Zn²⁺/Zn (-0.76 V) and Cu²⁺/Cu (+0.34 V). Identify the cathode and calculate E°cell from these reduction potentials.",
  "A first-order reaction has a half-life of 2 min. Find k using ln 2 = 0.693 and the time for 87.5% conversion.",
  "Why is Zn²⁺ colourless but aqueous Cu²⁺ coloured? Refer to electron configurations.",
  "Determine the oxidation state and coordination number of the metal in [Co(NH₃)₆]Cl₃. Show the charge balance.",
  "How would Tollens’ reagent distinguish ethanal from propanone? Explain the result.",
  "Why is aniline less basic than methylamine? Refer to the nitrogen lone pair.",
  "For rate = k[A]²[B], multiply [A] by 2 and halve [B]. Find the rate factor and units of k for rate in mol L⁻¹ s⁻¹.",
  "An aqueous Cu²⁺ solution is electrolysed with 2 A for 965 s at 100% efficiency. Find charge and copper mass. F = 96500 C mol⁻¹, Cu = 63.5.",
  "For a high-spin d3 octahedral ion find the unpaired electron count and spin-only moment. Use μ = √[u(u+2)] BM.",
  "A 2 g sample of pure ethanal is fully oxidised to ethanoic acid. Find moles of ethanal and acid mass. Molar masses are 44 and 60 g/mol respectively."
 ],
 "cb12-1": [
  "A standard cell uses Sn²⁺/Sn (-0.14 V) and Cu²⁺/Cu (+0.34 V). Identify the cathode and calculate E°cell from these reduction potentials.",
  "A first-order reaction has a half-life of 9 min. Find k using ln 2 = 0.693 and the time for 87.5% conversion.",
  "Why do transition metals have variable oxidation states? Give an example.",
  "Determine the oxidation state and coordination number of the metal in [Pt(NH₃)₂Cl₂]. Show the charge balance.",
  "Why does ethanal undergo aldol addition? Give the product before dehydration.",
  "Why is aniline less basic than methylamine? Refer to the nitrogen lone pair.",
  "For rate = k[A]²[B], multiply [A] by 9 and halve [B]. Find the rate factor and units of k for rate in mol L⁻¹ s⁻¹.",
  "Name the linkage joining amino acids. Show its structure and identify the eliminated molecule.",
  "Dissolve 81 g glucose in 500 g water. Find molality and freezing point depression. M = 180 g/mol, Kf = 1.86 K kg mol⁻¹.",
  "At 300 K a solution contains 9 mmol of an ideal non-electrolyte in 500 mL. Find its molarity and osmotic pressure. R = 0.082 L atm mol⁻¹ K⁻¹."
 ],
 "ic12-1": [
  "A standard cell uses Mg²⁺/Mg (-2.37 V) and Cu²⁺/Cu (+0.34 V). Identify the cathode and calculate E°cell from these reduction potentials.",
  "A first-order reaction has a half-life of 16 min. Find k using ln 2 = 0.693 and the time for 87.5% conversion.",
  "Why do many transition metals act as catalysts? Give two reasons.",
  "Determine the oxidation state and coordination number of the metal in [Cr(H₂O)₄Cl₂]Cl. Show the charge balance.",
  "Write the product of reducing propanone with NaBH₄ followed by water. Classify the product.",
  "Why is aniline less basic than methylamine? Refer to the nitrogen lone pair.",
  "For rate = k[A]²[B], multiply [A] by 16 and halve [B]. Find the rate factor and units of k for rate in mol L⁻¹ s⁻¹.",
  "Give the products of anisole with hot HI. State which C–O bond breaks.",
  "Dissolve 144 g glucose in 500 g water. Find molality and freezing point depression. M = 180 g/mol, Kf = 1.86 K kg mol⁻¹.",
  "At 300 K a solution contains 16 mmol of an ideal non-electrolyte in 500 mL. Find its molarity and osmotic pressure. R = 0.082 L atm mol⁻¹ K⁻¹."
 ]
};
const labels={wb10:'WBBSE · Physical Science',cb10:'CBSE · Science',ic10:'ICSE · Chemistry',wb12:'WBCHSE · Chemistry · Semester IV',cb12:'CBSE · Chemistry',ic12:'ISC · Chemistry'};
const $=id=>document.getElementById(id);
let sequence=0,client,loading;
function account(){
 if(!loading)loading=new Promise((resolve,reject)=>{
  const s=document.createElement('script');
  s.src='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0';
  s.onerror=()=>reject(Error('Account service unavailable. Check your connection and retry.'));
  s.onload=()=>resolve();
  document.head.append(s);
 });
 return loading.catch(e=>{loading=null;throw e});
}
async function privatePaper(id){
 await account();
 if(!client){
  client=window.supabase.createClient('https://xocwzadyaiqqoavdfwtr.supabase.co','sb_publishable_PHdWh-OsGkPZtietctKbBA_SGaXJmbi');
  client.auth.onAuthStateChange((event)=>{
   if(['SIGNED_OUT','SIGNED_IN','USER_UPDATED'].includes(event)&&restricted())setTimeout(render,0);
  });
 }
 const {data:s,error:e}=await client.auth.getSession();
 if(e||!s?.session){return null}
 const {data:status,error:err}=await client.rpc('cc_membership_status');
 if(err)throw Error('Could not verify membership. Please retry.');
 if(!['active','admin'].includes(status)){return null}
 if(status==='active'){
  const {data:course,error:courseError}=await client.rpc('cc_paid_track');
  if(courseError||!course||course!=='teacher'&&course!==id.split('-')[0].slice(2))return null;
 }
 const {data,error}=await client.from('cc_booster_2027').select('items').eq('paper_id',id).maybeSingle();
 if(error||!Array.isArray(data?.items)||data.items.length!==10||
    !data.items.every(q=>Array.isArray(q)&&q.length===2&&q.every(v=>typeof v==='string'&&v.length)))
    throw Error('This member paper is unavailable. Retry or contact your administrator.');
 return data.items;
}

const url=new URL(location.href);
let track=Object.hasOwn(labels,url.searchParams.get('track'))?url.searchParams.get('track'):'cb10';
let number=/^[1-6]$/.test(url.searchParams.get('paper'))?Number(url.searchParams.get('paper')):1;
let key=false;
const restricted=()=>key||number!==1;
$('board').value=track.slice(0,2);
$('grade').value=track.slice(2);
for(let i=1;i<=6;i++){
 const b=document.createElement('button'),s=document.createElement('span');
 b.textContent='Paper '+i;s.textContent=i===1?'Free':'Members';b.append(s);
 b.onclick=()=>{number=i;key=false;render()};$('sets').append(b);
}
function clear(){
 sequence++;$('sheet').hidden=true;$('questions').replaceChildren();
 $('print').hidden=true;$('message').textContent='';$('note').textContent='';$('login').hidden=true;
}
async function render(){
 clear();const now=sequence,id=track+'-'+number;
 const share=new URL('./booster.html',location.href);
 share.searchParams.set('track',track);share.searchParams.set('paper',number);
 history.replaceState(null,'',share.href);
 const heading=labels[track]+' · Class '+track.slice(2);
 $('track').textContent=heading;
 $('title').textContent='Paper '+number+' · '+(key?'Solutions':'Questions');
 document.title='Final Exam Booster 2027 · '+heading+' · Paper '+number;
 $('wa').href='https://wa.me/?text='+encodeURIComponent(document.title+' · '+(number===1?'Free practice':'Membership required')+' '+share.href);
 $('copy').onclick=async()=>{try{await navigator.clipboard.writeText(share.href);if(now===sequence)$('note').textContent='Paper link copied.'}catch{if(now===sequence)$('note').textContent=share.href}};
 Array.from($('sets').children).forEach((b,i)=>b.setAttribute('aria-pressed',String(i+1===number)));
 $('paper').setAttribute('aria-pressed',String(!key));$('key').setAttribute('aria-pressed',String(key));
 try{
  let rows;
  if(!restricted())rows=free[id].map(q=>[q]);
  else{
   $('message').textContent='Checking membership…';
   rows=await privatePaper(id);
   if(now!==sequence)return;
   if(!rows){$('message').textContent='Sign in with paid access for this class to open '+(key?'solutions.':'this paper.')+' Paper 1 questions are free.';$('login').hidden=false;return}
  }
  $('message').textContent='';
  $('instructions').textContent=key?'20 marks · Allow one mark per correct step or point. Accept equivalent reasoning.':'30 minutes · 20 marks · Attempt all 10 questions. Each carries 2 marks. Show your working.';
  for(const [question,answer] of rows){
   const li=document.createElement('li');li.textContent=question;
   if(key){const p=document.createElement('p');p.textContent=answer;li.append(p)}
   $('questions').append(li);
  }
  $('sheet').hidden=false;$('print').hidden=false;
 }catch(e){if(now===sequence){$('message').textContent='Unable to open this paper. Check your connection or contact your administrator.';$('login').hidden=false}}
}
$('board').onchange=$('grade').onchange=()=>{track=$('board').value+$('grade').value;number=1;key=false;render()};
$('key').onclick=()=>{key=true;render()};
$('paper').onclick=()=>{key=false;render()};
$('retry').onclick=()=>render();
$('print').onclick=()=>window.print();
window.addEventListener('pagehide',()=>{if(restricted())clear()});
window.addEventListener('pageshow',e=>{if(e.persisted)render()});
window.addEventListener('offline',()=>{if(restricted()){clear();$('message').textContent='Reconnect to check membership.'}});
window.addEventListener('online',()=>{if(restricted())render()});
document.addEventListener('visibilitychange',()=>{if(restricted()){if(document.hidden)clear();else render()}});
setInterval(()=>{if(restricted()&&!document.hidden&&!$('sheet').hidden)render()},60000);
render();
})();