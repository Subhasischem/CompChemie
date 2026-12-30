'use strict';
CCLab.modules.titration=({panel,el,show,slider,select,canvas,plot})=>{
panel.append(el('p','Monoprotic acid titrated numerically with strong base at 25 °C. Ideal solution, additive volume, water ionisation included; no activity corrections. Weak acid is an illustrative Ka model.'));
const type=select('Acid model',[['strong','Strong acid'],['weak','Weak acid (Ka = 1.8 × 10⁻⁵)']],draw);
const a=slider('Acid concentration',.01,.2,.01,.1,'mol/L',draw),b=slider('Base concentration',.01,.2,.01,.1,'mol/L',draw),v=slider('Initial acid volume',10,50,1,25,'mL',draw),t=slider('Base added',0,100,.1,0,'mL',draw),c=canvas();
function draw(){const ca=+a.value,cb=+b.value,va=+v.value,Ka=type.value==='strong'?null:1.8e-5,eq=ca*va/cb,max=Math.max(100,Math.ceil(eq*1.25));t.max=max;t.refreshLabel();const model=x=>CCLabModels.titration(ca,cb,va,x,Ka),r=model(+t.value);plot(c,x=>model(x).ph,max,14,'Base added (mL)','pH',0,0,+t.value,[eq,eq/2]);show('Current pH: '+r.ph.toFixed(3)+'\nEquivalence volume: '+eq.toFixed(2)+' mL\nEquivalence pH: '+model(eq).ph.toFixed(3)+'\n'+r.region);}draw();
};
