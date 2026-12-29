'use strict';
(function(root){
const schemes={NEET:{single:[4,-1],numerical:[4,-1],multiple:[4,-1]},'JEE Main':{single:[4,-1],numerical:[4,-1],multiple:[4,-1]},'JEE Advanced':{single:[3,-1],numerical:[3,0],multiple:[4,-2]},WBJEE:{single:[1,-.25],numerical:[1,0],multiple:[2,0]},Mixed:{single:[4,-1],numerical:[4,0],multiple:[4,-1]}};
const canonical=v=>typeof v==='string'?v.replace(/\u2212/g,'-').trim():'';
const valid=x=>/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(x)&&Number.isFinite(Number(x));
function numericSpec(spec){const s=canonical(spec);if(!s)return false;if(s.includes('&'))return s.split('&').every(valid);return s.split('|').every(k=>{if(k.includes(':')){const a=k.split(':');return a.length===2&&a.every(valid)}return valid(k)})}
function numeric(input,spec){let v=canonical(input),s=canonical(spec);if(!v||!numericSpec(s))return false;const eq=(a,b)=>valid(a)&&valid(b)&&Math.abs(Number(a)-Number(b))<=1e-8*Math.max(1,Math.abs(Number(b)));if(s.includes('&')){const a=v.split(/[,;\s]+/),b=s.split('&');return a.length===b.length&&a.every((x,k)=>eq(x,b[k]))}return s.split('|').some(k=>{if(k.includes(':')){const [a,b]=k.split(':');return valid(v)&&Number(v)>=Math.min(+a,+b)-1e-9&&Number(v)<=Math.max(+a,+b)+1e-9}return eq(v,k)})}
const choices=v=>Array.isArray(v)&&v.length<=4&&v.every(x=>typeof x==='string'&&/^[ABCD]$/.test(x))&&new Set(v).size===v.length;
function keys(r){const arr=Array.isArray(r.answer_spec)?r.answer_spec:Array.isArray(r.answer)?[r.answer.join('')]:[];return arr.length&&arr.every(k=>typeof k==='string'&&/^[ABCD]{1,4}$/.test(k)&&new Set(k).size===k.length&&(r.kind!=='single'||k.length===1))?[...new Set(arr.map(k=>[...k].sort().join('')))]:[]}
const validKey=r=>r.kind==='numerical'?numericSpec(r.answer_spec):['single','multiple'].includes(r.kind)&&keys(r).length>0;
const answered=(r,s)=>r.kind==='numerical'?!!canonical(s?.numeric):Array.isArray(s?.choice)&&s.choice.length>0;
const correct=(r,s)=>validKey(r)&&answered(r,s)&&(r.kind==='numerical'?numeric(s.numeric,r.answer_spec):choices(s.choice)&&keys(r).includes(s.choice.slice().sort().join('')));
function grade(r,s,mode,partial=false){
 const p=Object.hasOwn(schemes,mode)?schemes[mode][r.kind]:null;
 if(!p||!validKey(r)||s?.bad)return {max:0,score:0,status:'Excluded'};
 const [max,penalty]=p;
 if(!answered(r,s))return {max,score:0,status:'Unanswered'};
 if(correct(r,s))return {max,score:max,status:'Correct'};
 // Optional local practice scheme, not an official JEE/WBJEE marking rule.
 if(partial&&r.kind==='multiple'&&choices(s.choice)){
  const subsets=keys(r).filter(k=>s.choice.length<k.length&&s.choice.every(c=>k.includes(c)));
  if(subsets.length)return {max,score:Math.round(100*max*Math.max(...subsets.map(k=>s.choice.length/k.length)))/100,status:'Partial'};
 }
 return {max,score:penalty,status:'Incorrect'};
}
root.CCExam={schemes,numeric,numericSpec,answered,correct,grade,keys,validKey,choices};
})(typeof module==='object'?module.exports:window);
