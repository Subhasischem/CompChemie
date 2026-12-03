'use strict';
(function(root){
const schemes={NEET:{single:[4,-1],numerical:[4,-1],multiple:[4,-1]},'JEE Main':{single:[4,-1],numerical:[4,-1],multiple:[4,-1]},'JEE Advanced':{single:[3,-1],numerical:[3,0],multiple:[4,-2]},WBJEE:{single:[1,-.25],numerical:[1,0],multiple:[2,0]},Mixed:{single:[4,-1],numerical:[4,0],multiple:[4,-1]}};
const canonical=v=>String(v).replace(/\u2212/g,'-').trim();
function numeric(input,spec){let v=canonical(input),s=canonical(spec);if(!v||!s)return false;const valid=x=>/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(x)&&Number.isFinite(Number(x));const eq=(a,b)=>valid(a)&&valid(b)&&Math.abs(Number(a)-Number(b))<=1e-8*Math.max(1,Math.abs(Number(b)));if(s.includes('&')){const a=v.split(/[,;\s]+/),b=s.split('&');return a.length===b.length&&a.every((x,k)=>eq(x,b[k]))}return s.split('|').some(k=>{if(k.includes(':')){const [a,b]=k.split(':');return valid(v)&&valid(a)&&valid(b)&&Number(v)>=Math.min(+a,+b)-1e-9&&Number(v)<=Math.max(+a,+b)+1e-9}return eq(v,k)})}
const answered=(r,s)=>r.kind==='numerical'?!!s.numeric.trim():s.choice.length>0;
const keys=r=>Array.isArray(r.answer_spec)?r.answer_spec:(Array.isArray(r.answer)?[r.answer.join('')]:[]);
const correct=(r,s)=>answered(r,s)&&(r.kind==='numerical'?numeric(s.numeric,r.answer_spec):keys(r).some(k=>[...k].sort().join('')===s.choice.slice().sort().join('')));
const points=(r,mode)=> (schemes[mode]||schemes.Mixed)[r.kind];
function grade(r,s,mode){const [max,penalty]=points(r,mode);return {max,score:!answered(r,s)?0:correct(r,s)?max:penalty,status:!answered(r,s)?'Unanswered':correct(r,s)?'Correct':'Incorrect'}}
root.CCExam={schemes,numeric,answered,correct,grade,keys};
})(typeof module==='object'?module.exports:window);
