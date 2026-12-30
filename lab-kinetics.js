'use strict';
CCLab.modules.kinetics=({panel,el,show,slider,select,canvas,plot})=>{
panel.append(el('p','Compare integrated zero-, first- and second-order rate laws for disappearance of A. Constant k, fixed volume, no reverse reaction.'));
const order=select('Reaction order',[['0','Zero order'],['1','First order'],['2','Second order']],draw);order.value='1';
const a=slider('Initial concentration',.1,2,.1,1,'mol/L',draw),k=slider('Rate constant (units depend on order)',.01,.2,.01,.05,'',draw),t=slider('Elapsed time',0,300,1,20,'s',draw),c=canvas();
function draw(){const model=x=>CCLabModels.kinetics(+order.value,+a.value,+k.value,x),r=model(+t.value);k.setAttribute("aria-valuetext",k.value+" "+r.unit);plot(c,x=>model(x).c,300,+a.value,'Time (s)','Concentration (mol/L)',0,0,+t.value);show('Remaining concentration: '+r.c.toPrecision(5)+' mol/L\nHalf-life from initial concentration: '+r.half.toFixed(2)+' s\nRate constant: '+k.value+' '+r.unit+'\nInstantaneous disappearance rate: '+r.rate.toPrecision(5)+' mol L⁻¹ s⁻¹');}draw();
};
