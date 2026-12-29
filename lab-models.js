'use strict';
(function(root){
 const finite=(...v)=>v.every(Number.isFinite);
 const requireRange=(ok)=>{if(!ok)throw new RangeError('Values outside the model domain.');};
 const R=.082057,KW=1e-14;
 function gas(n,T,V){requireRange(finite(n,T,V)&&n>=0&&T>0&&V>0);return n*R*T/V}
 function kinetics(order,a,k,t){requireRange([0,1,2].includes(order)&&finite(a,k,t)&&a>0&&k>0&&t>=0);
  const c=order===0?Math.max(0,a-k*t):order===1?a*Math.exp(-k*t):a/(1+k*a*t);
  return {c,rate:c===0?0:k*c**order,half:order===0?a/(2*k):order===1?Math.LN2/k:1/(k*a),unit:['mol L⁻¹ s⁻¹','s⁻¹','L mol⁻¹ s⁻¹'][order]};
 }
 function equilibrium(a,b,K){requireRange(finite(a,b,K)&&a>=0&&b>=0&&a+b>0&&K>0);
  const A=(a+b)/(1+K),B=a+b-A,Q=a===0?Infinity:b/a;
  return {A,B,Q,extent:a-A,direction:Math.abs(a-A)<1e-10?'At equilibrium':a>A?'Forward (A → B)':'Reverse (B → A)'};
 }
 // Concentrations in mol/L, volumes in mL. Model assumes additive volumes at 25 °C.
 function titration(ca,cb,va,vb,Ka=null){requireRange(finite(ca,cb,va,vb)&&ca>0&&cb>0&&va>0&&vb>=0&&(Ka===null||Number.isFinite(Ka)&&Ka>0));
  const ct=ca*va/(va+vb), sodium=cb*vb/(va+vb),eq=ca*va/cb;
  let ph;
  if(Ka===null){const d=ct-sodium,h=d>=0?(d+Math.hypot(d,2*Math.sqrt(KW)))/2:2*KW/(Math.hypot(d,2*Math.sqrt(KW))-d);ph=-Math.log10(h)}
  else { // Electroneutrality: H+ + Na+ = OH- + A-; [A-] = Ct Ka/(Ka + H+).
   let lo=-16,hi=1;
   const charge=logH=>{const h=10**logH;return h+sodium-KW/h-ct*Ka/(Ka+h)};
   requireRange(charge(lo)<0&&charge(hi)>0);
   for(let i=0;i<80;i++){const mid=(lo+hi)/2;if(charge(mid)>0)hi=mid;else lo=mid}ph=-(lo+hi)/2;
  }
  return {ph,eq,region:Math.abs(vb-eq)<1e-8?'At equivalence':vb<eq?'Before equivalence':'After equivalence'};
 }
 const metals=Object.freeze({Zn:{E:-.76,n:2,ion:'Zn²⁺'},Cu:{E:.34,n:2,ion:'Cu²⁺'},Ag:{E:.80,n:1,ion:'Ag⁺'},Mg:{E:-2.37,n:2,ion:'Mg²⁺'},Fe:{E:-.44,n:2,ion:'Fe²⁺'},Ni:{E:-.25,n:2,ion:'Ni²⁺'}});
 function cell(a,b,activityA=1,activityB=1){requireRange(Object.hasOwn(metals,a)&&Object.hasOwn(metals,b)&&finite(activityA,activityB)&&activityA>0&&activityB>0);
  const reduction=(m,v)=>metals[m].E+.05915935/metals[m].n*Math.log10(v);
  const first=reduction(a,activityA),second=reduction(b,activityB),delta=second-first,voltage=Math.abs(delta);
  return {first,second,voltage,anode:voltage<1e-10?null:delta>0?0:1,cathode:voltage<1e-10?null:delta>0?1:0};
 }
 function cone(angle,count){const cos=Math.cos(angle*Math.PI/180),z=-Math.sqrt((cos+.5)/1.5),r=Math.sqrt(1-z*z);return Array.from({length:count},(_,i)=>[r*Math.cos(i*2*Math.PI/count),r*Math.sin(i*2*Math.PI/count),z])}
 const h=104.5*Math.PI/360;
 const molecules={
  H2O:{shape:'Bent',angle:104.5,central:'O',coords:[[Math.sin(h),Math.cos(h),0],[-Math.sin(h),Math.cos(h),0]],outer:'H',domains:4,lone:2,polarity:'Polar',hybrid:'sp³ (introductory model)'},
  NH3:{shape:'Trigonal pyramidal',angle:107,central:'N',coords:cone(107,3),outer:'H',domains:4,lone:1,polarity:'Polar',hybrid:'sp³ (introductory model)'},
  CH4:{shape:'Tetrahedral',angle:109.47,central:'C',coords:[[1,1,1],[1,-1,-1],[-1,1,-1],[-1,-1,1]].map(p=>p.map(v=>v/Math.sqrt(3))),outer:'H',domains:4,lone:0,polarity:'Nonpolar',hybrid:'sp³'},
  BF3:{shape:'Trigonal planar',angle:120,central:'B',coords:[[1,0,0],[-.5,Math.sqrt(3)/2,0],[-.5,-Math.sqrt(3)/2,0]],outer:'F',domains:3,lone:0,polarity:'Nonpolar',hybrid:'sp²'},
  CO2:{shape:'Linear',angle:180,central:'C',coords:[[-1,0,0],[1,0,0]],outer:'O',domains:2,lone:0,polarity:'Nonpolar',hybrid:'sp',double:true},
  SF6:{shape:'Octahedral',angle:90,central:'S',coords:[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]],outer:'F',domains:6,lone:0,polarity:'Nonpolar',hybrid:'VSEPR; no d-orbital hybridisation required'}
 };
 const mechanisms={
  SN2:{order:'Rate depends on substrate and nucleophile in the ideal model.',steps:[['Reactants','Nucleophile and substrate are separate.'],['Concerted transition state','Bond formation and leaving-group bond cleavage occur together (backside approach). No intermediate.'],['Products','Inversion of configuration at the reacting stereocentre; absolute R/S labels need not switch.']]},
  SN1:{order:'Ideal limiting rate depends on substrate concentration.',steps:[['Reactants','Substrate has a leaving group.'],['Ionisation','Leaving-group bond breaks; a carbocation intermediate can form.'],['Capture','A nucleophile can approach either face of the planar intermediate.'],['Products','Stereochemical mixtures are possible; exact racemisation is not guaranteed.']]}
 };
 const api={gas,kinetics,equilibrium,titration,cell,metals,molecules,mechanisms};if(typeof module==='object'&&module.exports)module.exports=api;else root.CCLabModels=api;
})(typeof window==='object'?window:globalThis);
