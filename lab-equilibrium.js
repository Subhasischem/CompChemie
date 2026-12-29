'use strict';
CCLab.modules.equilibrium=({panel,el,show,slider,canvas})=>{
panel.append(el('p','Reversible 1:1 ideal reaction A ⇌ B at fixed volume and temperature. K = [B]/[A]; changing initial concentrations changes Q, not K. The chart compares initial and final concentrations, not elapsed time.'));
const a=slider('Initial A',0,2,.1,1,'mol/L',draw),b=slider('Initial B',0,2,.1,.5,'mol/L',draw),k=slider('Equilibrium constant K',.1,10,.1,2,'',draw),c=canvas('Initial and equilibrium concentration bars');
function draw(){if(+a.value+ +b.value===0){c.getContext('2d').clearRect(0,0,720,400);show('Choose a nonzero total concentration to define Q.');return}const r=CCLabModels.equilibrium(+a.value,+b.value,+k.value),g=c.getContext('2d'),max=+a.value+ +b.value;
g.fillStyle='#14273d';g.fillRect(0,0,720,400);g.font='22px system-ui';g.textAlign='center';for(const [i,v,label] of [[0,+a.value,'Initial A'],[1,+b.value,'Initial B'],[2,r.A,'Final A'],[3,r.B,'Final B']]){const x=110+i*165,h=250*v/max;g.fillStyle=i%2?'#f1cf83':'#52e0ca';g.fillRect(x-42,310-h,84,h);g.fillStyle='white';g.fillText(v.toFixed(3),x,300-h);g.fillText(label,x,345)}
show('Q initially: '+(Number.isFinite(r.Q)?r.Q.toFixed(3):'∞')+' · K: '+k.value+'\nDirection: '+r.direction+'\nInitial A: '+a.value+' mol/L; initial B: '+b.value+' mol/L\nEquilibrium A: '+r.A.toFixed(3)+' mol/L; B: '+r.B.toFixed(3)+' mol/L');}draw();
};
