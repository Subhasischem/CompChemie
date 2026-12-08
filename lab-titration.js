'use strict';
CCLab.modules.titration=({panel,el,show,slider,canvas,plot})=>{
panel.append(el('p','Strong monoprotic acid titrated with strong base at 25 °C. Ideal dilute solution; activity effects ignored.'));
const a=slider('Acid concentration',.01,.2,.01,.1,'mol/L',draw),b=slider('Base concentration',.01,.2,.01,.1,'mol/L',draw),v=slider('Initial acid volume',10,50,1,25,'mL',draw),t=slider('Base added',0,100,0.1,0,'mL',draw),c=canvas();
function draw(){const ca=+a.value,cb=+b.value,va=+v.value,eq=ca*va/cb;const ph=x=>{const d=(ca*va-cb*x)/(va+x);const h=d>=0?(d+Math.sqrt(d*d+4e-14))/2:2e-14/(Math.sqrt(d*d+4e-14)-d);return -Math.log10(h)};plot(c,ph,Math.max(100,eq*1.15),14,'Base added (mL)','pH');show('Current pH: '+ph(+t.value).toFixed(3)+'\nEquivalence volume: '+eq.toFixed(2)+' mL\nEquivalence pH: 7.00\n'+(+t.value<eq?'Acid in excess':+t.value>eq?'Base in excess':'At equivalence'));}draw();
};