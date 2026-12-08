'use strict';
CCLab.modules.kinetics=({panel,el,show,slider,canvas,plot})=>{
panel.append(el('p','First-order reaction: concentration decreases exponentially for a constant rate coefficient.'));
const a=slider('Initial concentration',.1,2,.1,1,'mol/L',draw),k=slider('Rate constant',.01,.2,.01,.05,'s⁻¹',draw),t=slider('Elapsed time',0,300,1,20,'s',draw),c=canvas();
function draw(){const f=x=>+a.value*Math.exp(-(+k.value)*x);plot(c,f,300,+a.value,'Time (s)','Concentration (mol/L)');show('Remaining concentration: '+f(+t.value).toPrecision(5)+' mol/L\nHalf-life: '+(Math.LN2/+k.value).toFixed(2)+' s\nInstantaneous rate of disappearance: '+(+k.value*f(+t.value)).toPrecision(5)+' mol L⁻¹ s⁻¹');}draw();
};