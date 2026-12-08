'use strict';
CCLab.modules.gas=({panel,el,show,slider,canvas,plot})=>{
panel.append(el('p','Ideal gas model: PV = nRT. The curve varies volume at the selected temperature and amount.'));
const n=slider('Amount',.1,3,.1,1,'mol',draw),t=slider('Temperature',200,600,5,300,'K',draw),v=slider('Volume',1,30,.5,10,'L',draw),c=canvas();
function draw(){const p=x=>+n.value*.082057*+t.value/Math.max(1,x);plot(c,p,30,p(1)*1.05,'Volume (L; curve starts at 1 L)','Pressure (atm)');show('Pressure = '+p(+v.value).toFixed(3)+' atm\nPV = '+(p(+v.value)*+v.value).toFixed(3)+' L·atm\nR = 0.082057 L·atm/(mol·K)');}draw();
};