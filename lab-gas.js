'use strict';
CCLab.modules.gas=({panel,el,show,slider,canvas,plot})=>{
panel.append(el('p','Ideal gas model at fixed amount and temperature: PV = nRT. Only positive volumes are modelled; real gases deviate at high pressure and low temperature.'));
const n=slider('Amount',.1,3,.1,1,'mol',draw),t=slider('Temperature',200,600,5,300,'K',draw),v=slider('Volume',1,30,.5,10,'L',draw),c=canvas();
function draw(){const p=x=>CCLabModels.gas(+n.value,+t.value,x);plot(c,p,30,p(1)*1.05,'Volume (L)','Pressure (atm)',0,1,+v.value);show('Pressure = '+p(+v.value).toFixed(3)+' atm\nPV = '+(p(+v.value)*+v.value).toFixed(3)+' L·atm\nR = 0.082057 L·atm/(mol·K)');}draw();
};
